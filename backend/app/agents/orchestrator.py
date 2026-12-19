from __future__ import annotations

import asyncio
import json
import uuid
from typing import Any

from ..config import settings
from ..db import db
from ..llm import groq_gateway
from ..memory import memory_store
from ..models import (
    AgentStepResult,
    ChatMessage,
    Incident,
    SpecialistChatResponse,
    TimelineEvent,
    utc_now_iso,
)
from ..simulator import simulator
from .dependency import run_dependency_agent
from .evidence import run_evidence_agent
from .intake import run_intake_agent
from .learning import run_learning_agent
from .memory_agent import run_memory_agent
from .root_cause import run_root_cause_agent
from .recovery import run_recovery_agent


class EventHub:
    def __init__(self) -> None:
        self._subscribers: dict[str, list[asyncio.Queue[str]]] = {}

    def subscribe(self, incident_id: str) -> asyncio.Queue[str]:
        q: asyncio.Queue[str] = asyncio.Queue(maxsize=32)
        self._subscribers.setdefault(incident_id, []).append(q)
        return q

    def unsubscribe(self, incident_id: str, q: asyncio.Queue[str]) -> None:
        lst = self._subscribers.get(incident_id, [])
        if q in lst:
            lst.remove(q)

    async def publish(self, incident_id: str, event_type: str, incident: Incident) -> None:
        queues = self._subscribers.get(incident_id, [])
        if not queues:
            return
        payload = json.dumps({"event": event_type, "incident": incident.model_dump()})
        for q in list(queues):
            if q.full():
                try:
                    q.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            await q.put(payload)


event_hub = EventHub()


def _initial_agent_steps() -> list[AgentStepResult]:
    return [
        AgentStepResult(agent_id="intake", agent_name="Incident Intake Agent", role="Normalizes inputs"),
        AgentStepResult(agent_id="evidence", agent_name="Evidence Analysis Agent", role="Extracts facts & logs"),
        AgentStepResult(agent_id="dependency", agent_name="Dependency Investigation Agent", role="Maps service graph"),
        AgentStepResult(agent_id="memory", agent_name="Operational Memory Agent", role="Queries Hindsight memory"),
        AgentStepResult(agent_id="root_cause", agent_name="Root Cause Investigation Agent", role="Ranks hypotheses"),
        AgentStepResult(agent_id="recovery", agent_name="Recovery Intelligence Agent", role="Plans safe recovery"),
        AgentStepResult(agent_id="learning", agent_name="Learning & Postmortem Agent", role="Stores verified outcome"),
    ]


def _upsert_step(incident: Incident, step: AgentStepResult) -> None:
    replaced = False
    for idx, existing in enumerate(incident.agent_steps):
        if existing.agent_id == step.agent_id:
            incident.agent_steps[idx] = step
            replaced = True
            break
    if not replaced:
        incident.agent_steps.append(step)


def _add_timeline(incident: Incident, actor: str, kind: Any, title: str, detail: str) -> None:
    incident.timeline.append(
        TimelineEvent(
            id=f"tl-{uuid.uuid4().hex[:8]}",
            actor=actor,
            kind=kind,
            title=title,
            detail=detail,
        )
    )


async def run_investigation(
    incident_id: str,
    extra_text: str = "",
    source_type: str = "text",
    filename: str | None = None,
    image_data_url: str | None = None,
) -> Incident:
    incident = db.get_incident(incident_id)
    if not incident:
        raise KeyError(f"Incident {incident_id} not found")

    if not incident.agent_steps:
        incident.agent_steps = _initial_agent_steps()
    for step in incident.agent_steps:
        if step.agent_id != "learning":
            step.status = "running" if step.agent_id == "intake" else "pending"

    incident.status = "investigating"
    incident.updated_at = utc_now_iso()
    db.save_incident(incident)
    await event_hub.publish(incident.id, "investigation_started", incident)

    # 1. Intake Agent
    intake_step, new_ev = await run_intake_agent(
        incident=incident,
        extra_text=extra_text,
        source_type=source_type,
        filename=filename,
        image_data_url=image_data_url,
    )
    _upsert_step(incident, intake_step)
    if new_ev:
        incident.evidence.append(new_ev)
        _add_timeline(incident, "Incident Intake Agent", "intake", f"Captured {source_type} evidence", new_ev.summary)

    for aid in ("evidence", "dependency", "memory"):
        for s in incident.agent_steps:
            if s.agent_id == aid:
                s.status = "running"
    db.save_incident(incident)
    await event_hub.publish(incident.id, "intake_completed", incident)

    # 2. Parallel Investigation: Evidence + Dependency + Hindsight Memory
    sim_state = simulator.get_state()
    evidence_step, dep_step, (mem_step, memories) = await asyncio.gather(
        run_evidence_agent(incident, sim_state),
        run_dependency_agent(incident, sim_state),
        run_memory_agent(incident, intake_step.summary),
    )

    _upsert_step(incident, evidence_step)
    _upsert_step(incident, dep_step)
    _upsert_step(incident, mem_step)
    incident.dependency_findings = dep_step.output
    incident.memory_matches = memories

    _add_timeline(incident, "Evidence Analysis Agent", "evidence", "Analyzed logs & telemetry", evidence_step.summary)
    _add_timeline(incident, "Dependency Investigation Agent", "agent", "Mapped service blast radius", dep_step.summary)
    _add_timeline(incident, "Operational Memory Agent", "memory", "Queried Hindsight memory", mem_step.summary)

    for s in incident.agent_steps:
        if s.agent_id == "root_cause":
            s.status = "running"
    db.save_incident(incident)
    await event_hub.publish(incident.id, "parallel_stage_completed", incident)

    # 3. Root Cause Synthesis
    rc_step, hypotheses = await run_root_cause_agent(
        incident=incident,
        evidence_out=evidence_step.output,
        dep_out=dep_step.output,
        memories=memories,
    )
    _upsert_step(incident, rc_step)
    incident.hypotheses = hypotheses
    _add_timeline(incident, "Root Cause Investigation Agent", "agent", "Ranked root-cause hypotheses", rc_step.summary)

    # 4. Recovery Plan (Human Approval Required)
    rec_step, recovery_plan = await run_recovery_agent(
        incident=incident,
        hypotheses=hypotheses,
        memories=memories,
        dep_out=dep_step.output,
    )
    _upsert_step(incident, rec_step)
    incident.recovery_plan = recovery_plan
    incident.status = "awaiting_approval"
    _add_timeline(incident, "Recovery Intelligence Agent", "agent", "Prepared human-gated recovery plan", rec_step.summary)

    # 5. Summary Commander Message
    top_hyp = hypotheses[0] if hypotheses else None
    top_rec = recovery_plan[0] if recovery_plan else None
    mem_note = (
        f"Found {len(memories)} Hindsight memory match(es). Top match: '{memories[0].incident_title}'."
        if memories
        else "No prior matching incident in Hindsight."
    )
    if memories and memories[0].failed_actions:
        mem_note += f" Previously ineffective action to avoid: {', '.join(memories[0].failed_actions)}."

    summary_lines = [
        f"Investigation completed for {incident.id} ({incident.affected_service}).",
        f"• Top suspected cause ({(top_hyp.confidence * 100):.0f}% confidence): {top_hyp.title}" if top_hyp else "",
        f"• Operational Memory: {mem_note}",
        f"• Recommended action (awaiting your approval): {top_rec.title}" if top_rec else "",
    ]
    incident.chat_messages.append(
        ChatMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            role="assistant",
            input_mode="system",
            content="\n".join(line for line in summary_lines if line),
            evidence_notes=[
                f"Evidence items: {len(incident.evidence)}",
                f"Memory matches: {len(memories)}",
                "Human approval required before recovery",
            ],
        )
    )

    incident.updated_at = utc_now_iso()
    db.save_incident(incident)
    await event_hub.publish(incident.id, "investigation_complete", incident)
    return incident


async def answer_chat_question(
    incident_id: str,
    message: str,
    input_mode: str = "text",
) -> Incident:
    incident = db.get_incident(incident_id)
    if not incident:
        raise KeyError(f"Incident {incident_id} not found")

    incident.chat_messages.append(
        ChatMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            role="user",
            input_mode="voice" if input_mode == "voice" else "text",
            content=message,
        )
    )
    _add_timeline(incident, "Engineer", "chat", f"{input_mode.upper()} command", message)

    lower = message.lower()

    # Handle explicit postmortem command
    if "postmortem" in lower and ("generate" in lower or "create" in lower or "report" in lower):
        if incident.status == "resolved":
            db.save_incident(incident)
            return await generate_incident_postmortem(incident_id)
        reply = (
            f"Incident {incident.id} is currently '{incident.status}'. Please review and approve/reject the "
            "recommended recovery action first so the verified outcome can be captured in the postmortem and Hindsight."
        )
        incident.chat_messages.append(
            ChatMessage(id=f"msg-{uuid.uuid4().hex[:8]}", role="assistant", input_mode="text", content=reply)
        )
        incident.updated_at = utc_now_iso()
        db.save_incident(incident)
        await event_hub.publish(incident.id, "chat_reply", incident)
        return incident

    # Build grounded reply via Groq if configured, else deterministic state-grounded synthesis
    reply = ""
    if groq_gateway.is_configured():
        context = {
            "incident": incident.title,
            "status": incident.status,
            "affected_service": incident.affected_service,
            "hypotheses": [h.model_dump() for h in incident.hypotheses],
            "memories": [m.model_dump() for m in incident.memory_matches],
            "recovery_plan": [r.model_dump() for r in incident.recovery_plan],
            "evidence_facts": [f for e in incident.evidence for f in e.observed_facts][:10],
        }
        llm_reply, used_groq, _ = await groq_gateway.chat_text(
            system_prompt=(
                "You are AFTERSHOCK AI Incident Commander. Answer concisely and strictly based on the provided "
                "incident evidence, Hindsight memories, hypotheses, and recovery plan. Distinguish suspected vs confirmed "
                "causes and note missing evidence when relevant."
            ),
            user_prompt=f"Engineer question ({input_mode}): {message}\n\nIncident state:\n{json.dumps(context)[:6000]}",
        )
        if used_groq and llm_reply:
            reply = llm_reply.strip()

    if not reply:
        if any(k in lower for k in ("previous", "memory", "similar", "failed", "history", "remember")):
            if incident.memory_matches:
                parts = []
                for m in incident.memory_matches[:2]:
                    failed_txt = f" Failed/temporary: {', '.join(m.failed_actions)}." if m.failed_actions else ""
                    ok_txt = f" Verified fix: {m.successful_action}." if m.successful_action else ""
                    parts.append(f"• {m.incident_title} ({m.relevance_score:.0%} match): {m.summary}{failed_txt}{ok_txt}")
                reply = "Hindsight operational memory retrieved:\n" + "\n".join(parts)
            else:
                reply = "No matching historical incidents were found in Hindsight for this signature."
        elif any(k in lower for k in ("recommend", "recovery", "fix", "why", "cause", "slow", "outage")):
            top_h = incident.hypotheses[0] if incident.hypotheses else None
            top_r = incident.recovery_plan[0] if incident.recovery_plan else None
            lines = []
            if top_h:
                lines.append(
                    f"Primary {top_h.status} cause ({top_h.confidence:.0%} confidence): {top_h.title}. {top_h.description}"
                )
            if top_r:
                warn = f" Warning: {' '.join(top_r.warnings)}" if top_r.warnings else ""
                lines.append(f"Recommended recovery: {top_r.title} ({top_r.risk_level} risk).{warn}")
            if top_h and top_h.missing_evidence:
                lines.append(f"Uncertainty / missing evidence: {'; '.join(top_h.missing_evidence)}")
            reply = "\n".join(lines) or "Investigation data is still empty. Run the orchestrator first."
        else:
            top_h = incident.hypotheses[0].title if incident.hypotheses else "Pending analysis"
            reply = (
                f"Incident {incident.id} ({incident.status}) on {incident.affected_service}. "
                f"Top hypothesis: {top_h}. "
                f"Evidence count: {len(incident.evidence)}, Hindsight matches: {len(incident.memory_matches)}."
            )

    incident.chat_messages.append(
        ChatMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            role="assistant",
            input_mode="text",
            content=reply,
            evidence_notes=[f"Grounded in {len(incident.evidence)} evidence item(s) & {len(incident.memory_matches)} memories"],
        )
    )
    incident.updated_at = utc_now_iso()
    db.save_incident(incident)
    await event_hub.publish(incident.id, "chat_reply", incident)
    return incident


async def decide_recovery(
    incident_id: str,
    decision: str,
    step_id: str | None = None,
    reason: str = "",
    reviewer: str = "oncall-engineer",
) -> Incident:
    incident = db.get_incident(incident_id)
    if not incident:
        raise KeyError(f"Incident {incident_id} not found")
    if not incident.recovery_plan:
        raise ValueError("No recovery plan exists for this incident")

    target_step = next((s for s in incident.recovery_plan if s.id == step_id), incident.recovery_plan[0])

    if decision == "reject":
        target_step.approval_status = "rejected"
        target_step.approved_by = reviewer
        target_step.execution_result = f"Rejected by {reviewer}: {reason or 'operator rejected recovery step'}"
        _add_timeline(incident, reviewer, "approval", "Rejected recovery step", target_step.execution_result)
        incident.chat_messages.append(
            ChatMessage(
                id=f"msg-{uuid.uuid4().hex[:8]}",
                role="assistant",
                input_mode="system",
                content=f"Recovery step '{target_step.title}' was rejected by {reviewer}. No simulated change executed.",
            )
        )
        incident.updated_at = utc_now_iso()
        db.save_incident(incident)
        await event_hub.publish(incident.id, "recovery_rejected", incident)
        return incident

    # Approved -> execute controlled simulation recovery
    target_step.approval_status = "approved"
    target_step.approved_by = reviewer
    incident.status = "recovering"
    _add_timeline(incident, reviewer, "approval", "Approved recovery step", target_step.title)

    sim_result = simulator.execute_recovery(target_step.action_key, target_step.target_service)
    target_step.executed_at = utc_now_iso()
    target_step.execution_result = sim_result["message"]

    if sim_result["success"]:
        target_step.approval_status = "executed"
        incident.status = "resolved"
        incident.resolution_summary = sim_result["message"]
        if incident.hypotheses:
            incident.hypotheses[0].status = "confirmed"
        _add_timeline(incident, "Simulation Engine", "recovery", "Recovery executed successfully", sim_result["message"])
        incident.chat_messages.append(
            ChatMessage(
                id=f"msg-{uuid.uuid4().hex[:8]}",
                role="assistant",
                input_mode="system",
                content=(
                    f"Simulated recovery executed: {sim_result['message']}\n"
                    f"Overall simulation health is now '{sim_result['overall_health']}'. "
                    "Running Learning & Postmortem Agent to persist verified outcome in Hindsight..."
                ),
            )
        )
        incident.updated_at = utc_now_iso()
        db.save_incident(incident)
        return await generate_incident_postmortem(incident.id)

    target_step.approval_status = "failed"
    incident.status = "awaiting_approval"
    _add_timeline(incident, "Simulation Engine", "recovery", "Recovery attempt ineffective", sim_result["message"])
    incident.updated_at = utc_now_iso()
    db.save_incident(incident)
    await event_hub.publish(incident.id, "recovery_failed", incident)
    return incident


async def test_temporary_restart(incident_id: str) -> Incident:
    """Allows the demo user to explicitly verify why restarting the app fails to cure DB pool exhaustion."""
    incident = db.get_incident(incident_id)
    if not incident:
        raise KeyError(f"Incident {incident_id} not found")

    res = simulator.execute_recovery("restart_app", "api-gateway")
    _add_timeline(
        incident,
        "Simulation Engine",
        "recovery",
        "Tested app restart (temporary relief only)",
        f"restart_app -> {res['outcome']}: {res['message']}",
    )
    incident.chat_messages.append(
        ChatMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            role="assistant",
            input_mode="system",
            content=f"Simulated App Restart Observation: {res['message']}",
            evidence_notes=["Confirms Hindsight warning: restart_app does not fix pool leak"],
        )
    )
    # Persist this failed attempt to Hindsight as well
    await memory_store.retain_incident_memory(
        memory_store.build_failed_attempt_record(incident_id, incident.title, "restart_app", res["message"])
    )
    incident.updated_at = utc_now_iso()
    db.save_incident(incident)
    await event_hub.publish(incident.id, "restart_tested", incident)
    return incident


async def generate_incident_postmortem(incident_id: str) -> Incident:
    incident = db.get_incident(incident_id)
    if not incident:
        raise KeyError(f"Incident {incident_id} not found")

    step, postmortem = await run_learning_agent(incident)
    _upsert_step(incident, step)
    incident.postmortem = postmortem
    _add_timeline(
        incident,
        "Learning & Postmortem Agent",
        "learning",
        "Generated postmortem & updated Hindsight",
        step.summary,
    )
    incident.chat_messages.append(
        ChatMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            role="assistant",
            input_mode="system",
            content=(
                f"Postmortem '{postmortem.title}' generated. {step.summary} "
                "Future incidents with similar symptoms will now recall this verified resolution."
            ),
            evidence_notes=["Stored in Hindsight: " + ("Yes" if postmortem.stored_in_hindsight else "Local mirror")],
        )
    )
    incident.updated_at = utc_now_iso()
    db.save_incident(incident)
    await event_hub.publish(incident.id, "postmortem_learned", incident)
    return incident


SPECIALIST_PROFILES: dict[str, str] = {
    "investigator": (
        "You are Specialist 01: INVESTIGATOR for AFTERSHOCK AI (coordinating Intake, Evidence Analysis, "
        "Dependency Investigation, and Root Cause Investigation). "
        "Personality: sharp, analytical, forensic engineering detective. "
        "For greetings or casual questions, reply warmly in character and offer to inspect incidents, logs, or telemetry. "
        "For technical/incident questions, strictly distinguish: (1) Confirmed facts, (2) Probable causes, and "
        "(3) Unknown/missing information. Never invent logs, timestamps, metrics, or root causes."
    ),
    "memory": (
        "You are Specialist 02: MEMORY for AFTERSHOCK AI (powered by Hindsight operational memory with SQLite archive). "
        "Personality: wise, reflective, context-oriented operational historian. "
        "For greetings or questions about your role, reply naturally in character. "
        "For incident or history questions, cite ONLY the actual retrieved memory records provided in context, "
        "explicitly highlighting failed fixes to avoid and verified successful fixes, and state accurately whether "
        "Hindsight server is connected or SQLite fallback is active."
    ),
    "recovery": (
        "You are Specialist 03: RECOVERY for AFTERSHOCK AI (Recovery Intelligence). "
        "Personality: calm, safety-first infrastructure reliability engineer. "
        "For greetings or role questions, reply naturally in character. "
        "For recovery questions, ground every answer in the actual recovery plan, risk level, blast radius, "
        "failed actions to avoid, and live simulator telemetry. Emphasize that human approval is mandatory and "
        "all execution occurs strictly inside the controlled simulator."
    ),
    "learning": (
        "You are Specialist 04: LEARNING for AFTERSHOCK AI (Learning & Postmortem Intelligence). "
        "Personality: thoughtful, structured post-incident analyst. "
        "For greetings or role questions, reply naturally in character. "
        "For postmortem or pattern questions, ground your response strictly in verified incident outcomes, timelines, "
        "postmortems, and recurring patterns from stored records. Only cite verified resolutions as proven knowledge."
    ),
}


def _is_greeting_or_intro(msg: str) -> bool:
    cleaned = msg.strip().lower().rstrip("!?., ")
    greetings = {
        "hi", "hello", "hey", "hii", "yo", "good morning", "good afternoon", "good evening",
        "who are you", "what do you do", "help", "what can you do",
    }
    return cleaned in greetings or (len(cleaned.split()) <= 3 and any(cleaned.startswith(g) for g in ("hi ", "hello ", "hey ")))


def _deterministic_specialist_reply(
    specialist: str,
    message: str,
    incident: Incident | None,
    memories: list[Any],
    h_connected: bool,
    sim_state: Any,
) -> str:
    if _is_greeting_or_intro(message):
        intros = {
            "investigator": (
                "Hello Engineer! I'm INVESTIGATOR (Intake, Evidence, Dependency & Root Cause). "
                "Share an incident, paste logs, or trigger a scenario and I'll separate confirmed facts from probable causes."
            ),
            "memory": (
                f"Greetings Engineer! I'm MEMORY ({'Hindsight connected' if h_connected else 'SQLite archive fallback active'}). "
                f"I currently hold {len(memories)} operational memory record(s) and can recall past root causes and failed fixes."
            ),
            "recovery": (
                f"Hello Engineer! I'm RECOVERY. Controlled simulator health is currently '{sim_state.overall_health}'. "
                "I evaluate blast radius, highlight risky/failed actions, and gate every simulated fix on your approval."
            ),
            "learning": (
                "Hello Engineer! I'm LEARNING. Once an incident recovers and telemetry verifies stability, "
                "I assemble the postmortem and store verified operational knowledge for future incidents."
            ),
        }
        return intros[specialist]

    if specialist == "memory":
        if not memories:
            return (
                f"No matching historical memories found ({'Hindsight' if h_connected else 'SQLite fallback'}). "
                "Once an incident is resolved, verified outcomes will appear here."
            )
        lines = [
            f"Operational Memory ({'Hindsight active' if h_connected else 'SQLite fallback'}) retrieved {len(memories)} record(s):"
        ]
        for m in memories[:3]:
            failed_txt = f" | Failed/Temp: {', '.join(m.failed_actions)}" if m.failed_actions else ""
            ok_txt = f" | Verified Fix: {m.successful_action}" if m.successful_action else ""
            lines.append(f"• {m.incident_title}: {m.root_cause or m.summary}{failed_txt}{ok_txt}")
        return "\n".join(lines)

    if not incident:
        return (
            f"No active incident is currently selected. Simulator health is '{sim_state.overall_health}'. "
            "Trigger a fault scenario or create an incident so I can inspect live evidence and telemetry."
        )

    if specialist == "investigator":
        facts = [f for e in incident.evidence for f in e.observed_facts][:4]
        top_h = incident.hypotheses[0] if incident.hypotheses else None
        missing = top_h.missing_evidence if top_h else ["Detailed diagnostic logs"]
        return "\n".join([
            f"Confirmed facts ({incident.id}): {'; '.join(facts) if facts else 'None attached yet.'}",
            (
                f"Probable cause ({top_h.confidence:.0%} confidence, {top_h.status}): {top_h.title} — {top_h.description}"
                if top_h
                else "Probable cause: Investigation not yet run."
            ),
            f"Unknown / missing evidence: {'; '.join(missing)}.",
        ])

    if specialist == "recovery":
        top_r = incident.recovery_plan[0] if incident.recovery_plan else None
        if not top_r:
            return f"No recovery plan generated yet for {incident.id}. Run investigation first."
        warn = f" Warnings: {' '.join(top_r.warnings)}" if top_r.warnings else ""
        return (
            f"Recommended simulated action for {incident.id}: {top_r.title} "
            f"(target={top_r.target_service}, risk={top_r.risk_level}, status={top_r.approval_status}). "
            f"Expected impact: {top_r.expected_impact}.{warn} Human approval is mandatory."
        )

    # learning
    if incident.postmortem:
        pm = incident.postmortem
        return (
            f"Postmortem '{pm.title}': Root cause = {pm.root_cause}. "
            f"Resolution = {pm.resolution}. Lessons: {'; '.join(pm.lessons_learned[:3])}"
        )
    return (
        f"Incident {incident.id} is currently '{incident.status}'. "
        "Complete human-approved simulated recovery first so verified telemetry can be stored in the postmortem."
    )


async def chat_with_specialist(
    specialist: str,
    message: str,
    incident_id: str | None = None,
    history: list[dict[str, str]] | None = None,
    input_mode: str = "text",
) -> SpecialistChatResponse:
    incident = db.get_incident(incident_id) if incident_id else None
    if not incident and not incident_id:
        all_incs = db.list_incidents()
        incident = all_incs[0] if all_incs else None

    sim_state = simulator.get_state()
    h_connected, h_detail = memory_store.status()

    if specialist == "memory":
        query_txt = message if not _is_greeting_or_intro(message) else (incident.title if incident else "operational incident")
        recalled, _ = await memory_store.recall_memories(
            query=query_txt,
            service_hint=incident.affected_service if incident else "",
            top_k=5,
        )
        memories = recalled or db.list_memory_records()[:5]
    else:
        memories = incident.memory_matches if incident else db.list_memory_records()[:3]

    context_payload: dict[str, Any] = {
        "memory_backend": "hindsight" if h_connected else "sqlite_fallback",
        "memory_backend_detail": h_detail,
        "simulator_overall_health": sim_state.overall_health,
        "services": [
            {
                "id": s.id,
                "status": s.status,
                "latency_ms": s.latency_ms,
                "error_rate": s.error_rate,
                "db_connections": s.db_connections if s.kind == "database" else None,
            }
            for s in sim_state.services
        ],
    }

    if incident:
        context_payload["incident"] = {
            "id": incident.id,
            "title": incident.title,
            "status": incident.status,
            "severity": incident.severity,
            "affected_service": incident.affected_service,
            "observed_facts": [f for e in incident.evidence for f in e.observed_facts][:8],
            "dependency_chokepoint": incident.dependency_findings.get("suspected_chokepoint"),
            "hypotheses": [
                {
                    "title": h.title,
                    "confidence": h.confidence,
                    "status": h.status,
                    "missing_evidence": h.missing_evidence,
                }
                for h in incident.hypotheses[:3]
            ],
            "recovery_plan": [
                {
                    "action_key": r.action_key,
                    "title": r.title,
                    "risk_level": r.risk_level,
                    "approval_status": r.approval_status,
                    "warnings": r.warnings,
                    "expected_impact": r.expected_impact,
                    "execution_result": r.execution_result,
                }
                for r in incident.recovery_plan[:2]
            ],
            "postmortem": incident.postmortem.model_dump() if incident.postmortem else None,
        }

    if memories:
        context_payload["memories"] = [
            {
                "incident_id": m.incident_id,
                "incident_title": m.incident_title,
                "root_cause": m.root_cause,
                "failed_actions": m.failed_actions,
                "successful_action": m.successful_action,
                "summary": m.summary[:220],
            }
            for m in memories[:4]
        ]

    if specialist == "learning":
        all_incidents = db.list_incidents()
        context_payload["incident_history_summary"] = [
            {
                "id": i.id,
                "title": i.title,
                "status": i.status,
                "affected_service": i.affected_service,
                "resolution": i.resolution_summary[:160],
            }
            for i in all_incidents[:6]
        ]

    system_prompt = SPECIALIST_PROFILES[specialist]
    user_prompt = (
        f"Engineer message ({input_mode}): {message}\n\n"
        f"Verified backend context:\n{json.dumps(context_payload)[:5500]}"
    )

    llm_reply, used_groq, llm_err = await groq_gateway.chat_text(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        history=history,
    )

    reply = (llm_reply or "").strip() if (used_groq and llm_reply) else _deterministic_specialist_reply(
        specialist=specialist,
        message=message,
        incident=incident,
        memories=memories,
        h_connected=h_connected,
        sim_state=sim_state,
    )

    notes = [f"Specialist: {specialist}"]
    if incident:
        notes.append(f"Context: {incident.id}")
    notes.append("Groq LLM" if used_groq else f"Deterministic fallback ({llm_err or 'no key'})")

    # Persist incident-scoped technical Q&A on the incident transcript (skip pure greetings if desired, or keep clean)
    if incident and not _is_greeting_or_intro(message):
        incident.chat_messages.append(
            ChatMessage(
                id=f"msg-{uuid.uuid4().hex[:8]}",
                role="user",
                input_mode="voice" if input_mode == "voice" else "text",
                content=f"[{specialist.upper()}] {message}",
            )
        )
        incident.chat_messages.append(
            ChatMessage(
                id=f"msg-{uuid.uuid4().hex[:8]}",
                role="assistant",
                input_mode="text",
                content=reply,
                evidence_notes=notes,
            )
        )
        incident.updated_at = utc_now_iso()
        db.save_incident(incident)

    return SpecialistChatResponse(
        reply=reply,
        specialist=specialist,  # type: ignore[arg-type]
        used_groq=used_groq,
        llm_error=llm_err if not used_groq else None,
        model=settings.groq_text_model if used_groq else None,
        grounded_in_incident_id=incident.id if incident else None,
        evidence_notes=notes,
    )


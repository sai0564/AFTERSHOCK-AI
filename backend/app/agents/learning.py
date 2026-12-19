from __future__ import annotations

import uuid

from ..llm import groq_gateway
from ..memory import memory_store
from ..models import AgentStepResult, Incident, MemoryMatch, PostmortemReport, utc_now_iso


async def run_learning_agent(incident: Incident) -> tuple[AgentStepResult, PostmortemReport]:
    started = utc_now_iso()
    top_hyp = incident.hypotheses[0] if incident.hypotheses else None
    root_cause = top_hyp.title if top_hyp else "Undetermined root cause"

    succeeded = [r.action_key for r in incident.recovery_plan if r.approval_status == "executed"]
    failed = [r.action_key for r in incident.recovery_plan if r.approval_status in {"failed", "rejected"}]
    for ev in incident.timeline:
        if "restart_app" in ev.detail and "temporary_relief_only" in ev.detail and "restart_app" not in failed:
            failed.append("restart_app")

    evidence_summary = [f"[{e.source_type}] {e.summary}" for e in incident.evidence]
    timeline_lines = [f"{t.timestamp[:19]}Z | {t.actor} | {t.title}: {t.detail}" for t in incident.timeline]
    recovery_lines = [
        f"{r.action_key} ({r.approval_status}): {r.execution_result or r.description}"
        for r in incident.recovery_plan
    ]

    resolution = incident.resolution_summary or (
        incident.recovery_plan[0].execution_result if incident.recovery_plan else "Resolved via human-approved remediation."
    )
    lessons = [
        f"Verified effective remediation for {incident.affected_service}: {', '.join(succeeded) or 'remediation applied'}.",
    ]
    if failed:
        lessons.append(f"Avoid repeating ineffective/temporary action(s): {', '.join(failed)}.")
    lessons.append("Always verify connection/service metrics stabilize after remediation before closing incident.")

    mode = "deterministic"
    llm_error: str | None = None
    summary_text = f"Incident {incident.id} ({incident.title}) investigated on {incident.affected_service} and resolved."

    llm_out, used_groq, err = await groq_gateway.chat_json(
        system_prompt=(
            "You are the Learning and Postmortem Agent for AFTERSHOCK AI. Summarize ONLY the verified facts, "
            "root cause, and recovery outcomes provided. Never fabricate actions or results. "
            "Return strict JSON with keys: summary (str), root_cause (str), lessons_learned (list[str])."
        ),
        user_prompt=(
            f"Title: {incident.title}\nRoot cause hypothesis: {root_cause}\n"
            f"Resolution: {resolution}\nSucceeded actions: {succeeded}\nFailed actions: {failed}\n"
            f"Evidence summary: {evidence_summary[:5]}"
        ),
    )
    if used_groq and llm_out:
        mode = "groq"
        summary_text = str(llm_out.get("summary", summary_text))
        root_cause = str(llm_out.get("root_cause", root_cause))
        if llm_out.get("lessons_learned"):
            lessons = [str(x) for x in llm_out["lessons_learned"]]
    else:
        llm_error = err

    memory_record = MemoryMatch(
        memory_id=f"mem-{uuid.uuid4().hex[:8]}",
        incident_id=incident.id,
        incident_title=incident.title,
        summary=f"{summary_text} Resolution: {resolution}",
        root_cause=root_cause,
        attempted_actions=list(dict.fromkeys(succeeded + failed)),
        successful_action=succeeded[0] if succeeded else "",
        failed_actions=failed,
        relevance_score=0.95,
        why_relevant=f"Verified outcome from {incident.id} on {incident.affected_service}.",
        source="hindsight",
    )

    stored_hindsight, retain_detail = await memory_store.retain_incident_memory(memory_record)

    postmortem = PostmortemReport(
        incident_id=incident.id,
        title=f"Postmortem: {incident.title}",
        summary=summary_text,
        root_cause=root_cause,
        timeline=timeline_lines[-15:],
        evidence_summary=evidence_summary,
        recovery_actions=recovery_lines,
        resolution=resolution,
        lessons_learned=lessons,
        stored_in_hindsight=stored_hindsight,
    )

    step = AgentStepResult(
        agent_id="learning",
        agent_name="Learning & Postmortem Agent",
        role="Generates structured postmortem and retains verified outcomes in Hindsight",
        status="completed",
        execution_mode=mode if mode == "groq" else ("hindsight" if stored_hindsight else "deterministic"),
        started_at=started,
        finished_at=utc_now_iso(),
        summary=f"Postmortem generated. Memory sync: {retain_detail}",
        output={
            "stored_in_hindsight": stored_hindsight,
            "memory_id": memory_record.memory_id,
            "fallback_used": mode != "groq",
            "llm_error": llm_error,
        },
    )
    return step, postmortem

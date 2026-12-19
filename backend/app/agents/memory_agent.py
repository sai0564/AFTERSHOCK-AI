from __future__ import annotations

import json

from ..llm import groq_gateway
from ..memory import memory_store
from ..models import AgentStepResult, Incident, MemoryMatch, utc_now_iso


async def run_memory_agent(incident: Incident, evidence_summary: str = "") -> tuple[AgentStepResult, list[MemoryMatch]]:
    started = utc_now_iso()
    query = f"{incident.title}. {incident.description}. Service: {incident.affected_service}. {evidence_summary}".strip()

    matches, used_hindsight = await memory_store.recall_memories(
        query=query,
        service_hint=incident.affected_service,
        top_k=4,
    )

    reflection = await memory_store.reflect_on_incident(
        f"Based on past incidents similar to '{incident.title}' affecting '{incident.affected_service}', "
        "what fixes failed or were only temporary, and what verified fix worked?"
    )

    memory_backend = "hindsight" if used_hindsight else "local_record"
    mode = "hindsight" if used_hindsight else "deterministic"
    llm_error: str | None = None

    summary = (
        f"Retrieved {len(matches)} operational memory match(es) via "
        f"{'Hindsight' if used_hindsight else 'local incident archive'}."
    )
    if matches:
        failed = [fa for m in matches for fa in m.failed_actions]
        if failed:
            summary += f" Highlighted prior ineffective action(s): {', '.join(dict.fromkeys(failed))}."

    # Grounded LLM synthesis comparing current incident against retrieved historical memories only
    memory_payload = {
        "current_incident": {
            "title": incident.title,
            "description": incident.description,
            "affected_service": incident.affected_service,
            "evidence_summary": evidence_summary,
        },
        "retrieved_memories": [
            {
                "memory_id": m.memory_id,
                "incident_id": m.incident_id,
                "incident_title": m.incident_title,
                "summary": m.summary,
                "root_cause": m.root_cause,
                "failed_actions": m.failed_actions,
                "successful_action": m.successful_action,
            }
            for m in matches
        ],
        "hindsight_reflection": reflection or "",
    }

    llm_out, used_groq, err = await groq_gateway.chat_json(
        system_prompt=(
            "You are the Operational Memory Agent for AFTERSHOCK AI. Compare the current incident ONLY against "
            "the retrieved_memories array provided. Never invent previous incidents, actions, or outcomes. "
            "If retrieved_memories is empty, explicitly state no prior match exists. "
            "Return strict JSON with keys: summary (string), relevance_notes (list of {memory_id, why_relevant})."
        ),
        user_prompt=json.dumps(memory_payload),
    )
    if used_groq and llm_out:
        mode = "groq"
        if llm_out.get("summary"):
            summary = str(llm_out["summary"])
        notes_by_id = {
            str(item.get("memory_id")): str(item.get("why_relevant", ""))
            for item in (llm_out.get("relevance_notes") or [])
            if isinstance(item, dict) and item.get("memory_id")
        }
        for m in matches:
            if m.memory_id in notes_by_id and notes_by_id[m.memory_id]:
                m.why_relevant = notes_by_id[m.memory_id]
    else:
        llm_error = err

    step = AgentStepResult(
        agent_id="memory",
        agent_name="Operational Memory Agent",
        role="Recalls similar past incidents, failed fixes, and verified outcomes from Hindsight",
        status="completed",
        execution_mode=mode,
        started_at=started,
        finished_at=utc_now_iso(),
        summary=summary,
        output={
            "used_hindsight": used_hindsight,
            "memory_backend": memory_backend,
            "matches_count": len(matches),
            "hindsight_reflection": reflection or "",
            "fallback_used": mode != "groq",
            "llm_error": llm_error,
        },
    )
    return step, matches

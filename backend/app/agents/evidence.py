from __future__ import annotations

import re
from typing import Any

from ..llm import groq_gateway
from ..models import AgentStepResult, Incident, SimulationState, utc_now_iso


def _extract_deterministic_facts(incident: Incident, sim_state: SimulationState) -> dict[str, Any]:
    facts: list[str] = []
    assumptions: list[str] = []
    missing: list[str] = []

    for svc in sim_state.services:
        if svc.status != "healthy":
            detail = f"{svc.id} is {svc.status} (latency={svc.latency_ms:.0f}ms, error_rate={svc.error_rate:.1f}%)"
            if svc.kind == "database":
                detail += f", connections={svc.db_connections}/{svc.db_max_connections}"
            if svc.notes:
                detail += f" — {svc.notes}"
            facts.append(detail)

    combined_logs = list(sim_state.recent_logs)
    for ev in incident.evidence:
        if ev.raw_excerpt:
            combined_logs.extend(ev.raw_excerpt.splitlines())
        for f in ev.observed_facts:
            if f not in facts:
                facts.append(f)
        for m in ev.missing_evidence:
            if m not in missing:
                missing.append(m)

    log_blob = "\n".join(combined_logs)
    if re.search(r"QueuePool|connection slots|idle in transaction|db_connections", log_blob, re.IGNORECASE):
        facts.append("Log signature matches SQL connection pool exhaustion / idle-in-transaction contention.")
        missing.append("Live pg_stat_activity query dump & PgBouncer pool metrics should be verified.")
    elif re.search(r"KeyError|v2\.14\.0-bad|500 Internal Server", log_blob, re.IGNORECASE):
        facts.append("Error spike aligns chronologically with api-gateway v2.14.0-bad deployment.")
    elif re.search(r"Redis|max number of clients|TokenSessionLookupError", log_blob, re.IGNORECASE):
        facts.append("Auth service errors correlate directly with Redis session cache socket exhaustion.")
    elif re.search(r"worker_pool|504|export|timeout", log_blob, re.IGNORECASE):
        facts.append("API gateway worker queue saturated under long-running requests without circuit breaker.")

    if not incident.evidence:
        missing.append("No external log file or screenshot uploaded yet; relying on telemetry stream.")

    assumptions.append("Telemetry correlation indicates temporal overlap, requiring root-cause verification.")

    return {
        "observed_facts": facts[:10],
        "assumptions": assumptions,
        "missing_evidence": list(dict.fromkeys(missing))[:6],
        "log_lines_analyzed": len(combined_logs),
    }


async def run_evidence_agent(incident: Incident, sim_state: SimulationState) -> AgentStepResult:
    started = utc_now_iso()
    det = _extract_deterministic_facts(incident, sim_state)
    mode = "deterministic"
    llm_error: str | None = None

    prompt_payload = (
        f"Incident: {incident.title}\nDescription: {incident.description}\n"
        f"Observed service facts:\n- " + "\n- ".join(det["observed_facts"] or ["None"]) + "\n"
        f"Recent telemetry logs:\n" + "\n".join(sim_state.recent_logs[-12:])
    )
    llm_out, used_groq, err = await groq_gateway.chat_json(
        system_prompt=(
            "You are the Evidence Analysis Agent for AFTERSHOCK AI. Strictly separate directly observed facts "
            "from assumptions and identify missing evidence. Never fabricate log lines, metrics, or services not in input. "
            "Return strict JSON with keys: summary (string), observed_facts (list[str]), assumptions (list[str]), missing_evidence (list[str])."
        ),
        user_prompt=prompt_payload,
    )
    if used_groq and llm_out:
        mode = "groq"
        det["observed_facts"] = [str(x) for x in llm_out.get("observed_facts", det["observed_facts"])]
        det["assumptions"] = [str(x) for x in llm_out.get("assumptions", det["assumptions"])]
        det["missing_evidence"] = [str(x) for x in llm_out.get("missing_evidence", det["missing_evidence"])]
        summary = str(llm_out.get("summary", "")) or (
            f"Analyzed {det['log_lines_analyzed']} log/telemetry lines via Groq; isolated {len(det['observed_facts'])} observed facts."
        )
    else:
        llm_error = err
        summary = f"Analyzed {det['log_lines_analyzed']} log/telemetry lines; isolated {len(det['observed_facts'])} observed facts."

    det["fallback_used"] = mode != "groq"
    det["llm_error"] = llm_error

    return AgentStepResult(
        agent_id="evidence",
        agent_name="Evidence Analysis Agent",
        role="Separates observed log/telemetry facts from assumptions",
        status="completed",
        execution_mode=mode,
        started_at=started,
        finished_at=utc_now_iso(),
        summary=summary,
        output=det,
    )

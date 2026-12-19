from __future__ import annotations

from collections import deque
import json
from typing import Any

from ..llm import groq_gateway
from ..models import AgentStepResult, Incident, SimulationState, utc_now_iso


async def run_dependency_agent(incident: Incident, sim_state: SimulationState) -> AgentStepResult:
    started = utc_now_iso()
    service_map = {s.id: s for s in sim_state.services}

    downstream: dict[str, list[str]] = {s.id: [] for s in sim_state.services}
    upstream: dict[str, list[str]] = {s.id: [] for s in sim_state.services}
    for edge in sim_state.edges:
        downstream.setdefault(edge.source, []).append(edge.target)
        upstream.setdefault(edge.target, []).append(edge.source)

    start = incident.affected_service if incident.affected_service in service_map else "api-gateway"

    visited_down: list[str] = []
    q = deque([start])
    seen = {start}
    while q:
        curr = q.popleft()
        for nxt in downstream.get(curr, []):
            if nxt not in seen:
                seen.add(nxt)
                visited_down.append(nxt)
                q.append(nxt)

    impacted_upstream = [u for u in upstream.get(start, []) if service_map[u].status != "healthy"]
    unhealthy_deps = [d for d in visited_down if service_map[d].status != "healthy"]
    all_unhealthy = [s.id for s in sim_state.services if s.status != "healthy"]

    deepest_fault = None
    for candidate in reversed(visited_down):
        if service_map[candidate].status == "outage":
            deepest_fault = candidate
            break
    if not deepest_fault:
        for s in sim_state.services:
            if s.status == "outage":
                deepest_fault = s.id
                break

    next_checks = []
    if deepest_fault and deepest_fault in service_map:
        node = service_map[deepest_fault]
        next_checks.append(f"Inspect {node.id} ({node.kind}) — currently {node.status}, latency={node.latency_ms:.0f}ms")
    for dep in unhealthy_deps:
        if dep != deepest_fault:
            next_checks.append(f"Verify downstream health of {dep} ({service_map[dep].status})")

    findings: dict[str, Any] = {
        "entry_service": start,
        "downstream_dependencies": visited_down,
        "impacted_upstream": impacted_upstream,
        "unhealthy_services": all_unhealthy,
        "suspected_chokepoint": deepest_fault or start,
        "next_checks": next_checks or [f"Check metrics on {start}"],
    }

    mode = "deterministic"
    llm_error: str | None = None
    summary = (
        f"Traced dependency graph from {start}: {len(all_unhealthy)} services impacted "
        f"({', '.join(all_unhealthy) if all_unhealthy else 'none'}); deepest chokepoint: {findings['suspected_chokepoint']}."
    )

    graph_context = {
        "incident": incident.title,
        "entry_service": start,
        "services": [
            {
                "id": s.id,
                "kind": s.kind,
                "status": s.status,
                "latency_ms": s.latency_ms,
                "error_rate": s.error_rate,
                "db_connections": s.db_connections if s.kind == "database" else None,
            }
            for s in sim_state.services
        ],
        "edges": [{"source": e.source, "target": e.target, "relation": e.relation} for e in sim_state.edges],
        "computed_chokepoint": findings["suspected_chokepoint"],
        "unhealthy_services": all_unhealthy,
    }
    llm_out, used_groq, err = await groq_gateway.chat_json(
        system_prompt=(
            "You are the Dependency Investigation Agent for AFTERSHOCK AI. Analyze the exact service dependency graph "
            "and current telemetry provided. Only reference service IDs and numbers present in the input; never invent services or metrics. "
            "Return strict JSON with keys: summary (string), suspected_chokepoint (string), next_checks (list[str])."
        ),
        user_prompt=json.dumps(graph_context),
    )
    if used_groq and llm_out:
        mode = "groq"
        if llm_out.get("summary"):
            summary = str(llm_out["summary"])
        chokepoint_candidate = str(llm_out.get("suspected_chokepoint", ""))
        if chokepoint_candidate in service_map:
            findings["suspected_chokepoint"] = chokepoint_candidate
        if isinstance(llm_out.get("next_checks"), list) and llm_out["next_checks"]:
            findings["next_checks"] = [str(x) for x in llm_out["next_checks"][:5]]
    else:
        llm_error = err

    findings["fallback_used"] = mode != "groq"
    findings["llm_error"] = llm_error

    return AgentStepResult(
        agent_id="dependency",
        agent_name="Dependency Investigation Agent",
        role="Maps service blast radius and upstream/downstream chokepoints",
        status="completed",
        execution_mode=mode,
        started_at=started,
        finished_at=utc_now_iso(),
        summary=summary,
        output=findings,
    )

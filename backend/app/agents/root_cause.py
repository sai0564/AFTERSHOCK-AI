from __future__ import annotations

import uuid
from typing import Any

from ..llm import groq_gateway
from ..models import AgentStepResult, Hypothesis, Incident, MemoryMatch, utc_now_iso


def _deterministic_hypotheses(
    incident: Incident,
    evidence_out: dict[str, Any],
    dep_out: dict[str, Any],
    memories: list[MemoryMatch],
) -> list[Hypothesis]:
    facts = evidence_out.get("observed_facts", [])
    missing = evidence_out.get("missing_evidence", [])
    facts_blob = " ".join(facts + [incident.title, incident.description]).lower()

    has_learned_db_memory = any(
        "reconfigure_db_pool" in (m.successful_action or "") or "pgbouncer" in m.summary.lower()
        for m in memories
    )
    has_prior_restart_warning = any("restart_app" in m.failed_actions for m in memories)

    if any(k in facts_blob for k in ("pool", "connection", "postgres", "idle in transaction", "slots")):
        base_conf = 0.91 if has_learned_db_memory else 0.78
        mem_support = [
            f"Historical match '{m.incident_title}' (relevance {m.relevance_score:.0%}) confirms connection pool saturation pattern."
            for m in memories[:2]
        ]
        if has_prior_restart_warning:
            mem_support.append("Prior incident history confirms app restart only yields temporary relief.")
        return [
            Hypothesis(
                id=f"hyp-{uuid.uuid4().hex[:6]}",
                rank=1,
                title="PostgreSQL Connection Pool Exhaustion via Leaked Idle-in-Transaction Sessions",
                description=(
                    "api-gateway QueuePool and idle-in-transaction backends are exhausting postgres-primary connection slots, "
                    "cascading into 504 timeouts across api-gateway and auth-service."
                ),
                confidence=base_conf,
                status="suspected",
                supporting_evidence=[f for f in facts[:4]] + mem_support,
                contradicting_evidence=[],
                missing_evidence=missing or ["Live pg_stat_activity breakdown confirming pool owner PIDs."],
            ),
            Hypothesis(
                id=f"hyp-{uuid.uuid4().hex[:6]}",
                rank=2,
                title="Transient API Gateway Thread Hang",
                description="api-gateway worker threads stalled independently of database connection limits.",
                confidence=0.22,
                status="suspected",
                supporting_evidence=["High api-gateway p99 latency and 504 responses."],
                contradicting_evidence=["postgres-primary explicitly reports 99/100 active slots and FATAL slot reservation errors."],
                missing_evidence=["Thread dump from api-gateway workers."],
            ),
        ]

    if any(k in facts_blob for k in ("keyerror", "v2.14.0", "deploy", "rollout")):
        return [
            Hypothesis(
                id=f"hyp-{uuid.uuid4().hex[:6]}",
                rank=1,
                title="Regression in api-gateway Release v2.14.0-bad",
                description="Recent rollout introduced unhandled KeyError in billing_guard.py causing 500 error spike.",
                confidence=0.88,
                status="suspected",
                supporting_evidence=facts[:4],
                contradicting_evidence=[],
                missing_evidence=missing or ["Diff of commit 9f41c2a vs v2.13.4."],
            )
        ]

    if any(k in facts_blob for k in ("redis", "max number of clients", "token")):
        return [
            Hypothesis(
                id=f"hyp-{uuid.uuid4().hex[:6]}",
                rank=1,
                title="Redis Session Cache Connection Exhaustion Cascading to Auth Service",
                description="redis-cache hit maxclients/socket reset, breaking auth-service token lookup.",
                confidence=0.86,
                status="suspected",
                supporting_evidence=facts[:4],
                contradicting_evidence=[],
                missing_evidence=missing or ["Redis INFO clients output."],
            )
        ]

    if any(k in facts_blob for k in ("worker_pool", "export", "circuit breaker", "timeout")):
        return [
            Hypothesis(
                id=f"hyp-{uuid.uuid4().hex[:6]}",
                rank=1,
                title="API Worker Saturation on Unbounded Export Route",
                description="Missing circuit breaker and slow report aggregation exhausted api-gateway worker pool.",
                confidence=0.83,
                status="suspected",
                supporting_evidence=facts[:4],
                contradicting_evidence=[],
                missing_evidence=missing or ["Per-endpoint latency histogram."],
            )
        ]

    chokepoint = dep_out.get("suspected_chokepoint", incident.affected_service)
    return [
        Hypothesis(
            id=f"hyp-{uuid.uuid4().hex[:6]}",
            rank=1,
            title=f"Service Degradation Originating at {chokepoint}",
            description=f"Observed errors and dependency tracing point to {chokepoint} as primary suspected bottleneck.",
            confidence=0.64,
            status="suspected",
            supporting_evidence=facts[:4] or [incident.description],
            contradicting_evidence=[],
            missing_evidence=missing or ["Additional service-level logs and metrics."],
        )
    ]


async def run_root_cause_agent(
    incident: Incident,
    evidence_out: dict[str, Any],
    dep_out: dict[str, Any],
    memories: list[MemoryMatch],
) -> tuple[AgentStepResult, list[Hypothesis]]:
    started = utc_now_iso()
    hypotheses = _deterministic_hypotheses(incident, evidence_out, dep_out, memories)
    mode = "deterministic"
    llm_error: str | None = None

    mem_summary = "\n".join(
        f"- {m.incident_id or m.memory_id}: {m.incident_title} | root_cause={m.root_cause} | failed={m.failed_actions} | succeeded={m.successful_action}"
        for m in memories[:3]
    ) or "None"
    prompt = (
        f"Incident: {incident.title}\nDescription: {incident.description}\n"
        f"Observed facts: {evidence_out.get('observed_facts', [])}\n"
        f"Missing evidence: {evidence_out.get('missing_evidence', [])}\n"
        f"Dependency chokepoint: {dep_out.get('suspected_chokepoint')}\n"
        f"Retrieved Historical Memories:\n{mem_summary}\n\n"
        "Return strict JSON with key 'hypotheses' containing 1-2 ranked items. Each item has: "
        "rank (int), title (str), description (str), confidence (float 0..1), "
        "supporting_evidence (list[str]), contradicting_evidence (list[str]), missing_evidence (list[str]). "
        "Do not fabricate logs, metrics, or prior incidents; mark hypotheses as suspected, not confirmed."
    )
    llm_out, used_groq, err = await groq_gateway.chat_json(
        system_prompt=(
            "You are the Root Cause Investigation Agent for AFTERSHOCK AI. Synthesize ONLY the provided evidence, "
            "dependency findings, and retrieved memories into ranked hypotheses in strict JSON."
        ),
        user_prompt=prompt,
    )
    if used_groq and llm_out and isinstance(llm_out.get("hypotheses"), list) and llm_out["hypotheses"]:
        mode = "groq"
        parsed: list[Hypothesis] = []
        for idx, item in enumerate(llm_out["hypotheses"][:3], start=1):
            parsed.append(
                Hypothesis(
                    id=f"hyp-{uuid.uuid4().hex[:6]}",
                    rank=int(item.get("rank", idx)),
                    title=str(item.get("title", "Suspected Root Cause")),
                    description=str(item.get("description", "")),
                    confidence=min(0.98, max(0.1, float(item.get("confidence", 0.7)))),
                    status="suspected",
                    supporting_evidence=[str(x) for x in item.get("supporting_evidence", [])],
                    contradicting_evidence=[str(x) for x in item.get("contradicting_evidence", [])],
                    missing_evidence=[str(x) for x in item.get("missing_evidence", [])],
                )
            )
        hypotheses = parsed
    else:
        llm_error = err

    top = hypotheses[0]
    step = AgentStepResult(
        agent_id="root_cause",
        agent_name="Root Cause Investigation Agent",
        role="Synthesizes evidence, dependencies, and Hindsight memory into ranked hypotheses",
        status="completed",
        execution_mode=mode,
        started_at=started,
        finished_at=utc_now_iso(),
        summary=f"Top suspected hypothesis ({top.confidence:.0%} confidence): {top.title}",
        output={
            "hypothesis_count": len(hypotheses),
            "top_confidence": top.confidence,
            "fallback_used": mode != "groq",
            "llm_error": llm_error,
        },
    )
    return step, hypotheses

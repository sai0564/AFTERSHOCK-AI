from __future__ import annotations

import uuid
from typing import Any

from ..llm import groq_gateway
from ..models import AgentStepResult, Hypothesis, Incident, MemoryMatch, RecoveryStep, utc_now_iso


def _build_recovery_steps(
    incident: Incident,
    hypotheses: list[Hypothesis],
    memories: list[MemoryMatch],
    dep_out: dict[str, Any],
) -> list[RecoveryStep]:
    top_title = (hypotheses[0].title if hypotheses else incident.title).lower()
    blob = f"{top_title} {incident.title} {incident.description}".lower()

    failed_restart = any("restart_app" in m.failed_actions for m in memories)
    verified_db_fix = next(
        (m for m in memories if m.successful_action in {"reconfigure_db_pool", "terminate_idle_and_tune_pool"}),
        None,
    )

    if any(k in blob for k in ("pool", "postgres", "connection", "idle")):
        warnings = []
        if failed_restart:
            warnings.append(
                "Avoid restarting api-gateway alone: historical memory shows application restart only provided ~30s of temporary relief."
            )
        if verified_db_fix:
            reason = (
                f"Previously verified in '{verified_db_fix.incident_title}': terminating leaked idle-in-transaction "
                "sessions and enabling PgBouncer transaction pooling permanently resolved pool exhaustion."
            )
        else:
            reason = (
                "Current telemetry shows DB connections saturated with idle-in-transaction leaks, and historical "
                "memory warns that restarting the app failed to hold."
            )

        return [
            RecoveryStep(
                id=f"rec-{uuid.uuid4().hex[:6]}",
                action_key="reconfigure_db_pool",
                title="Terminate Leaked Idle DB Sessions & Enable PgBouncer Pool Tuning",
                target_service="postgres-primary",
                description=(
                    f"{reason} Action sets idle_in_transaction_session_timeout=30s, enables transaction pooling, "
                    "and adjusts api-gateway pool_size=40 / pool_recycle=300."
                ),
                risk_level="medium",
                expected_impact="Drops DB connections from ~99/100 to <30/100 and restores api-gateway latency below 50ms.",
                verification_steps=[
                    "Verify postgres-primary active connections < 35/100",
                    "Confirm api-gateway 504 error rate drops below 0.5%",
                    "Monitor connection stability for 2 minutes (no rebound)",
                ],
                warnings=warnings,
                avoids_failed_action="restart_app" if failed_restart else None,
                requires_approval=True,
                approval_status="pending",
            )
        ]

    if any(k in blob for k in ("v2.14.0", "keyerror", "deploy", "regression")):
        return [
            RecoveryStep(
                id=f"rec-{uuid.uuid4().hex[:6]}",
                action_key="rollback_deployment",
                title="Rollback api-gateway from v2.14.0-bad to v2.13.4",
                target_service="api-gateway",
                description="Reverts the breaking billing_guard.py change introduced in v2.14.0-bad.",
                risk_level="low",
                expected_impact="Eliminates HTTP 500 KeyError spikes immediately.",
                verification_steps=[
                    "Confirm active version == v2.13.4",
                    "Verify HTTP 500 rate drops to <0.3%",
                ],
                warnings=["Do not restart v2.14.0-bad containers; code defect persists across restarts."],
                avoids_failed_action="restart_app",
                requires_approval=True,
                approval_status="pending",
            )
        ]

    if any(k in blob for k in ("redis", "session", "auth")):
        return [
            RecoveryStep(
                id=f"rec-{uuid.uuid4().hex[:6]}",
                action_key="reset_redis_session_pool",
                title="Flush Stale Redis Client Sockets & Raise maxclients",
                target_service="redis-cache",
                description="Evicts leaked auth-service sockets and increases maxclients headroom.",
                risk_level="medium",
                expected_impact="Restores auth-service token lookup latency and clears 503 responses.",
                verification_steps=[
                    "Confirm redis-cache connected clients stabilized",
                    "Verify auth-service 503 rate drops to 0%",
                ],
                warnings=["Active uncached sessions may trigger brief token re-validation."],
                requires_approval=True,
                approval_status="pending",
            )
        ]

    if any(k in blob for k in ("worker", "export", "circuit", "timeout")):
        return [
            RecoveryStep(
                id=f"rec-{uuid.uuid4().hex[:6]}",
                action_key="scale_api_workers_circuit_break",
                title="Enable 2s Route Circuit Breaker & Scale API Workers (64 -> 128)",
                target_service="api-gateway",
                description="Isolates slow export queries with a circuit breaker and doubles worker capacity.",
                risk_level="low",
                expected_impact="Clears worker queue backlog and restores checkout latency.",
                verification_steps=[
                    "Check worker queue depth drops to 0",
                    "Confirm API p99 latency < 100ms",
                ],
                warnings=[],
                requires_approval=True,
                approval_status="pending",
            )
        ]

    target = dep_out.get("suspected_chokepoint", incident.affected_service)
    return [
        RecoveryStep(
            id=f"rec-{uuid.uuid4().hex[:6]}",
            action_key="safe_diagnostic_remediation",
            title=f"Apply Controlled Pool & Health Remediation on {target}",
            target_service=target,
            description=f"Safely drains stuck requests and rebalances service configuration on {target}.",
            risk_level="low",
            expected_impact=f"Restores {target} and downstream dependents to healthy baseline.",
            verification_steps=[f"Verify {target} health check returns 200 OK"],
            warnings=[],
            requires_approval=True,
            approval_status="pending",
        )
    ]


async def run_recovery_agent(
    incident: Incident,
    hypotheses: list[Hypothesis],
    memories: list[MemoryMatch],
    dep_out: dict[str, Any],
) -> tuple[AgentStepResult, list[RecoveryStep]]:
    started = utc_now_iso()
    steps = _build_recovery_steps(incident, hypotheses, memories, dep_out)
    mode = "deterministic"
    llm_error: str | None = None

    if steps:
        primary = steps[0]
        prompt = (
            f"Incident: {incident.title}\n"
            f"Top hypothesis: {hypotheses[0].title if hypotheses else 'Unknown'}\n"
            f"Selected safe action key: {primary.action_key} on {primary.target_service}\n"
            f"Retrieved memories: {[{'id': m.incident_id, 'title': m.incident_title, 'failed': m.failed_actions, 'succeeded': m.successful_action} for m in memories[:2]]}\n\n"
            "Refine the explanation, expected impact, warnings, and verification steps for this exact action_key. "
            "Never fabricate prior incidents or claim the action has already executed. "
            "Return strict JSON with keys: title (str), description (str), expected_impact (str), warnings (list[str]), verification_steps (list[str])."
        )
        llm_out, used_groq, err = await groq_gateway.chat_json(
            system_prompt=(
                "You are the Recovery Intelligence Agent for AFTERSHOCK AI. Prioritize safe, human-approved recovery, "
                "warn against previously failed fixes present in memories, and respond in strict JSON."
            ),
            user_prompt=prompt,
        )
        if used_groq and llm_out:
            mode = "groq"
            primary.title = str(llm_out.get("title", primary.title))
            primary.description = str(llm_out.get("description", primary.description))
            primary.expected_impact = str(llm_out.get("expected_impact", primary.expected_impact))
            if llm_out.get("warnings"):
                primary.warnings = [str(x) for x in llm_out["warnings"]]
            if llm_out.get("verification_steps"):
                primary.verification_steps = [str(x) for x in llm_out["verification_steps"]]
        else:
            llm_error = err

    step = AgentStepResult(
        agent_id="recovery",
        agent_name="Recovery Intelligence Agent",
        role="Generates safe, human-gated recovery plan avoiding failed historical actions",
        status="completed",
        execution_mode=mode,
        started_at=started,
        finished_at=utc_now_iso(),
        summary=(
            f"Recommended '{steps[0].title}' (risk={steps[0].risk_level}, awaiting human approval)."
            if steps
            else "No recovery step generated."
        ),
        output={
            "recommended_action": steps[0].action_key if steps else None,
            "avoids_failed_action": steps[0].avoids_failed_action if steps else None,
            "requires_human_approval": True,
            "fallback_used": mode != "groq",
            "llm_error": llm_error,
        },
    )
    return step, steps

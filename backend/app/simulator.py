from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from .models import HealthStatus, MetricPoint, ServiceEdge, ServiceNode, SimulationState


SCENARIO_LOGS: dict[str, list[str]] = {
    "db_pool_exhaustion": [
        "05:38:12Z [postgres-primary] WARNING: active connections reached 88/100 (29 idle in transaction > 120s)",
        "05:39:04Z [api-gateway] ERROR sqlalchemy.exc.TimeoutError: QueuePool limit of size 20 overflow 10 reached, connection timed out, timeout 30.00",
        "05:39:19Z [postgres-primary] FATAL: remaining connection slots are reserved for non-replication superuser connections",
        "05:39:41Z [auth-service] ERROR failed to acquire DB session from postgres-primary within 1500ms",
        "05:40:03Z [api-gateway] WARN POST /api/v1/checkout -> 504 Gateway Timeout (4820ms)",
        "05:40:28Z [web-frontend] ERROR upstream /api/v1/checkout returned 504; p99 latency 5120ms",
    ],
    "api_timeout": [
        "05:38:15Z [api-gateway] WARN worker_pool active_threads=64/64 queue_depth=184",
        "05:39:02Z [api-gateway] ERROR upstream request timeout after 5000ms on /api/v1/orders/export",
        "05:39:30Z [api-gateway] WARN circuit breaker not configured for slow report aggregation route",
        "05:40:10Z [web-frontend] ERROR HTTP 504 from api-gateway (error_rate=35.0%)",
    ],
    "failed_deployment": [
        "05:37:50Z [deploy-bot] INFO rolled out api-gateway image v2.14.0-bad (commit 9f41c2a)",
        "05:38:22Z [api-gateway] ERROR KeyError: 'tenant_quota_tier' in billing_guard.py:84",
        "05:38:45Z [api-gateway] ERROR unhandled 500 Internal Server Error on 62% of /api/v1/projects requests",
        "05:39:18Z [web-frontend] ERROR API responses failing with HTTP 500 after v2.14.0-bad rollout",
    ],
    "auth_dependency_failure": [
        "05:38:08Z [redis-cache] ERROR ConnectionResetError: max number of clients reached / socket reset by peer",
        "05:38:33Z [auth-service] ERROR TokenSessionLookupError: redis-cache unreachable (timeout 1900ms)",
        "05:39:05Z [api-gateway] WARN auth-service returned 503 Service Unavailable for 31% of requests",
        "05:39:42Z [web-frontend] ERROR user session validation failed (503)",
    ],
}


class InfrastructureSimulator:
    def __init__(self) -> None:
        self.active_scenario: str | None = None
        self.services: dict[str, ServiceNode] = self._initial_services()
        self.edges: list[ServiceEdge] = [
            ServiceEdge(id="e1", source="web-frontend", target="api-gateway", relation="HTTPS / REST"),
            ServiceEdge(id="e2", source="api-gateway", target="auth-service", relation="JWT / Verify"),
            ServiceEdge(id="e3", source="api-gateway", target="postgres-primary", relation="SQL Pool"),
            ServiceEdge(id="e4", source="auth-service", target="postgres-primary", relation="User Store"),
            ServiceEdge(id="e5", source="auth-service", target="redis-cache", relation="Session Cache"),
        ]
        self.recent_logs: list[str] = [
            "05:35:00Z [api-gateway] INFO health check passed (latency=26ms)",
            "05:35:30Z [postgres-primary] INFO connections=18/100 buffer_hit=99.4%",
            "05:36:00Z [auth-service] INFO token verification p95=14ms",
        ]
        self.metrics: list[MetricPoint] = self._seed_metrics()

    def _initial_services(self) -> dict[str, ServiceNode]:
        return {
            "web-frontend": ServiceNode(
                id="web-frontend",
                name="Web Command UI",
                kind="frontend",
                status="healthy",
                latency_ms=32.0,
                error_rate=0.1,
                cpu_pct=18.0,
                version="v2.13.4",
            ),
            "api-gateway": ServiceNode(
                id="api-gateway",
                name="Core API Gateway",
                kind="api",
                status="healthy",
                latency_ms=28.0,
                error_rate=0.2,
                cpu_pct=24.0,
                version="v2.13.4",
            ),
            "auth-service": ServiceNode(
                id="auth-service",
                name="Auth & Session Service",
                kind="auth",
                status="healthy",
                latency_ms=16.0,
                error_rate=0.05,
                cpu_pct=15.0,
                version="v1.19.2",
            ),
            "postgres-primary": ServiceNode(
                id="postgres-primary",
                name="PostgreSQL Primary",
                kind="database",
                status="healthy",
                latency_ms=9.0,
                error_rate=0.0,
                cpu_pct=21.0,
                db_connections=18,
                db_max_connections=100,
                version="v16.4",
            ),
            "redis-cache": ServiceNode(
                id="redis-cache",
                name="Redis Session Cache",
                kind="cache",
                status="healthy",
                latency_ms=3.0,
                error_rate=0.0,
                cpu_pct=11.0,
                version="v7.2",
            ),
        }

    def _seed_metrics(self) -> list[MetricPoint]:
        now = datetime.now(timezone.utc)
        points: list[MetricPoint] = []
        for idx in range(10, 0, -1):
            ts = (now - timedelta(minutes=idx * 2)).strftime("%H:%M:%S")
            points.append(
                MetricPoint(
                    timestamp=ts,
                    api_latency_ms=26.0 + (idx % 4) * 2.5,
                    error_rate=0.1,
                    db_connections=17 + (idx % 3),
                    cpu_pct=22.0 + (idx % 5),
                )
            )
        return points

    def _append_metric_point(self) -> None:
        api = self.services["api-gateway"]
        db = self.services["postgres-primary"]
        ts = datetime.now(timezone.utc).strftime("%H:%M:%S")
        self.metrics.append(
            MetricPoint(
                timestamp=ts,
                api_latency_ms=round(api.latency_ms, 1),
                error_rate=round(api.error_rate, 2),
                db_connections=db.db_connections,
                cpu_pct=round(api.cpu_pct, 1),
            )
        )
        self.metrics = self.metrics[-24:]

    def overall_health(self) -> HealthStatus:
        statuses = {s.status for s in self.services.values()}
        if "outage" in statuses:
            return "outage"
        if "degraded" in statuses:
            return "degraded"
        return "healthy"

    def get_state(self) -> SimulationState:
        return SimulationState(
            active_scenario=self.active_scenario,
            overall_health=self.overall_health(),
            services=list(self.services.values()),
            edges=self.edges,
            metrics=self.metrics,
            recent_logs=self.recent_logs[-20:],
        )

    def trigger_fault(self, scenario_key: str) -> list[str]:
        self.active_scenario = scenario_key
        if scenario_key == "db_pool_exhaustion":
            self.services["postgres-primary"].status = "outage"
            self.services["postgres-primary"].db_connections = 99
            self.services["postgres-primary"].latency_ms = 840.0
            self.services["postgres-primary"].cpu_pct = 89.0
            self.services["postgres-primary"].notes = "99/100 slots active; 31 leaked idle-in-transaction sessions"

            self.services["api-gateway"].status = "outage"
            self.services["api-gateway"].latency_ms = 4820.0
            self.services["api-gateway"].error_rate = 38.4
            self.services["api-gateway"].cpu_pct = 76.0
            self.services["api-gateway"].notes = "QueuePool timeout waiting for postgres-primary"

            self.services["auth-service"].status = "degraded"
            self.services["auth-service"].latency_ms = 1450.0
            self.services["auth-service"].error_rate = 14.2
            self.services["auth-service"].cpu_pct = 58.0
            self.services["auth-service"].notes = "DB session lookup delayed"

            self.services["web-frontend"].status = "degraded"
            self.services["web-frontend"].latency_ms = 5120.0
            self.services["web-frontend"].error_rate = 29.5
            self.services["web-frontend"].notes = "504 timeouts on checkout and order APIs"

        elif scenario_key == "api_timeout":
            self.services["api-gateway"].status = "outage"
            self.services["api-gateway"].latency_ms = 5400.0
            self.services["api-gateway"].error_rate = 44.0
            self.services["api-gateway"].cpu_pct = 94.0
            self.services["api-gateway"].notes = "Worker pool saturated on export route"

            self.services["web-frontend"].status = "degraded"
            self.services["web-frontend"].latency_ms = 5600.0
            self.services["web-frontend"].error_rate = 35.0
            self.services["web-frontend"].notes = "Upstream API timing out"

        elif scenario_key == "failed_deployment":
            self.services["api-gateway"].status = "outage"
            self.services["api-gateway"].version = "v2.14.0-bad"
            self.services["api-gateway"].error_rate = 62.0
            self.services["api-gateway"].latency_ms = 910.0
            self.services["api-gateway"].notes = "Bad release v2.14.0-bad throwing KeyError"

            self.services["web-frontend"].status = "degraded"
            self.services["web-frontend"].error_rate = 48.0
            self.services["web-frontend"].notes = "Receiving HTTP 500 from api-gateway"

        elif scenario_key == "auth_dependency_failure":
            self.services["redis-cache"].status = "outage"
            self.services["redis-cache"].latency_ms = 1900.0
            self.services["redis-cache"].error_rate = 70.0
            self.services["redis-cache"].notes = "Max clients reached / socket reset"

            self.services["auth-service"].status = "outage"
            self.services["auth-service"].latency_ms = 2600.0
            self.services["auth-service"].error_rate = 55.0
            self.services["auth-service"].notes = "Cannot reach redis-cache"

            self.services["api-gateway"].status = "degraded"
            self.services["api-gateway"].latency_ms = 2800.0
            self.services["api-gateway"].error_rate = 31.0
            self.services["api-gateway"].notes = "Auth verification returning 503"

        logs = SCENARIO_LOGS.get(scenario_key, [])
        self.recent_logs.extend(logs)
        self.recent_logs = self.recent_logs[-30:]
        self._append_metric_point()
        return logs

    def execute_recovery(self, action_key: str, target_service: str) -> dict[str, Any]:
        ts = datetime.now(timezone.utc).strftime("%H:%M:%SZ")

        # Temporary/ineffective restart during DB pool exhaustion or bad release
        if action_key == "restart_app":
            if self.active_scenario == "db_pool_exhaustion":
                self.services["postgres-primary"].db_connections = 91
                self.services["api-gateway"].latency_ms = 2400.0
                self.services["api-gateway"].error_rate = 19.5
                self.services["api-gateway"].status = "degraded"
                self.recent_logs.append(
                    f"{ts} [recovery-sim] WARN restarted {target_service}: brief drop to 52 connections, rebounded to 91/100 due to leaked pool config"
                )
                self._append_metric_point()
                return {
                    "success": False,
                    "outcome": "temporary_relief_only",
                    "message": (
                        f"Restarted {target_service}, which temporarily dropped connections for ~30s before "
                        "rebounding to 91/100. Root cause (connection pool leak / unpooled sessions) remains."
                    ),
                    "overall_health": self.overall_health(),
                }
            if self.active_scenario == "failed_deployment":
                self.recent_logs.append(
                    f"{ts} [recovery-sim] WARN restarted {target_service} on v2.14.0-bad; KeyError persists"
                )
                self._append_metric_point()
                return {
                    "success": False,
                    "outcome": "no_effect",
                    "message": f"Restarted {target_service}, but broken image v2.14.0-bad is still active.",
                    "overall_health": self.overall_health(),
                }

        # Effective fixes
        if action_key in {"reconfigure_db_pool", "terminate_idle_and_tune_pool"}:
            self._restore_all_healthy()
            self.services["postgres-primary"].db_connections = 26
            self.services["postgres-primary"].notes = "PgBouncer pooling enabled; idle_in_transaction_session_timeout=30s"
            self.services["api-gateway"].notes = "Pool tuned: pool_size=40, max_overflow=20, pool_recycle=300"
            self.recent_logs.append(
                f"{ts} [recovery-sim] INFO terminated 31 idle-in-transaction backends & enabled PgBouncer pool tuning; DB connections=26/100"
            )
            self._append_metric_point()
            return {
                "success": True,
                "outcome": "resolved",
                "message": (
                    "Terminated idle-in-transaction sessions, enabled PgBouncer transaction pooling, and tuned "
                    "api-gateway pool_size=40 / pool_recycle=300. Connections dropped from 99/100 to 26/100; API latency normalized to 28ms."
                ),
                "overall_health": self.overall_health(),
            }

        if action_key == "rollback_deployment":
            self._restore_all_healthy()
            self.services["api-gateway"].version = "v2.13.4"
            self.services["api-gateway"].notes = "Rolled back from v2.14.0-bad to v2.13.4"
            self.recent_logs.append(f"{ts} [recovery-sim] INFO rolled back api-gateway to v2.13.4; error_rate=0.2%")
            self._append_metric_point()
            return {
                "success": True,
                "outcome": "resolved",
                "message": "Rolled back api-gateway from v2.14.0-bad to v2.13.4. Error rate dropped from 62% to 0.2%.",
                "overall_health": self.overall_health(),
            }

        if action_key == "scale_api_workers_circuit_break":
            self._restore_all_healthy()
            self.services["api-gateway"].notes = "Circuit breaker enabled (timeout=2s) + workers scaled 64 -> 128"
            self.recent_logs.append(f"{ts} [recovery-sim] INFO scaled api-gateway workers & enabled 2s circuit breaker")
            self._append_metric_point()
            return {
                "success": True,
                "outcome": "resolved",
                "message": "Enabled circuit breaker on heavy export route and scaled worker pool to 128. Latency returned to 28ms.",
                "overall_health": self.overall_health(),
            }

        if action_key == "reset_redis_session_pool":
            self._restore_all_healthy()
            self.services["redis-cache"].notes = "Evicted stale client sockets & raised maxclients to 10000"
            self.recent_logs.append(f"{ts} [recovery-sim] INFO flushed stale Redis client sockets; auth-service healthy")
            self._append_metric_point()
            return {
                "success": True,
                "outcome": "resolved",
                "message": "Reset stale Redis client connections and raised maxclients limit. Auth and API services recovered.",
                "overall_health": self.overall_health(),
            }

        # Generic safe remediation fallback for custom incidents
        self._restore_all_healthy()
        self.recent_logs.append(f"{ts} [recovery-sim] INFO executed {action_key} on {target_service}; services healthy")
        self._append_metric_point()
        return {
            "success": True,
            "outcome": "resolved",
            "message": f"Executed {action_key} on {target_service}. All simulated services returned to healthy state.",
            "overall_health": self.overall_health(),
        }

    def _restore_all_healthy(self) -> None:
        self.active_scenario = None
        fresh = self._initial_services()
        for sid, node in fresh.items():
            self.services[sid] = node

    def reset(self) -> SimulationState:
        self._restore_all_healthy()
        self.recent_logs = [
            "05:35:00Z [api-gateway] INFO health check passed (latency=26ms)",
            "05:35:30Z [postgres-primary] INFO connections=18/100 buffer_hit=99.4%",
            "05:36:00Z [auth-service] INFO token verification p95=14ms",
        ]
        self._append_metric_point()
        return self.get_state()


simulator = InfrastructureSimulator()

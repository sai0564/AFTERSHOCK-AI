from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi.testclient import TestClient
from app.config import settings
from app.llm import groq_gateway
from app.main import app


def _fake_completion(payload: dict) -> SimpleNamespace:
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(payload)))]
    )


class _FakeSuccessCompletions:
    async def create(self, **kwargs):
        messages = kwargs.get("messages", [])
        sys_text = (messages[0]["content"] if messages else "").lower()
        if "incident intake agent" in sys_text:
            return _fake_completion(
                {
                    "summary": "LLM normalized 504 gateway timeout & DB slot exhaustion.",
                    "observed_facts": ["postgres-primary slots 99/100", "api-gateway 504 timeouts"],
                    "extracted_services": ["api-gateway", "postgres-primary"],
                    "missing_evidence": ["Live pg_stat_activity snapshot"],
                }
            )
        if "evidence analysis agent" in sys_text:
            return _fake_completion(
                {
                    "summary": "LLM verified SQL pool exhaustion facts separated from assumptions.",
                    "observed_facts": ["QueuePool limit reached", "99/100 DB connections active"],
                    "assumptions": ["Leaked idle-in-transaction sessions likely originate from api-gateway"],
                    "missing_evidence": ["pg_stat_activity PID ownership"],
                }
            )
        if "dependency investigation agent" in sys_text:
            return _fake_completion(
                {
                    "summary": "LLM traced cascade from api-gateway to postgres-primary chokepoint.",
                    "suspected_chokepoint": "postgres-primary",
                    "next_checks": ["Inspect postgres-primary active/idle sessions"],
                }
            )
        if "operational memory agent" in sys_text:
            return _fake_completion(
                {
                    "summary": "LLM matched INC-2026-089 showing restart_app gave only temporary relief.",
                    "relevance_notes": [
                        {
                            "memory_id": "mem-baseline-089",
                            "why_relevant": "Identical QueuePool and postgres-primary slot saturation.",
                        }
                    ],
                }
            )
        if "root cause investigation agent" in sys_text:
            return _fake_completion(
                {
                    "hypotheses": [
                        {
                            "rank": 1,
                            "title": "LLM-Synthesized PostgreSQL Pool Exhaustion",
                            "description": "Idle-in-transaction sessions exhausted postgres-primary slots.",
                            "confidence": 0.84,
                            "supporting_evidence": ["99/100 connections", "QueuePool timeout"],
                            "contradicting_evidence": [],
                            "missing_evidence": ["pg_stat_activity PID list"],
                        }
                    ]
                }
            )
        if "recovery intelligence agent" in sys_text:
            return _fake_completion(
                {
                    "title": "LLM-Refined PgBouncer Pool Tuning & Idle Session Cleanup",
                    "description": "Terminates idle sessions and tunes pool limits while avoiding restart_app.",
                    "expected_impact": "Drops DB connections below 30/100.",
                    "warnings": ["Avoid restart_app based on INC-2026-089 memory."],
                    "verification_steps": ["Check DB connections < 35/100"],
                }
            )
        if "learning and postmortem agent" in sys_text:
            return _fake_completion(
                {
                    "summary": "LLM postmortem: resolved DB pool exhaustion cleanly.",
                    "root_cause": "Confirmed SQL connection pool exhaustion",
                    "lessons_learned": ["Enable PgBouncer pooling", "Avoid app-only restart"],
                }
            )
        if "specialist 01: investigator" in sys_text:
            return SimpleNamespace(
                choices=[
                    SimpleNamespace(
                        message=SimpleNamespace(
                            content="Hello Engineer! I am INVESTIGATOR. Confirmed facts point to postgres-primary 99/100 connections."
                        )
                    )
                ]
            )
        if "specialist 02: memory" in sys_text:
            return SimpleNamespace(
                choices=[
                    SimpleNamespace(
                        message=SimpleNamespace(
                            content="Greetings! MEMORY found INC-2026-089 where restart_app only gave temporary relief."
                        )
                    )
                ]
            )
        return _fake_completion({"ok": True})


class _FakeSuccessClient:
    def __init__(self) -> None:
        self.chat = SimpleNamespace(completions=_FakeSuccessCompletions())
        self.models = SimpleNamespace(list=self._list_models)

    async def _list_models(self):
        return SimpleNamespace(data=[SimpleNamespace(id=settings.groq_text_model)])


class _FakeFailingCompletions:
    async def create(self, **kwargs):
        raise RuntimeError("Simulated 404 model_not_found from Groq")


class _FakeFailingClient:
    def __init__(self) -> None:
        self.chat = SimpleNamespace(completions=_FakeFailingCompletions())
        self.models = SimpleNamespace(list=self._list_models)

    async def _list_models(self):
        raise RuntimeError("Simulated 401/404 model verification failure")


class TestGroqAgentIntegration(unittest.TestCase):
    def setUp(self) -> None:
        self._orig_key = settings.groq_api_key
        self._orig_model = settings.groq_text_model
        groq_gateway.reset_telemetry()

    def tearDown(self) -> None:
        settings.groq_api_key = self._orig_key
        settings.groq_text_model = self._orig_model
        groq_gateway.reset_telemetry()

    def test_missing_api_key_uses_deterministic_and_reports_unconfigured(self) -> None:
        settings.groq_api_key = ""
        with TestClient(app) as client:
            client.post("/api/demo/reset")
            st = client.get("/api/status").json()
            self.assertEqual(st["llm_status"], "unconfigured")
            self.assertFalse(st["groq_configured"])

            inc = client.post("/api/incidents/simulate", json={"scenario_key": "db_pool_exhaustion"}).json()
            for step in inc["agent_steps"]:
                self.assertEqual(step["execution_mode"], "deterministic")
            client.post("/api/demo/reset")

    def test_api_failure_falls_back_cleanly_and_reports_fallback_status(self) -> None:
        settings.groq_api_key = "gsk_test_dummy_key_for_failure_case"
        with patch.object(groq_gateway, "_client", return_value=_FakeFailingClient()):
            with TestClient(app) as client:
                client.post("/api/demo/reset")
                inc = client.post("/api/incidents/simulate", json={"scenario_key": "db_pool_exhaustion"}).json()
                for step in inc["agent_steps"]:
                    self.assertEqual(step["execution_mode"], "deterministic")
                    if step["agent_id"] != "learning":
                        self.assertTrue(step["output"]["fallback_used"])
                        self.assertIn("Simulated", step["output"]["llm_error"])

                st = client.get("/api/status").json()
                self.assertEqual(st["llm_status"], "fallback_deterministic")
                self.assertGreater(st["llm_failed_calls"], 0)
                self.assertTrue(st["llm_last_error"])
                client.post("/api/demo/reset")

    def test_successful_llm_calls_across_all_7_agents(self) -> None:
        settings.groq_api_key = "gsk_test_dummy_key_for_success_case"
        with patch.object(groq_gateway, "_client", return_value=_FakeSuccessClient()):
            with TestClient(app) as client:
                client.post("/api/demo/reset")
                inc = client.post("/api/incidents/simulate", json={"scenario_key": "db_pool_exhaustion"}).json()
                first_six = [s for s in inc["agent_steps"] if s["agent_id"] != "learning"]
                for step in first_six:
                    self.assertEqual(step["execution_mode"], "groq", f"{step['agent_id']} was {step['execution_mode']}")
                    self.assertFalse(step["output"]["fallback_used"])

                resolved = client.post(
                    f"/api/incidents/{inc['id']}/recovery/decision",
                    json={"decision": "approve"},
                ).json()
                learning_step = next(s for s in resolved["agent_steps"] if s["agent_id"] == "learning")
                self.assertEqual(learning_step["execution_mode"], "groq")
                self.assertFalse(learning_step["output"]["fallback_used"])

                st = client.get("/api/status").json()
                self.assertEqual(st["llm_status"], "active_verified")
                self.assertGreaterEqual(st["llm_successful_calls"], 7)
                self.assertEqual(st["llm_failed_calls"], 0)
                client.post("/api/demo/reset")

    def test_specialist_chat_greetings_and_grounded_patterns(self) -> None:
        settings.groq_api_key = "gsk_test_dummy_key_for_specialist_chat"
        with patch.object(groq_gateway, "_client", return_value=_FakeSuccessClient()):
            with TestClient(app) as client:
                client.post("/api/demo/reset")
                greet = client.post(
                    "/api/agents/investigator/chat",
                    json={"message": "Hi", "history": []},
                ).json()
                self.assertTrue(greet["used_groq"])
                self.assertIn("INVESTIGATOR", greet["reply"])

                mem_reply = client.post(
                    "/api/agents/memory/chat",
                    json={"message": "What failed in past incidents?", "history": []},
                ).json()
                self.assertTrue(mem_reply["used_groq"])
                self.assertIn("restart_app", mem_reply["reply"])

                patterns = client.get("/api/learning/patterns").json()
                self.assertGreaterEqual(patterns["total_memories"], 1)
                self.assertTrue(any(x["action"] == "restart_app" for x in patterns["failed_actions_to_avoid"]))
                client.post("/api/demo/reset")


if __name__ == "__main__":
    unittest.main(verbosity=2)

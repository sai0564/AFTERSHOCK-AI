from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi.testclient import TestClient
from app.main import app


def main() -> None:
    with TestClient(app) as client:
        st = client.get("/api/status").json()
        print("STATUS:", "hindsight_connected=", st["hindsight_connected"], "memories=", st["memory_count"])

        client.post("/api/demo/reset")

        # 1. Trigger Incident #1 (DB Pool Exhaustion)
        inc1 = client.post("/api/incidents/simulate", json={"scenario_key": "db_pool_exhaustion"}).json()
        modes_1 = {s["agent_id"]: s["execution_mode"] for s in inc1["agent_steps"]}
        print(
            "INC1:",
            inc1["id"],
            "status=",
            inc1["status"],
            "agent_modes=",
            modes_1,
            "memories=",
            len(inc1["memory_matches"]),
            "top_conf=",
            inc1["hypotheses"][0]["confidence"],
        )
        assert inc1["status"] == "awaiting_approval"
        assert len(inc1["agent_steps"]) == 7
        assert len(inc1["memory_matches"]) >= 1
        assert inc1["recovery_plan"][0]["avoids_failed_action"] == "restart_app"

        # 2. Test temporary restart warning
        client.post(f"/api/incidents/{inc1['id']}/recovery/test-restart")
        sim_after_restart = client.get("/api/simulation").json()
        print("After test restart overall_health=", sim_after_restart["overall_health"])
        assert sim_after_restart["overall_health"] != "healthy"

        # 3. Voice/Text chat question
        inc1_chat = client.post(
            f"/api/incidents/{inc1['id']}/chat",
            json={"message": "Show failed recovery attempts", "input_mode": "voice"},
        ).json()
        print("Chat messages=", len(inc1_chat["chat_messages"]))
        assert len(inc1_chat["chat_messages"]) >= 3

        # 4. Upload log evidence
        inc1_ev = client.post(
            f"/api/incidents/{inc1['id']}/evidence",
            files={"file": ("db-trace.log", b"05:41:00Z [postgres-primary] ERROR idle in transaction PID 4812\n", "text/plain")},
            data={"note": "Pg stat trace", "source_type": "log"},
        ).json()
        print("Evidence count after upload=", len(inc1_ev["evidence"]))
        assert len(inc1_ev["evidence"]) >= 2

        # 5. Approve recovery -> heals simulation + creates postmortem + stores memory
        resp_done = client.post(
            f"/api/incidents/{inc1['id']}/recovery/decision",
            json={"decision": "approve"},
        )
        print("DECISION RESP:", resp_done.status_code, resp_done.text[:400])
        assert resp_done.status_code == 200
        inc1_done = resp_done.json()
        sim_healthy = client.get("/api/simulation").json()
        print(
            "INC1 resolved:",
            inc1_done["status"],
            "sim_health=",
            sim_healthy["overall_health"],
            "postmortem=",
            bool(inc1_done["postmortem"]),
        )
        assert inc1_done["status"] == "resolved"
        assert sim_healthy["overall_health"] == "healthy"
        assert inc1_done["postmortem"] is not None

        # 6. Trigger Incident #2 -> must retrieve Incident #1's newly learned memory
        inc2 = client.post(
            "/api/incidents/simulate",
            json={
                "scenario_key": "db_pool_exhaustion",
                "title": "Repeat DB Pool Saturation Incident #2",
            },
        ).json()
        recalled_ids = [m.get("incident_id") for m in inc2["memory_matches"]]
        print("INC2 recalled incident IDs=", recalled_ids, "top_conf=", inc2["hypotheses"][0]["confidence"])
        assert inc1["id"] in recalled_ids, f"INC2 did not recall {inc1['id']}: {recalled_ids}"
        assert inc2["hypotheses"][0]["confidence"] >= 0.8

        st_end = client.get("/api/status").json()
        print(
            "FINAL STATUS:",
            "llm_status=",
            st_end["llm_status"],
            "ok_calls=",
            st_end["llm_successful_calls"],
            "failed_calls=",
            st_end["llm_failed_calls"],
            "learning_mode=",
            next(s["execution_mode"] for s in inc1_done["agent_steps"] if s["agent_id"] == "learning"),
        )
        if st_end["groq_configured"]:
            assert st_end["llm_status"] == "active_verified"
            assert st_end["llm_successful_calls"] >= 7

        # Reset demo state cleanly
        client.post("/api/demo/reset")
        print("ALL E2E ASSERTIONS PASSED!")


if __name__ == "__main__":
    main()

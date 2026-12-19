import asyncio
import base64
from contextlib import asynccontextmanager
import uuid

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from .agents.orchestrator import (
    answer_chat_question,
    chat_with_specialist,
    decide_recovery,
    event_hub,
    generate_incident_postmortem,
    run_investigation,
    test_temporary_restart,
)
from .config import settings
from .db import db
from .llm import groq_gateway
from .memory import memory_store
from .models import (
    ChatQuestionRequest,
    CreateIncidentRequest,
    Incident,
    RecoveryDecisionRequest,
    RuntimeSettingsRequest,
    SimulateScenarioRequest,
    SpecialistChatRequest,
    SpecialistChatResponse,
    SpecialistName,
    SystemStatus,
    utc_now_iso,
)
from .simulator import simulator


@asynccontextmanager
async def lifespan(app: FastAPI):
    await memory_store.initialize()
    await groq_gateway.verify_configured_model()
    yield
    await memory_store.shutdown()


app = FastAPI(title="AFTERSHOCK AI Backend", version="0.1.0", lifespan=lifespan)


@app.get("/healthz")
async def healthz():
    return {"status": "ok"}


app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://127.0.0.1:3000", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _build_status() -> SystemStatus:
    incidents = db.list_incidents()
    active = sum(1 for i in incidents if i.status != "resolved")
    resolved = sum(1 for i in incidents if i.status == "resolved")
    critical = sum(1 for i in incidents if i.severity == "critical" and i.status != "resolved")
    h_connected, h_detail = memory_store.status()
    llm_info = groq_gateway.status_summary()
    return SystemStatus(
        groq_configured=groq_gateway.is_configured(),
        groq_text_model=settings.groq_text_model,
        groq_vision_model=settings.groq_vision_model,
        llm_status=llm_info["llm_status"],
        llm_successful_calls=llm_info["llm_successful_calls"],
        llm_failed_calls=llm_info["llm_failed_calls"],
        llm_last_error=llm_info["llm_last_error"],
        llm_last_model=llm_info["llm_last_model"],
        hindsight_mode=settings.hindsight_mode,
        hindsight_connected=h_connected,
        hindsight_detail=h_detail,
        hindsight_bank_id=settings.hindsight_bank_id,
        active_incidents=active,
        resolved_incidents=resolved,
        critical_incidents=critical,
        memory_count=len(db.list_memory_records()),
    )


@app.get("/api/status", response_model=SystemStatus)
async def get_status() -> SystemStatus:
    return _build_status()


@app.post("/api/settings", response_model=SystemStatus)
async def update_settings(payload: RuntimeSettingsRequest) -> SystemStatus:
    if payload.groq_api_key is not None:
        settings.groq_api_key = payload.groq_api_key.strip()
    if payload.groq_text_model:
        settings.groq_text_model = payload.groq_text_model.strip()
    if payload.groq_vision_model:
        settings.groq_vision_model = payload.groq_vision_model.strip()
    if payload.hindsight_mode:
        settings.hindsight_mode = payload.hindsight_mode
    if payload.hindsight_base_url:
        settings.hindsight_base_url = payload.hindsight_base_url.strip()
    if payload.hindsight_api_key is not None:
        settings.hindsight_api_key = payload.hindsight_api_key.strip()

    groq_gateway.reset_telemetry()
    await groq_gateway.verify_configured_model()
    await memory_store.reconfigure()
    return _build_status()


@app.get("/api/simulation")
async def get_simulation():
    return simulator.get_state()


@app.post("/api/simulation/reset")
async def reset_simulation():
    return simulator.reset()


@app.post("/api/demo/reset")
async def reset_demo():
    simulator.reset()
    db.reset_demo_data()
    await memory_store.seed_baseline_if_empty()
    return {"ok": True}


@app.get("/api/incidents", response_model=list[Incident])
async def list_incidents() -> list[Incident]:
    return db.list_incidents()


@app.get("/api/incidents/{incident_id}", response_model=Incident)
async def get_incident(incident_id: str) -> Incident:
    inc = db.get_incident(incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    return inc


@app.post("/api/incidents", response_model=Incident)
async def create_incident(payload: CreateIncidentRequest) -> Incident:
    inc = Incident(
        id=f"INC-{uuid.uuid4().hex[:6].upper()}",
        title=payload.title,
        description=payload.description,
        severity=payload.severity,
        affected_service=payload.affected_service,
        scenario_key=payload.scenario_key,
    )
    db.save_incident(inc)
    if payload.auto_investigate:
        return await run_investigation(inc.id, extra_text=payload.logs, source_type="log" if payload.logs else "text")
    return inc


@app.post("/api/incidents/simulate", response_model=Incident)
async def simulate_incident(payload: SimulateScenarioRequest) -> Incident:
    defaults = {
        "db_pool_exhaustion": (
            "Checkout API 504 Timeouts & PostgreSQL Pool Exhaustion",
            "api-gateway returning 504 Gateway Timeout on /api/v1/checkout; postgres-primary reports 99/100 active connections.",
            "critical",
            "api-gateway",
        ),
        "api_timeout": (
            "API Worker Saturation on Report Export Route",
            "api-gateway worker threads stuck at 64/64 with 504 timeouts.",
            "high",
            "api-gateway",
        ),
        "failed_deployment": (
            "HTTP 500 Spike After api-gateway v2.14.0-bad Rollout",
            "KeyError in billing_guard.py affecting 62% of API traffic immediately after deployment.",
            "critical",
            "api-gateway",
        ),
        "auth_dependency_failure": (
            "Auth Service 503 Cascade from Redis Cache Socket Exhaustion",
            "auth-service failing token lookups with Redis ConnectionResetError.",
            "critical",
            "auth-service",
        ),
    }
    title, desc, sev, svc = defaults[payload.scenario_key]
    logs = simulator.trigger_fault(payload.scenario_key)

    inc = Incident(
        id=f"INC-{uuid.uuid4().hex[:6].upper()}",
        title=payload.title or title,
        description=payload.description or desc,
        severity=sev,  # type: ignore[arg-type]
        affected_service=svc,
        scenario_key=payload.scenario_key,
        created_at=utc_now_iso(),
        updated_at=utc_now_iso(),
    )
    db.save_incident(inc)

    if payload.auto_investigate:
        return await run_investigation(inc.id, extra_text="\n".join(logs), source_type="log")
    return inc


@app.post("/api/incidents/{incident_id}/investigate", response_model=Incident)
async def investigate_incident(incident_id: str) -> Incident:
    try:
        return await run_investigation(incident_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Incident not found")


@app.post("/api/incidents/{incident_id}/chat", response_model=Incident)
async def chat_incident(incident_id: str, payload: ChatQuestionRequest) -> Incident:
    try:
        return await answer_chat_question(incident_id, payload.message, payload.input_mode)
    except KeyError:
        raise HTTPException(status_code=404, detail="Incident not found")


@app.post("/api/incidents/{incident_id}/evidence", response_model=Incident)
async def upload_evidence(
    incident_id: str,
    file: UploadFile = File(...),
    note: str = Form(""),
    source_type: str = Form("log"),
) -> Incident:
    inc = db.get_incident(incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")

    raw_bytes = await file.read()
    if len(raw_bytes) > 6 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 6 MB)")

    filename = file.filename or "evidence"
    lower_name = filename.lower()
    is_image = (file.content_type or "").startswith("image/") or lower_name.endswith((".png", ".jpg", ".jpeg"))

    if is_image:
        mime = file.content_type if (file.content_type or "").startswith("image/") else "image/png"
        b64 = base64.b64encode(raw_bytes).decode("ascii")
        data_url = f"data:{mime};base64,{b64}"
        resolved_type = "camera" if source_type == "camera" else "screenshot"
        return await run_investigation(
            incident_id=incident_id,
            extra_text=note or f"Visual evidence uploaded ({filename})",
            source_type=resolved_type,
            filename=filename,
            image_data_url=data_url,
        )

    if not lower_name.endswith((".txt", ".log", ".csv")):
        raise HTTPException(status_code=400, detail="Supported formats: PNG, JPG, JPEG, TXT, LOG, CSV")

    decoded = raw_bytes.decode("utf-8", errors="replace")
    return await run_investigation(
        incident_id=incident_id,
        extra_text=f"{note}\n{decoded}".strip(),
        source_type="log",
        filename=filename,
    )


@app.post("/api/incidents/{incident_id}/recovery/decision", response_model=Incident)
async def decide_incident_recovery(incident_id: str, payload: RecoveryDecisionRequest) -> Incident:
    try:
        return await decide_recovery(
            incident_id=incident_id,
            decision=payload.decision,
            step_id=payload.step_id,
            reason=payload.reason,
            reviewer=payload.reviewer,
        )
    except KeyError:
        raise HTTPException(status_code=404, detail="Incident not found")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/incidents/{incident_id}/recovery/test-restart", response_model=Incident)
async def test_incident_restart(incident_id: str) -> Incident:
    try:
        return await test_temporary_restart(incident_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Incident not found")


@app.post("/api/incidents/{incident_id}/postmortem", response_model=Incident)
async def generate_postmortem(incident_id: str) -> Incident:
    try:
        return await generate_incident_postmortem(incident_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Incident not found")


@app.get("/api/memories")
async def list_memories(q: str = ""):
    h_connected, h_detail = memory_store.status()
    if q.strip():
        matches, _ = await memory_store.recall_memories(query=q.strip(), top_k=10)
    else:
        matches = db.list_memory_records()
    return {
        "hindsight_connected": h_connected,
        "hindsight_detail": h_detail,
        "memories": matches,
    }


@app.post("/api/agents/{specialist}/chat", response_model=SpecialistChatResponse)
async def specialist_chat(specialist: SpecialistName, payload: SpecialistChatRequest) -> SpecialistChatResponse:
    return await chat_with_specialist(
        specialist=specialist,
        message=payload.message,
        incident_id=payload.incident_id,
        history=[t.model_dump() for t in payload.history],
        input_mode=payload.input_mode,
    )


@app.get("/api/learning/patterns")
async def learning_patterns():
    incidents = db.list_incidents()
    memories = db.list_memory_records()
    service_counts: dict[str, int] = {}
    failed_counts: dict[str, int] = {}
    verified_fixes: dict[str, int] = {}

    for inc in incidents:
        service_counts[inc.affected_service] = service_counts.get(inc.affected_service, 0) + 1
    for mem in memories:
        for fa in mem.failed_actions:
            failed_counts[fa] = failed_counts.get(fa, 0) + 1
        if mem.successful_action:
            verified_fixes[mem.successful_action] = verified_fixes.get(mem.successful_action, 0) + 1

    return {
        "total_incidents": len(incidents),
        "resolved_incidents": sum(1 for i in incidents if i.status == "resolved"),
        "postmortems_count": sum(1 for i in incidents if i.postmortem is not None),
        "total_memories": len(memories),
        "recurring_services": [
            {"service": k, "count": v}
            for k, v in sorted(service_counts.items(), key=lambda x: x[1], reverse=True)
        ],
        "failed_actions_to_avoid": [
            {"action": k, "count": v}
            for k, v in sorted(failed_counts.items(), key=lambda x: x[1], reverse=True)
        ],
        "verified_fixes": [
            {"action": k, "count": v}
            for k, v in sorted(verified_fixes.items(), key=lambda x: x[1], reverse=True)
        ],
    }


@app.get("/api/incidents/{incident_id}/stream")
async def stream_incident(incident_id: str):
    q = event_hub.subscribe(incident_id)

    async def gen():
        try:
            inc = db.get_incident(incident_id)
            if inc:
                import json

                yield f"data: {json.dumps({'event': 'snapshot', 'incident': inc.model_dump()})}\n\n"
            while True:
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=20.0)
                    yield f"data: {msg}\n\n"
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            event_hub.unsubscribe(incident_id, q)

    return StreamingResponse(gen(), media_type="text/event-stream")

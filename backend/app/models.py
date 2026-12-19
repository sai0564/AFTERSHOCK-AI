from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal
from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


Severity = Literal["low", "medium", "high", "critical"]
IncidentStatus = Literal["open", "investigating", "awaiting_approval", "recovering", "resolved"]
AgentStatus = Literal["pending", "running", "completed", "failed"]
HealthStatus = Literal["healthy", "degraded", "outage"]
ApprovalStatus = Literal["pending", "approved", "rejected", "executed", "failed"]


class ServiceNode(BaseModel):
    id: str
    name: str
    kind: Literal["frontend", "api", "database", "auth", "cache"]
    status: HealthStatus = "healthy"
    latency_ms: float = 24.0
    error_rate: float = 0.1
    cpu_pct: float = 22.0
    db_connections: int = 18
    db_max_connections: int = 100
    version: str = "v2.13.4"
    notes: str = ""


class ServiceEdge(BaseModel):
    id: str
    source: str
    target: str
    relation: str


class MetricPoint(BaseModel):
    timestamp: str
    api_latency_ms: float
    error_rate: float
    db_connections: int
    cpu_pct: float


class SimulationState(BaseModel):
    active_scenario: str | None = None
    overall_health: HealthStatus = "healthy"
    services: list[ServiceNode]
    edges: list[ServiceEdge]
    metrics: list[MetricPoint]
    recent_logs: list[str]


class EvidenceItem(BaseModel):
    id: str
    source_type: Literal["text", "voice", "log", "screenshot", "camera"]
    filename: str | None = None
    summary: str
    observed_facts: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    missing_evidence: list[str] = Field(default_factory=list)
    raw_excerpt: str = ""
    image_preview_data_url: str | None = None
    created_at: str = Field(default_factory=utc_now_iso)


class AgentStepResult(BaseModel):
    agent_id: str
    agent_name: str
    role: str
    status: AgentStatus = "pending"
    execution_mode: Literal["groq", "deterministic", "hindsight"] = "deterministic"
    started_at: str | None = None
    finished_at: str | None = None
    summary: str = ""
    output: dict[str, Any] = Field(default_factory=dict)


class MemoryMatch(BaseModel):
    memory_id: str
    incident_id: str | None = None
    incident_title: str
    summary: str
    root_cause: str = ""
    attempted_actions: list[str] = Field(default_factory=list)
    successful_action: str = ""
    failed_actions: list[str] = Field(default_factory=list)
    relevance_score: float = 0.0
    why_relevant: str = ""
    source: Literal["hindsight", "local_record"] = "hindsight"
    created_at: str = Field(default_factory=utc_now_iso)


class Hypothesis(BaseModel):
    id: str
    rank: int
    title: str
    description: str
    confidence: float
    status: Literal["suspected", "confirmed", "ruled_out"] = "suspected"
    supporting_evidence: list[str] = Field(default_factory=list)
    contradicting_evidence: list[str] = Field(default_factory=list)
    missing_evidence: list[str] = Field(default_factory=list)


class RecoveryStep(BaseModel):
    id: str
    action_key: str
    title: str
    target_service: str
    description: str
    risk_level: Literal["low", "medium", "high"]
    expected_impact: str
    verification_steps: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    avoids_failed_action: str | None = None
    requires_approval: bool = True
    approval_status: ApprovalStatus = "pending"
    execution_result: str = ""
    approved_by: str | None = None
    executed_at: str | None = None


class TimelineEvent(BaseModel):
    id: str
    timestamp: str = Field(default_factory=utc_now_iso)
    actor: str
    kind: Literal["intake", "agent", "memory", "evidence", "approval", "recovery", "learning", "chat"]
    title: str
    detail: str


class ChatMessage(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    input_mode: Literal["text", "voice", "image", "system"] = "text"
    content: str
    attachments: list[str] = Field(default_factory=list)
    evidence_notes: list[str] = Field(default_factory=list)
    created_at: str = Field(default_factory=utc_now_iso)


class PostmortemReport(BaseModel):
    incident_id: str
    title: str
    generated_at: str = Field(default_factory=utc_now_iso)
    summary: str
    root_cause: str
    timeline: list[str]
    evidence_summary: list[str]
    recovery_actions: list[str]
    resolution: str
    lessons_learned: list[str]
    stored_in_hindsight: bool = False


class Incident(BaseModel):
    id: str
    title: str
    description: str
    severity: Severity = "high"
    affected_service: str = "api-gateway"
    status: IncidentStatus = "open"
    scenario_key: str | None = None
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)
    evidence: list[EvidenceItem] = Field(default_factory=list)
    agent_steps: list[AgentStepResult] = Field(default_factory=list)
    dependency_findings: dict[str, Any] = Field(default_factory=dict)
    memory_matches: list[MemoryMatch] = Field(default_factory=list)
    hypotheses: list[Hypothesis] = Field(default_factory=list)
    recovery_plan: list[RecoveryStep] = Field(default_factory=list)
    timeline: list[TimelineEvent] = Field(default_factory=list)
    chat_messages: list[ChatMessage] = Field(default_factory=list)
    postmortem: PostmortemReport | None = None
    resolution_summary: str = ""


class CreateIncidentRequest(BaseModel):
    title: str
    description: str
    severity: Severity = "high"
    affected_service: str = "api-gateway"
    logs: str = ""
    scenario_key: str | None = None
    auto_investigate: bool = True


class SimulateScenarioRequest(BaseModel):
    scenario_key: Literal["db_pool_exhaustion", "api_timeout", "failed_deployment", "auth_dependency_failure"]
    title: str | None = None
    description: str | None = None
    auto_investigate: bool = True


class ChatQuestionRequest(BaseModel):
    message: str
    input_mode: Literal["text", "voice"] = "text"


SpecialistName = Literal["investigator", "memory", "recovery", "learning"]


class SpecialistChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class SpecialistChatRequest(BaseModel):
    message: str
    incident_id: str | None = None
    history: list[SpecialistChatTurn] = Field(default_factory=list)
    input_mode: Literal["text", "voice"] = "text"


class SpecialistChatResponse(BaseModel):
    reply: str
    specialist: SpecialistName
    used_groq: bool
    llm_error: str | None = None
    model: str | None = None
    grounded_in_incident_id: str | None = None
    evidence_notes: list[str] = Field(default_factory=list)


class RecoveryDecisionRequest(BaseModel):
    decision: Literal["approve", "reject"]
    step_id: str | None = None
    reason: str = ""
    reviewer: str = "oncall-engineer"


class RuntimeSettingsRequest(BaseModel):
    groq_api_key: str | None = None
    groq_text_model: str | None = None
    groq_vision_model: str | None = None
    hindsight_mode: Literal["embedded", "remote"] | None = None
    hindsight_base_url: str | None = None
    hindsight_api_key: str | None = None


class SystemStatus(BaseModel):
    groq_configured: bool
    groq_text_model: str
    groq_vision_model: str
    llm_status: Literal["unconfigured", "configured_idle", "active_verified", "fallback_deterministic"] = "unconfigured"
    llm_successful_calls: int = 0
    llm_failed_calls: int = 0
    llm_last_error: str | None = None
    llm_last_model: str | None = None
    hindsight_mode: str
    hindsight_connected: bool
    hindsight_detail: str
    hindsight_bank_id: str
    active_incidents: int
    resolved_incidents: int
    critical_incidents: int
    memory_count: int


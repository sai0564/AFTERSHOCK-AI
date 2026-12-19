export type Severity = "low" | "medium" | "high" | "critical";
export type IncidentStatus = "open" | "investigating" | "awaiting_approval" | "recovering" | "resolved";
export type HealthStatus = "healthy" | "degraded" | "outage";
export type AgentStatus = "pending" | "running" | "completed" | "failed";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "executed" | "failed";

export interface ServiceNode {
  id: string;
  name: string;
  kind: "frontend" | "api" | "database" | "auth" | "cache";
  status: HealthStatus;
  latency_ms: number;
  error_rate: number;
  cpu_pct: number;
  db_connections: number;
  db_max_connections: number;
  version: string;
  notes: string;
}

export interface ServiceEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
}

export interface MetricPoint {
  timestamp: string;
  api_latency_ms: number;
  error_rate: number;
  db_connections: number;
  cpu_pct: number;
}

export interface SimulationState {
  active_scenario: string | NoneOrString;
  overall_health: HealthStatus;
  services: ServiceNode[];
  edges: ServiceEdge[];
  metrics: MetricPoint[];
  recent_logs: string[];
}

type NoneOrString = string | null;

export interface EvidenceItem {
  id: string;
  source_type: "text" | "voice" | "log" | "screenshot" | "camera";
  filename?: string | null;
  summary: string;
  observed_facts: string[];
  assumptions: string[];
  missing_evidence: string[];
  raw_excerpt: string;
  image_preview_data_url?: string | null;
  created_at: string;
}

export interface AgentStepResult {
  agent_id: string;
  agent_name: string;
  role: string;
  status: AgentStatus;
  execution_mode: "groq" | "deterministic" | "hindsight";
  started_at?: string | null;
  finished_at?: string | null;
  summary: string;
  output: Record<string, unknown>;
}

export interface MemoryMatch {
  memory_id: string;
  incident_id?: string | null;
  incident_title: string;
  summary: string;
  root_cause: string;
  attempted_actions: string[];
  successful_action: string;
  failed_actions: string[];
  relevance_score: number;
  why_relevant: string;
  source: "hindsight" | "local_record";
  created_at: string;
}

export interface Hypothesis {
  id: string;
  rank: number;
  title: string;
  description: string;
  confidence: number;
  status: "suspected" | "confirmed" | "ruled_out";
  supporting_evidence: string[];
  contradicting_evidence: string[];
  missing_evidence: string[];
}

export interface RecoveryStep {
  id: string;
  action_key: string;
  title: string;
  target_service: string;
  description: string;
  risk_level: "low" | "medium" | "high";
  expected_impact: string;
  verification_steps: string[];
  warnings: string[];
  avoids_failed_action?: string | null;
  requires_approval: boolean;
  approval_status: ApprovalStatus;
  execution_result: string;
  approved_by?: string | null;
  executed_at?: string | null;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  actor: string;
  kind: "intake" | "agent" | "memory" | "evidence" | "approval" | "recovery" | "learning" | "chat";
  title: string;
  detail: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  input_mode: "text" | "voice" | "image" | "system";
  content: string;
  attachments: string[];
  evidence_notes: string[];
  created_at: string;
}

export interface PostmortemReport {
  incident_id: string;
  title: string;
  generated_at: string;
  summary: string;
  root_cause: string;
  timeline: string[];
  evidence_summary: string[];
  recovery_actions: string[];
  resolution: string;
  lessons_learned: string[];
  stored_in_hindsight: boolean;
}

export interface Incident {
  id: string;
  title: string;
  description: string;
  severity: Severity;
  affected_service: string;
  status: IncidentStatus;
  scenario_key?: string | null;
  created_at: string;
  updated_at: string;
  evidence: EvidenceItem[];
  agent_steps: AgentStepResult[];
  dependency_findings: Record<string, unknown>;
  memory_matches: MemoryMatch[];
  hypotheses: Hypothesis[];
  recovery_plan: RecoveryStep[];
  timeline: TimelineEvent[];
  chat_messages: ChatMessage[];
  postmortem?: PostmortemReport | null;
  resolution_summary: string;
}

export interface SystemStatus {
  groq_configured: boolean;
  groq_text_model: string;
  groq_vision_model: string;
  llm_status: "unconfigured" | "configured_idle" | "active_verified" | "fallback_deterministic";
  llm_successful_calls: number;
  llm_failed_calls: number;
  llm_last_error?: string | null;
  llm_last_model?: string | null;
  hindsight_mode: string;
  hindsight_connected: boolean;
  hindsight_detail: string;
  hindsight_bank_id: string;
  active_incidents: number;
  resolved_incidents: number;
  critical_incidents: number;
  memory_count: number;
}

export type SpecialistName = "investigator" | "memory" | "recovery" | "learning";

export interface SpecialistChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface SpecialistChatResponse {
  reply: string;
  specialist: SpecialistName;
  used_groq: boolean;
  llm_error?: string | null;
  model?: string | null;
  grounded_in_incident_id?: string | null;
  evidence_notes: string[];
}

export interface LearningPatterns {
  total_incidents: number;
  resolved_incidents: number;
  postmortems_count: number;
  total_memories: number;
  recurring_services: { service: string; count: number }[];
  failed_actions_to_avoid: { action: string; count: number }[];
  verified_fixes: { action: string; count: number }[];
}

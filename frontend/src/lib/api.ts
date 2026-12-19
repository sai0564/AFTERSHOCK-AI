import type {
  Incident,
  LearningPatterns,
  MemoryMatch,
  SimulationState,
  SpecialistChatResponse,
  SpecialistChatTurn,
  SpecialistName,
  SystemStatus,
} from "./types";

const DIRECT_BACKEND =
  typeof window !== "undefined"
    ? (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "")
    : (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${DIRECT_BACKEND}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getStatus: () => req<SystemStatus>("/api/status"),
  updateSettings: (payload: Record<string, string>) =>
    req<SystemStatus>("/api/settings", { method: "POST", body: JSON.stringify(payload) }),
  getSimulation: () => req<SimulationState>("/api/simulation"),
  resetSimulation: () => req<SimulationState>("/api/simulation/reset", { method: "POST" }),
  resetDemo: () => req<{ ok: boolean }>("/api/demo/reset", { method: "POST" }),

  listIncidents: () => req<Incident[]>("/api/incidents"),
  getIncident: (id: string) => req<Incident>(`/api/incidents/${id}`),
  createIncident: (payload: {
    title: string;
    description: string;
    severity: string;
    affected_service: string;
    logs?: string;
    auto_investigate?: boolean;
  }) => req<Incident>("/api/incidents", { method: "POST", body: JSON.stringify(payload) }),

  simulateScenario: (scenario_key: string, title?: string, description?: string) =>
    req<Incident>("/api/incidents/simulate", {
      method: "POST",
      body: JSON.stringify({ scenario_key, title, description, auto_investigate: true }),
    }),

  investigateIncident: (id: string) =>
    req<Incident>(`/api/incidents/${id}/investigate`, { method: "POST" }),

  sendChat: (id: string, message: string, input_mode: "text" | "voice" = "text") =>
    req<Incident>(`/api/incidents/${id}/chat`, {
      method: "POST",
      body: JSON.stringify({ message, input_mode }),
    }),

  uploadEvidence: (
    id: string,
    formData: FormData,
  ) =>
    req<Incident>(`/api/incidents/${id}/evidence`, {
      method: "POST",
      body: formData,
    }),

  decideRecovery: (
    id: string,
    payload: { decision: "approve" | "reject"; step_id?: string; reason?: string; reviewer?: string },
  ) =>
    req<Incident>(`/api/incidents/${id}/recovery/decision`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  tryTemporaryRestart: (id: string) =>
    req<Incident>(`/api/incidents/${id}/recovery/test-restart`, { method: "POST" }),

  generatePostmortem: (id: string) =>
    req<Incident>(`/api/incidents/${id}/postmortem`, { method: "POST" }),

  listMemories: (query = "") =>
    req<{ hindsight_connected: boolean; hindsight_detail: string; memories: MemoryMatch[] }>(
      `/api/memories${query ? `?q=${encodeURIComponent(query)}` : ""}`,
    ),

  specialistChat: (
    specialist: SpecialistName,
    payload: {
      message: string;
      incident_id?: string | null;
      history?: SpecialistChatTurn[];
      input_mode?: "text" | "voice";
    },
  ) =>
    req<SpecialistChatResponse>(`/api/agents/${specialist}/chat`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getLearningPatterns: () => req<LearningPatterns>("/api/learning/patterns"),

  streamIncidentUrl: (id: string) => `${DIRECT_BACKEND}/api/incidents/${id}/stream`,
};

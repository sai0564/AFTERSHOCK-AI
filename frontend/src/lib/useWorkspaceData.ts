"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import type { Incident, MemoryMatch, SimulationState, SystemStatus } from "./types";

const ACTIVE_INCIDENT_STORAGE_KEY = "aftershock-active-incident-id";

export function useWorkspaceData() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [simulation, setSimulation] = useState<SimulationState | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [activeIncidentId, setActiveIncidentIdState] = useState<string | null>(null);
  const [memories, setMemories] = useState<MemoryMatch[]>([]);
  const [hindsightConnected, setHindsightConnected] = useState(false);
  const [hindsightDetail, setHindsightDetail] = useState("Connecting...");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const setActiveIncidentId = useCallback((id: string | null) => {
    setActiveIncidentIdState(id);
    if (typeof window !== "undefined") {
      if (id) sessionStorage.setItem(ACTIVE_INCIDENT_STORAGE_KEY, id);
      else sessionStorage.removeItem(ACTIVE_INCIDENT_STORAGE_KEY);
    }
  }, []);

  const refreshAll = useCallback(
    async (preferredIncidentId?: string) => {
      try {
        const [st, sim, incList, memResp] = await Promise.all([
          api.getStatus(),
          api.getSimulation(),
          api.listIncidents(),
          api.listMemories(),
        ]);
        setStatus(st);
        setSimulation(sim);
        setIncidents(incList);
        setMemories(memResp.memories);
        setHindsightConnected(memResp.hindsight_connected);
        setHindsightDetail(memResp.hindsight_detail);
        setErrorBanner(null);

        const stored =
          typeof window !== "undefined" ? sessionStorage.getItem(ACTIVE_INCIDENT_STORAGE_KEY) : null;

        if (preferredIncidentId) {
          setActiveIncidentId(preferredIncidentId);
        } else {
          setActiveIncidentIdState((prev) => {
            const candidate = prev || stored;
            if (candidate && incList.some((i) => i.id === candidate)) return candidate;
            return incList[0]?.id || null;
          });
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : "Backend API unreachable on port 8000");
      }
    },
    [setActiveIncidentId],
  );

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!activeIncidentId) return;
    const es = new EventSource(api.streamIncidentUrl(activeIncidentId));
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as { incident?: Incident };
        if (parsed.incident) {
          const updated = parsed.incident;
          setIncidents((prev) => {
            const exists = prev.some((p) => p.id === updated.id);
            return exists ? prev.map((p) => (p.id === updated.id ? updated : p)) : [updated, ...prev];
          });
        }
      } catch {
        // ignore keepalives
      }
    };
    return () => es.close();
  }, [activeIncidentId]);

  const activeIncident = incidents.find((i) => i.id === activeIncidentId) || null;

  return {
    status,
    simulation,
    incidents,
    activeIncident,
    activeIncidentId,
    setActiveIncidentId,
    memories,
    setMemories,
    hindsightConnected,
    hindsightDetail,
    setHindsightConnected,
    setHindsightDetail,
    errorBanner,
    refreshAll,
  };
}

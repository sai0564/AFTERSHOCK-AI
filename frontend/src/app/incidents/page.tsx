"use client";

import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { HistoryTab } from "@/components/HistoryTab";
import { OverviewTab } from "@/components/OverviewTab";
import { api } from "@/lib/api";
import { useWorkspaceData } from "@/lib/useWorkspaceData";

export default function IncidentsPage() {
  const router = useRouter();
  const {
    status,
    simulation,
    incidents,
    errorBanner,
    setActiveIncidentId,
    refreshAll,
  } = useWorkspaceData();

  return (
    <div className="console-canvas min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <AppHeader
        status={status}
        errorBanner={errorBanner}
        onRefresh={() => refreshAll()}
        onSaveSettings={async (p) => {
          await api.updateSettings(p);
        }}
        onResetDemo={async () => {
          await api.resetDemo();
        }}
      />

      <main className="mx-auto max-w-[1480px] space-y-6 px-4 py-5 sm:px-5">
        <div className="border-b border-[var(--border-subtle)] pb-3">
          <h1 className="text-lg font-semibold text-[#e8ecf1]">
            Incidents &amp; Fault Simulation
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Trigger controlled infrastructure scenarios, inspect live telemetry, and review incident history.
          </p>
        </div>

        <OverviewTab
          status={status}
          simulation={simulation}
          incidents={incidents}
          onSimulateScenario={async (key) => {
            const created = await api.simulateScenario(key);
            await refreshAll(created.id);
            router.push("/agents/investigator");
          }}
          onCreateIncident={async (payload) => {
            const created = await api.createIncident({ ...payload, auto_investigate: true });
            await refreshAll(created.id);
            router.push("/agents/investigator");
          }}
          onResetSimulation={async () => {
            await api.resetSimulation();
            await refreshAll();
          }}
          onSelectIncident={(id) => {
            setActiveIncidentId(id);
            router.push("/agents/investigator");
          }}
        />

        <HistoryTab
          incidents={incidents}
          onSelectIncident={(id) => {
            setActiveIncidentId(id);
            router.push("/agents/investigator");
          }}
        />
      </main>
    </div>
  );
}

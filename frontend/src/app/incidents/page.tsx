"use client";

import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { HistoryTab } from "@/components/HistoryTab";
import { OverviewTab } from "@/components/OverviewTab";
import { api } from "@/lib/api";
import { useWorkspaceData } from "@/lib/useWorkspaceData";

export default function IncidentsPage() {
  const router = useRouter();
  const { status, simulation, incidents, setActiveIncidentId, refreshAll } = useWorkspaceData();

  return (
    <div className="cyber-grid-bg min-h-screen bg-[#040711] text-slate-100">
      <AppHeader
        status={status}
        onRefresh={() => refreshAll()}
        onSaveSettings={async (p) => {
          await api.updateSettings(p);
        }}
        onResetDemo={async () => {
          await api.resetDemo();
        }}
      />

      <main className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 sm:px-6">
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

"use client";

import Link from "next/link";
import { Cpu } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { TopologyTab } from "@/components/TopologyTab";
import { api } from "@/lib/api";
import { useWorkspaceData } from "@/lib/useWorkspaceData";

export default function ActivityPage() {
  const {
    status,
    simulation,
    incidents,
    activeIncident,
    activeIncidentId,
    setActiveIncidentId,
    refreshAll,
  } = useWorkspaceData();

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

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-100">
              Orchestrator Activity &amp; Live Dependency Topology
            </h1>
            <p className="text-xs text-slate-400">
              Real-time execution state across all 7 internal agents coordinated by the Incident Commander Orchestrator.
            </p>
          </div>
          {incidents.length > 0 && (
            <select
              aria-label="Select incident for activity view"
              value={activeIncidentId || ""}
              onChange={(e) => setActiveIncidentId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#090f1e] px-3 py-1.5 font-mono text-xs text-slate-200"
            >
              {incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.id} · {inc.title.slice(0, 44)}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* All 7 Internal Agents */}
        <section className="rounded-2xl border border-slate-800 bg-[#090f1e]/90 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Cpu className="h-4 w-4" />
              7 Internal Agents (Orchestrator State)
            </div>
            <Link href="/agents/investigator" className="text-xs text-cyan-300 hover:underline">
              Open Investigator →
            </Link>
          </div>

          {!activeIncident ? (
            <p className="text-xs text-slate-400">No incident active yet. Trigger a scenario on Agent Hub or Incidents.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              {activeIncident.agent_steps.map((step) => (
                <div key={step.agent_id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5">
                  <div className="font-semibold text-slate-100 line-clamp-1">{step.agent_name}</div>
                  <div className="flex flex-wrap gap-1">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                      {step.status === "pending" ? "pending" : step.execution_mode}
                    </span>
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                      {step.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 line-clamp-3">{step.summary || step.role}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <TopologyTab simulation={simulation} />
      </main>
    </div>
  );
}

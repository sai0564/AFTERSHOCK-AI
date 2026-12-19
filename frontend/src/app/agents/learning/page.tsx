"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Layers, TrendingUp } from "lucide-react";
import { AgentWorkspaceShell } from "@/components/AgentWorkspaceShell";
import { PostmortemTab } from "@/components/PostmortemTab";
import { SPECIALISTS } from "@/lib/agents";
import { api } from "@/lib/api";
import type { LearningPatterns } from "@/lib/types";
import { useWorkspaceData } from "@/lib/useWorkspaceData";

export default function LearningWorkspacePage() {
  const {
    status,
    simulation,
    incidents,
    activeIncident,
    activeIncidentId,
    setActiveIncidentId,
    refreshAll,
  } = useWorkspaceData();

  const [patterns, setPatterns] = useState<LearningPatterns | null>(null);

  const loadPatterns = useCallback(async () => {
    try {
      const p = await api.getLearningPatterns();
      setPatterns(p);
    } catch {
      // ignore if backend down
    }
  }, []);

  useEffect(() => {
    loadPatterns();
  }, [loadPatterns, incidents.length]);

  const learningStep = activeIncident?.agent_steps.find((s) => s.agent_id === "learning");
  const statusText = `${patterns?.postmortems_count ?? 0} Postmortems · ${patterns?.total_memories ?? 0} Stored Memories`;

  return (
    <AgentWorkspaceShell
      specialist={SPECIALISTS.learning}
      status={status}
      simulation={simulation}
      incidents={incidents}
      activeIncidentId={activeIncidentId}
      operationalStatusText={statusText}
      onSelectIncident={(id) => setActiveIncidentId(id)}
      onRefresh={async () => {
        await refreshAll();
        await loadPatterns();
      }}
      onSaveSettings={async (p) => {
        await api.updateSettings(p);
      }}
      onResetDemo={async () => {
        await api.resetDemo();
      }}
      onTriggerDemo={async () => {
        const inc = await api.simulateScenario("db_pool_exhaustion");
        await refreshAll(inc.id);
      }}
    >
      {/* Historical Incident Patterns */}
      <section className="rounded-2xl border border-emerald-500/30 bg-[#090f1e]/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <TrendingUp className="h-4 w-4" />
            Recurring Operational Patterns
          </div>
          {learningStep && (
            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
              Agent mode: {learningStep.status === "pending" ? "awaiting verification" : learningStep.execution_mode}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1.5 text-slate-400">
              <Layers className="h-3.5 w-3.5 text-cyan-300" />
              Recurring Services
            </div>
            <ul className="mt-2 space-y-1">
              {(patterns?.recurring_services || []).length === 0 ? (
                <li className="text-slate-500">No incidents recorded yet</li>
              ) : (
                patterns?.recurring_services.slice(0, 3).map((s) => (
                  <li key={s.service} className="flex justify-between font-mono text-[11px] text-slate-200">
                    <span>{s.service}</span>
                    <span className="text-cyan-300">{s.count}x</span>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1.5 text-slate-400">
              <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
              Failed Actions to Avoid
            </div>
            <ul className="mt-2 space-y-1">
              {(patterns?.failed_actions_to_avoid || []).length === 0 ? (
                <li className="text-slate-500">None recorded</li>
              ) : (
                patterns?.failed_actions_to_avoid.slice(0, 3).map((a) => (
                  <li key={a.action} className="flex justify-between font-mono text-[11px] text-rose-300">
                    <span>{a.action}</span>
                    <span>{a.count}x</span>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-center gap-1.5 text-slate-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Verified Effective Fixes
            </div>
            <ul className="mt-2 space-y-1">
              {(patterns?.verified_fixes || []).length === 0 ? (
                <li className="text-slate-500">Awaiting verified resolution</li>
              ) : (
                patterns?.verified_fixes.slice(0, 3).map((f) => (
                  <li key={f.action} className="flex justify-between font-mono text-[11px] text-emerald-300">
                    <span>{f.action}</span>
                    <span>{f.count}x</span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </section>

      {/* Postmortem Report & Verified Knowledge Storage */}
      <PostmortemTab
        incident={activeIncident}
        onGeneratePostmortem={async (id) => {
          await api.generatePostmortem(id);
          await refreshAll(id);
          await loadPatterns();
        }}
      />
    </AgentWorkspaceShell>
  );
}

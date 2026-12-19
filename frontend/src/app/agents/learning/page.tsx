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
    errorBanner,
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
  const statusText = `${patterns?.postmortems_count ?? 0} postmortems · ${patterns?.total_memories ?? 0} memories`;

  return (
    <AgentWorkspaceShell
      specialist={SPECIALISTS.learning}
      status={status}
      simulation={simulation}
      incidents={incidents}
      activeIncidentId={activeIncidentId}
      operationalStatusText={statusText}
      errorBanner={errorBanner}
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
      {/* Historical Pattern Matrix — Flat Hairline Columns */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#e8ecf1]">
            <TrendingUp className="h-4 w-4 text-[#2eb67d]" />
            <span>Recurring Operational Patterns</span>
          </div>
          {learningStep && (
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              mode:{" "}
              {learningStep.status === "pending"
                ? "awaiting verification"
                : learningStep.execution_mode}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="p-3.5">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
              <Layers className="h-3 w-3 text-[#8ec2ff]" />
              Recurring Services
            </div>
            <ul className="mt-2.5 space-y-1.5">
              {(patterns?.recurring_services || []).length === 0 ? (
                <li className="text-[var(--text-muted)]">None recorded</li>
              ) : (
                patterns?.recurring_services.slice(0, 4).map((s) => (
                  <li
                    key={s.service}
                    className="flex justify-between gap-2 font-mono text-[11px] tabular-nums text-[#e8ecf1]"
                  >
                    <span className="truncate">{s.service}</span>
                    <span className="text-[#8ec2ff]">{s.count}x</span>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="p-3.5">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
              <AlertTriangle className="h-3 w-3 text-[#e5484d]" />
              Actions to Avoid
            </div>
            <ul className="mt-2.5 space-y-1.5">
              {(patterns?.failed_actions_to_avoid || []).length === 0 ? (
                <li className="text-[var(--text-muted)]">None recorded</li>
              ) : (
                patterns?.failed_actions_to_avoid.slice(0, 4).map((a) => (
                  <li
                    key={a.action}
                    className="flex justify-between gap-2 font-mono text-[11px] tabular-nums text-[#f59c9f]"
                  >
                    <span className="truncate">{a.action}</span>
                    <span>{a.count}x</span>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="p-3.5">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
              <CheckCircle2 className="h-3 w-3 text-[#2eb67d]" />
              Verified Fixes
            </div>
            <ul className="mt-2.5 space-y-1.5">
              {(patterns?.verified_fixes || []).length === 0 ? (
                <li className="text-[var(--text-muted)]">Awaiting resolution</li>
              ) : (
                patterns?.verified_fixes.slice(0, 4).map((f) => (
                  <li
                    key={f.action}
                    className="flex justify-between gap-2 font-mono text-[11px] tabular-nums text-[#6fd9aa]"
                  >
                    <span className="truncate">{f.action}</span>
                    <span>{f.count}x</span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </section>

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

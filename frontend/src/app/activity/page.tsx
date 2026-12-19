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
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h1 className="text-lg font-semibold text-[#e8ecf1]">
              Orchestrator Activity &amp; Topology
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Live execution status across the 7-agent pipeline and simulated service dependency map.
            </p>
          </div>
          {incidents.length > 0 && (
            <select
              aria-label="Select incident for activity view"
              value={activeIncidentId || ""}
              onChange={(e) => setActiveIncidentId(e.target.value)}
              className="h-7 max-w-[300px] rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2 font-mono text-[11px] text-[#e8ecf1]"
            >
              {incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.id} · {inc.title.slice(0, 40)}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* 7-Agent Horizontal Pipeline Strip */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#e8ecf1]">
              <Cpu className="h-3.5 w-3.5 text-[#d97724]" />
              <span>7-Agent Execution Pipeline</span>
            </div>
            <Link
              href="/agents/investigator"
              className="font-mono text-[11px] text-[var(--text-secondary)] hover:text-[#e8ecf1]"
            >
              Open Investigator →
            </Link>
          </div>

          {!activeIncident ? (
            <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-6 text-xs text-[var(--text-muted)]">
              No active incident yet. Trigger a scenario from Command or Incidents.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              {activeIncident.agent_steps.map((step, idx) => {
                const statusColor =
                  step.status === "completed"
                    ? "bg-[#2eb67d]"
                    : step.status === "running"
                      ? "bg-[#4a9eff]"
                      : step.status === "failed"
                        ? "bg-[#e5484d]"
                        : "bg-[#697282]";
                return (
                  <div
                    key={step.agent_id}
                    className="flex flex-col justify-between bg-[var(--bg-surface)] p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                        <span>0{idx + 1}</span>
                        <span className="inline-flex items-center gap-1 uppercase">
                          <span className={`h-1.5 w-1.5 rounded-full ${statusColor}`} />
                          {step.status}
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs font-semibold text-[#e8ecf1] line-clamp-1">
                        {step.agent_name}
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)] line-clamp-3">
                        {step.summary || step.role}
                      </p>
                    </div>
                    <div className="mt-2.5 border-t border-[var(--border-subtle)] pt-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                      {step.status === "pending" ? "awaiting" : step.execution_mode}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <TopologyTab simulation={simulation} />
      </main>
    </div>
  );
}

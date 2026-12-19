"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Database, Play, Server } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { SpecialistIcon } from "@/components/SpecialistIcon";
import { SPECIALIST_LIST } from "@/lib/agents";
import { api } from "@/lib/api";
import { useWorkspaceData } from "@/lib/useWorkspaceData";

export default function CommandConsolePage() {
  const router = useRouter();
  const {
    status,
    simulation,
    incidents,
    activeIncident,
    setActiveIncidentId,
    errorBanner,
    refreshAll,
  } = useWorkspaceData();
  const [startingDemo, setStartingDemo] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  const getSpecialistStatus = (id: string) => {
    if (id === "investigator") {
      if (activeIncident && activeIncident.status !== "resolved") {
        return `Investigating ${activeIncident.id}`;
      }
      return status?.active_incidents ? `${status.active_incidents} open` : "Standby";
    }
    if (id === "memory") {
      const engine = status?.hindsight_connected ? "Hindsight" : "SQLite";
      return `${status?.memory_count ?? 0} records · ${engine}`;
    }
    if (id === "recovery") {
      if (activeIncident?.status === "awaiting_approval") {
        return "Approval required";
      }
      return `Sim: ${simulation?.overall_health || "healthy"}`;
    }
    return `${status?.resolved_incidents ?? 0} resolved`;
  };

  const handleQuickDemo = async () => {
    setStartingDemo(true);
    setDemoError(null);
    try {
      const created = await api.simulateScenario("db_pool_exhaustion");
      await refreshAll(created.id);
      router.push("/agents/investigator");
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : "Failed to launch scenario");
    } finally {
      setStartingDemo(false);
    }
  };

  const overallHealth = simulation?.overall_health || "healthy";
  const healthColor =
    overallHealth === "outage"
      ? "text-[#f59c9f]"
      : overallHealth === "degraded"
        ? "text-[#f3c75d]"
        : "text-[#6fd9aa]";

  return (
    <div className="console-canvas min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <AppHeader
        status={status}
        errorBanner={errorBanner || demoError}
        onRefresh={() => refreshAll()}
        onSaveSettings={async (payload) => {
          await api.updateSettings(payload);
        }}
        onResetDemo={async () => {
          await api.resetDemo();
        }}
      />

      <main className="mx-auto max-w-[1480px] space-y-6 px-4 py-5 sm:px-5">
        {/* Top Command Header & Action Bar */}
        <section className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4 reveal-stagger">
          <div>
            <h1 className="text-lg font-semibold text-[#e8ecf1]">
              Operational Command
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Incident triage, multi-agent execution, and human-gated recovery console.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeIncident && (
              <button
                type="button"
                onClick={() => {
                  setActiveIncidentId(activeIncident.id);
                  router.push("/agents/investigator");
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[#e8ecf1] hover:bg-[var(--bg-hover)]"
              >
                <span className="font-mono text-[#d97724]">{activeIncident.id}</span>
                <span className="hidden sm:inline text-[var(--text-muted)]">
                  · {activeIncident.status.replace("_", " ")}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </button>
            )}

            <button
              type="button"
              disabled={startingDemo}
              onClick={handleQuickDemo}
              className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#d97724] px-3.5 text-xs font-semibold text-[#0d0f12] transition-colors hover:bg-[#e58530] disabled:opacity-50"
            >
              <Play className="h-3 w-3 fill-current" />
              {startingDemo ? "Launching..." : "Simulate DB Pool Outage"}
            </button>
          </div>
        </section>

        {/* Live Telemetry Summary Band */}
        <section
          aria-label="System operational summary"
          className="grid grid-cols-2 divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:grid-cols-5 sm:divide-x sm:divide-y-0 reveal-stagger"
          style={{ animationDelay: "40ms" }}
        >
          <div className="px-4 py-3">
            <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Active
            </div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#e8ecf1]">
              {status?.active_incidents ?? 0}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Critical
            </div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#f59c9f]">
              {status?.critical_incidents ?? 0}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Resolved
            </div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#6fd9aa]">
              {status?.resolved_incidents ?? 0}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Memory
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-xl font-semibold tabular-nums text-[#e8ecf1]">
                {status?.memory_count ?? 0}
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                {status?.hindsight_connected ? "hindsight" : "sqlite"}
              </span>
            </div>
          </div>

          <div className="col-span-2 px-4 py-3 sm:col-span-1">
            <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Simulator Health
            </div>
            <div className={`mt-1 font-mono text-base font-semibold uppercase ${healthColor}`}>
              {overallHealth}
            </div>
          </div>
        </section>

        {/* Specialist Workspaces — Compact 4-Column Operational Rail */}
        <section
          aria-label="Specialist agent workspaces"
          className="space-y-3 reveal-stagger"
          style={{ animationDelay: "80ms" }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#e8ecf1]">Specialist Workspaces</h2>
            <Link
              href="/activity"
              className="font-mono text-[11px] text-[var(--text-secondary)] hover:text-[#e8ecf1]"
            >
              7-Agent Pipeline →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {SPECIALIST_LIST.map((agent) => (
              <Link
                key={agent.id}
                href={agent.route}
                className="group flex flex-col justify-between rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <SpecialistIcon id={agent.id} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                          <span>{agent.number}</span>
                          <span className={`h-1.5 w-1.5 rounded-full ${agent.accentDot}`} />
                        </div>
                        <h3 className="truncate font-mono text-xs font-semibold text-[#e8ecf1]">
                          {agent.name}
                        </h3>
                      </div>
                    </div>
                    <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[#d97724]" />
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {agent.title}. {agent.tagline}.
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 font-mono text-[10px]">
                  <span className="shrink-0 text-[var(--text-muted)]">
                    {agent.internalAgents.length}{" "}
                    {agent.internalAgents.length === 1 ? "agent" : "agents"}
                  </span>
                  <span className={`truncate ${agent.accentText}`}>
                    {getSpecialistStatus(agent.id)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Lower Split: Active Incident Queue + Live Service Health */}
        <section
          className="grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-5 xl:grid-cols-12 reveal-stagger"
          style={{ animationDelay: "120ms" }}
        >
          {/* Incident Queue */}
          <div className="space-y-3 xl:col-span-8">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#e8ecf1]">Recent Incidents</h2>
              <Link
                href="/incidents"
                className="font-mono text-[11px] text-[var(--text-secondary)] hover:text-[#e8ecf1]"
              >
                Open Full Queue →
              </Link>
            </div>

            <div className="table-wrapper rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <table className="w-full border-separate border-spacing-0 text-left text-xs">
                <thead className="bg-[var(--bg-inset)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  <tr>
                    <th className="border-b border-[var(--border-subtle)] px-3.5 py-2">Incident</th>
                    <th className="border-b border-[var(--border-subtle)] px-3.5 py-2">Service</th>
                    <th className="border-b border-[var(--border-subtle)] px-3.5 py-2">Severity</th>
                    <th className="border-b border-[var(--border-subtle)] px-3.5 py-2">Status</th>
                    <th className="border-b border-[var(--border-subtle)] px-3.5 py-2 text-right">
                      Open
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {incidents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-xs text-[var(--text-muted)]"
                      >
                        No incidents recorded. Trigger{" "}
                        <span className="font-mono text-[#e8ecf1]">Simulate DB Pool Outage</span> above to start.
                      </td>
                    </tr>
                  ) : (
                    incidents.slice(0, 6).map((inc) => (
                      <tr key={inc.id} className="hover:bg-[var(--bg-hover)]">
                        <th className="px-3.5 py-2.5 font-normal text-[#e8ecf1]">
                          <div className="font-mono text-[10px] text-[#d97724]">{inc.id}</div>
                          <div className="font-medium line-clamp-1">{inc.title}</div>
                        </th>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                          {inc.affected_service}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[10px] font-semibold uppercase">
                          <span
                            className={
                              inc.severity === "critical"
                                ? "text-[#f59c9f]"
                                : inc.severity === "high"
                                  ? "text-[#f3c75d]"
                                  : "text-[var(--text-secondary)]"
                            }
                          >
                            {inc.severity}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[10px] uppercase">
                          <span
                            className={
                              inc.status === "resolved"
                                ? "text-[#6fd9aa]"
                                : inc.status === "awaiting_approval"
                                  ? "text-[#f3c75d]"
                                  : "text-[#8ec2ff]"
                            }
                          >
                            {inc.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveIncidentId(inc.id);
                              router.push(
                                inc.status === "awaiting_approval"
                                  ? "/agents/recovery"
                                  : "/agents/investigator",
                              );
                            }}
                            className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] text-[#e8ecf1] hover:border-[#d97724]"
                          >
                            {inc.status === "awaiting_approval" ? "Approve" : "Inspect"}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Live Simulator Services */}
          <div className="space-y-3 xl:col-span-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#e8ecf1]">Service Status</h2>
              <Link
                href="/activity"
                className="font-mono text-[11px] text-[var(--text-secondary)] hover:text-[#e8ecf1]"
              >
                Topology →
              </Link>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {(simulation?.services || []).length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                  Awaiting simulator telemetry...
                </div>
              ) : (
                simulation?.services.map((svc) => (
                  <div
                    key={svc.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {svc.kind === "database" ? (
                        <Database className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      ) : (
                        <Server className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      )}
                      <div className="min-w-0">
                        <div className="truncate font-mono text-[11px] text-[#e8ecf1]">
                          {svc.id}
                        </div>
                        <div className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                          {svc.latency_ms.toFixed(0)}ms · err {svc.error_rate.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-medium uppercase ${
                        svc.status === "outage"
                          ? "text-[#f59c9f]"
                          : svc.status === "degraded"
                            ? "text-[#f3c75d]"
                            : "text-[#6fd9aa]"
                      }`}
                    >
                      {svc.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

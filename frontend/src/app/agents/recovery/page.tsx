"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AgentWorkspaceShell } from "@/components/AgentWorkspaceShell";
import { SPECIALISTS } from "@/lib/agents";
import { api } from "@/lib/api";
import { useWorkspaceData } from "@/lib/useWorkspaceData";

export default function RecoveryWorkspacePage() {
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

  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const primaryRecovery = activeIncident?.recovery_plan[0] || null;
  const recoveryStep = activeIncident?.agent_steps.find((s) => s.agent_id === "recovery");
  const blastRadius = (activeIncident?.dependency_findings?.unhealthy_services as string[]) || [];

  const handleAction = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Recovery action failed");
    } finally {
      setBusy(null);
    }
  };

  const statusText =
    activeIncident?.status === "awaiting_approval"
      ? "Awaiting Approval"
      : `Sim: ${simulation?.overall_health || "healthy"}`;

  return (
    <AgentWorkspaceShell
      specialist={SPECIALISTS.recovery}
      status={status}
      simulation={simulation}
      incidents={incidents}
      activeIncidentId={activeIncidentId}
      operationalStatusText={statusText}
      errorBanner={errorBanner || actionError}
      onSelectIncident={(id) => setActiveIncidentId(id)}
      onRefresh={() => refreshAll()}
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
      {/* Safety Guarantee Strip */}
      <section className="border-l-2 border-[#e5a00d] bg-[var(--bg-surface)] p-4 text-xs space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-[#f3c75d]">
            <ShieldCheck className="h-4 w-4" />
            Human-Gated Simulator Execution
          </div>
          {recoveryStep && (
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              mode: {recoveryStep.execution_mode}
            </span>
          )}
        </div>
        <p className="text-[var(--text-secondary)]">
          Actions run exclusively in the controlled simulator and are marked verified only after telemetry confirms healthy state.
        </p>
      </section>

      {/* Recommended Recovery Plan & Approval Gate */}
      <section className="space-y-4 border-b border-[var(--border-subtle)] pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#e8ecf1]">Recovery Plan &amp; Approval Gate</h2>
          {primaryRecovery && (
            <span
              className={`rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                primaryRecovery.approval_status === "executed"
                  ? "border-[var(--status-ok-border)] bg-[var(--status-ok-soft)] text-[#6fd9aa]"
                  : primaryRecovery.approval_status === "rejected"
                    ? "border-[var(--status-crit-border)] bg-[var(--status-crit-soft)] text-[#f59c9f]"
                    : "border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] text-[#f3c75d]"
              }`}
            >
              Risk: {primaryRecovery.risk_level} · {primaryRecovery.approval_status}
            </span>
          )}
        </div>

        {!activeIncident || !primaryRecovery ? (
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-muted)]">
            No recovery plan generated yet. Simulate an outage or run Investigator first.
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="space-y-1.5 p-4">
                <div className="text-sm font-semibold text-[#e8ecf1]">
                  {primaryRecovery.title}
                </div>
                <div className="font-mono text-[11px] text-[#d97724]">
                  {primaryRecovery.target_service} · {primaryRecovery.action_key}
                </div>
                <p className="leading-relaxed text-[var(--text-secondary)]">
                  {primaryRecovery.description}
                </p>
              </div>

              <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                <div className="p-4">
                  <div className="font-mono text-[10px] uppercase text-[#6fd9aa]">
                    Expected Benefit
                  </div>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    {primaryRecovery.expected_impact}
                  </p>
                </div>
                <div className="p-4">
                  <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Blast Radius
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-[#e8ecf1]">
                    {blastRadius.length > 0
                      ? blastRadius.join(", ")
                      : primaryRecovery.target_service}
                  </p>
                </div>
              </div>

              {primaryRecovery.warnings.length > 0 && (
                <div className="border-l-2 border-[#e5a00d] bg-[var(--status-warn-soft)] p-4 text-[#f3c75d]">
                  <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Tradeoffs &amp; Historical Warnings
                  </div>
                  {primaryRecovery.warnings.map((w, i) => (
                    <div key={i} className="text-xs">
                      {w}
                    </div>
                  ))}
                </div>
              )}

              {primaryRecovery.verification_steps.length > 0 && (
                <div className="p-4">
                  <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Verification Checklist
                  </div>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[var(--text-secondary)]">
                    {primaryRecovery.verification_steps.map((v, i) => (
                      <li key={i}>{v}</li>
                    ))}
                  </ul>
                </div>
              )}

              {primaryRecovery.execution_result && (
                <div
                  className={`p-4 font-mono text-[11px] ${
                    primaryRecovery.approval_status === "executed"
                      ? "bg-[var(--status-ok-soft)] text-[#6fd9aa]"
                      : "bg-[var(--status-crit-soft)] text-[#f59c9f]"
                  }`}
                >
                  {primaryRecovery.execution_result}
                </div>
              )}
            </div>

            {primaryRecovery.approval_status === "pending" && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() =>
                      handleAction("approve", async () => {
                        await api.decideRecovery(activeIncident.id, {
                          decision: "approve",
                          step_id: primaryRecovery.id,
                        });
                        await refreshAll(activeIncident.id);
                      })
                    }
                    className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-[5px] bg-[#2eb67d] px-4 text-xs font-semibold text-[#0d0f12] hover:bg-[#38c78c] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {busy === "approve"
                      ? "Executing & Verifying..."
                      : "Approve & Execute Simulated Recovery"}
                  </button>

                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() =>
                      handleAction("reject", async () => {
                        await api.decideRecovery(activeIncident.id, {
                          decision: "reject",
                          step_id: primaryRecovery.id,
                          reason: "Engineer rejected recommendation",
                        });
                        await refreshAll(activeIncident.id);
                      })
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-[5px] border border-[var(--status-crit-border)] bg-[var(--status-crit-soft)] px-4 text-xs font-medium text-[#f59c9f] hover:bg-[#e5484d]/20 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </button>
                </div>

                {activeIncident.scenario_key === "db_pool_exhaustion" && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() =>
                      handleAction("restart", async () => {
                        await api.tryTemporaryRestart(activeIncident.id);
                        await refreshAll(activeIncident.id);
                      })
                    }
                    className="h-8 w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[#e8ecf1] disabled:opacity-50"
                  >
                    Alternative Test: Simulate App Restart (Verify Why Temporary Relief Fails)
                  </button>
                )}
              </div>
            )}

            {activeIncident.status === "resolved" && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-[#2eb67d] bg-[var(--status-ok-soft)] px-4 py-3 text-[#b7ebd4]">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[#2eb67d]" />
                  <span>
                    Recovery verified in simulator (health: {simulation?.overall_health}). Postmortem &amp; memory updated.
                  </span>
                </div>
                <Link
                  href="/agents/learning"
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#6fd9aa] hover:underline"
                >
                  Postmortem <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Before / After Simulator Telemetry Verification */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-3.5 w-3.5 text-[#d97724]" />
            <h3 className="text-sm font-semibold text-[#e8ecf1]">
              Telemetry Verification
            </h3>
          </div>
          <span
            className={`font-mono text-[10px] font-semibold uppercase ${
              simulation?.overall_health === "healthy"
                ? "text-[#6fd9aa]"
                : simulation?.overall_health === "degraded"
                  ? "text-[#f3c75d]"
                  : "text-[#f59c9f]"
            }`}
          >
            {simulation?.overall_health || "healthy"}
          </span>
        </div>

        <div className="h-52 w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={simulation?.metrics || []}>
              <CartesianGrid strokeDasharray="2 4" stroke="#242933" />
              <XAxis
                dataKey="timestamp"
                stroke="#697282"
                fontSize={10}
                fontFamily="var(--font-jetbrains-mono), monospace"
              />
              <YAxis
                yAxisId="left"
                stroke="#d97724"
                fontSize={10}
                fontFamily="var(--font-jetbrains-mono), monospace"
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#2eb67d"
                domain={[0, 100]}
                fontSize={10}
                fontFamily="var(--font-jetbrains-mono), monospace"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1a1e25",
                  borderColor: "#343b48",
                  borderRadius: "6px",
                  fontSize: "11px",
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                  color: "#e8ecf1",
                }}
              />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="api_latency_ms"
                name="API Latency (ms)"
                stroke="#d97724"
                strokeWidth={1.75}
                fill="#d97724"
                fillOpacity={0.12}
              />
              <Area
                yAxisId="right"
                type="monotone"
                dataKey="db_connections"
                name="DB Connections (/100)"
                stroke="#2eb67d"
                strokeWidth={1.75}
                fill="#2eb67d"
                fillOpacity={0.12}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-2 lg:grid-cols-3">
          {simulation?.services.map((svc) => (
            <div key={svc.id} className="bg-[var(--bg-surface)] p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[11px] text-[#e8ecf1]">{svc.id}</span>
                <span
                  className={`font-mono text-[10px] font-medium uppercase ${
                    svc.status === "healthy"
                      ? "text-[#6fd9aa]"
                      : svc.status === "degraded"
                        ? "text-[#f3c75d]"
                        : "text-[#f59c9f]"
                  }`}
                >
                  {svc.status}
                </span>
              </div>
              <div className="mt-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                {svc.latency_ms.toFixed(0)}ms · err {svc.error_rate.toFixed(1)}%
                {svc.kind === "database"
                  ? ` · ${svc.db_connections}/${svc.db_max_connections}`
                  : ""}
              </div>
            </div>
          ))}
        </div>
      </section>
    </AgentWorkspaceShell>
  );
}

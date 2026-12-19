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
    setActiveIncidentId,
    refreshAll,
  } = useWorkspaceData();

  const [busy, setBusy] = useState<string | null>(null);

  const primaryRecovery = activeIncident?.recovery_plan[0] || null;
  const recoveryStep = activeIncident?.agent_steps.find((s) => s.agent_id === "recovery");
  const blastRadius = (activeIncident?.dependency_findings?.unhealthy_services as string[]) || [];

  const handleAction = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  const statusText =
    activeIncident?.status === "awaiting_approval"
      ? "Awaiting Human Approval"
      : `Simulator Health: ${simulation?.overall_health || "healthy"}`;

  return (
    <AgentWorkspaceShell
      specialist={SPECIALISTS.recovery}
      status={status}
      simulation={simulation}
      incidents={incidents}
      activeIncidentId={activeIncidentId}
      operationalStatusText={statusText}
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
      {/* Safety Guarantee Banner */}
      <section className="rounded-2xl border border-amber-500/30 bg-[#090f1e]/90 p-4 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-amber-300">
            <ShieldCheck className="h-4 w-4" />
            Human-Gated Controlled Simulator Execution
          </div>
          {recoveryStep && (
            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-amber-300">
              Agent mode: {recoveryStep.execution_mode}
            </span>
          )}
        </div>
        <p className="text-slate-300">
          No action touches real infrastructure. Execution runs solely in the controlled simulator and is marked
          verified only after simulator telemetry confirms healthy recovery.
        </p>
      </section>

      {/* Recommended Recovery Plan & Human Approval Gate */}
      <section className="rounded-2xl border border-slate-800 bg-[#090f1e]/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">Recommended Recovery Plan</h2>
          {primaryRecovery && (
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase ${
                primaryRecovery.risk_level === "high"
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                  : primaryRecovery.risk_level === "medium"
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                    : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
              }`}
            >
              Risk: {primaryRecovery.risk_level} · {primaryRecovery.approval_status}
            </span>
          )}
        </div>

        {!activeIncident || !primaryRecovery ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-6 text-center text-xs text-slate-400">
            No recovery plan generated yet. Simulate an outage or run Investigator first.
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-2.5">
              <div className="text-sm font-semibold text-slate-100">{primaryRecovery.title}</div>
              <div className="font-mono text-[11px] text-amber-300">
                Target: {primaryRecovery.target_service} · Action Key: {primaryRecovery.action_key}
              </div>
              <p className="leading-relaxed text-slate-300">{primaryRecovery.description}</p>

              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3">
                  <div className="font-semibold text-emerald-300">Expected Benefits</div>
                  <p className="mt-1 text-slate-200">{primaryRecovery.expected_impact}</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#090f1e] p-3">
                  <div className="font-semibold text-slate-300">Blast Radius &amp; Dependencies</div>
                  <p className="mt-1 font-mono text-[11px] text-slate-300">
                    {blastRadius.length > 0 ? blastRadius.join(", ") : primaryRecovery.target_service}
                  </p>
                </div>
              </div>

              {primaryRecovery.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-200">
                  <div className="mb-1 flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Tradeoffs &amp; Historical Warnings
                  </div>
                  {primaryRecovery.warnings.map((w, i) => (
                    <div key={i}>{w}</div>
                  ))}
                </div>
              )}

              {primaryRecovery.verification_steps.length > 0 && (
                <div className="pt-1">
                  <div className="font-semibold text-slate-200">Telemetry Verification Checklist:</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                    {primaryRecovery.verification_steps.map((v, i) => (
                      <li key={i}>{v}</li>
                    ))}
                  </ul>
                </div>
              )}

              {primaryRecovery.execution_result && (
                <div
                  className={`rounded-lg border p-3 ${
                    primaryRecovery.approval_status === "executed"
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                      : "border-rose-500/40 bg-rose-500/10 text-rose-200"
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
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {busy === "approve" ? "Executing & Verifying Telemetry..." : "Approve & Execute Simulated Recovery"}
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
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
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                  >
                    Alternative Test: Simulate App Restart (Verify Why Temporary Relief Fails)
                  </button>
                )}
              </div>
            )}

            {activeIncident.status === "resolved" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3">
                <div className="flex items-center gap-2 text-emerald-200">
                  <ShieldAlert className="h-4 w-4" />
                  <span>
                    Recovery verified in simulator (health: {simulation?.overall_health}). Postmortem &amp; memory
                    learning updated.
                  </span>
                </div>
                <Link
                  href="/agents/learning"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:underline"
                >
                  Inspect Learning &amp; Postmortem <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Before / After Simulator Telemetry Verification */}
      <section className="rounded-2xl border border-slate-800 bg-[#090f1e]/90 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-semibold text-slate-100">
              Before / After Simulator Telemetry Verification
            </h3>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
              simulation?.overall_health === "healthy"
                ? "bg-emerald-500/20 text-emerald-300"
                : simulation?.overall_health === "degraded"
                  ? "bg-amber-500/20 text-amber-200"
                  : "bg-rose-500/20 text-rose-300"
            }`}
          >
            {simulation?.overall_health || "healthy"}
          </span>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={simulation?.metrics || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="timestamp" stroke="#64748b" fontSize={11} />
              <YAxis yAxisId="left" stroke="#f59e0b" fontSize={11} />
              <YAxis yAxisId="right" orientation="right" stroke="#10b981" domain={[0, 100]} fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#090f1e",
                  borderColor: "#1e293b",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="api_latency_ms"
                name="API Latency (ms)"
                stroke="#f59e0b"
                fill="#f59e0b"
                fillOpacity={0.15}
              />
              <Area
                yAxisId="right"
                type="monotone"
                dataKey="db_connections"
                name="DB Connections (/100)"
                stroke="#10b981"
                fill="#10b981"
                fillOpacity={0.18}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {simulation?.services.map((svc) => (
            <div key={svc.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-slate-200">{svc.id}</span>
                <span
                  className={`text-[10px] font-semibold uppercase ${
                    svc.status === "healthy"
                      ? "text-emerald-300"
                      : svc.status === "degraded"
                        ? "text-amber-300"
                        : "text-rose-300"
                  }`}
                >
                  {svc.status}
                </span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-400">
                {svc.latency_ms.toFixed(0)}ms · err {svc.error_rate.toFixed(1)}%
                {svc.kind === "database" ? ` · ${svc.db_connections}/${svc.db_max_connections}` : ""}
              </div>
            </div>
          ))}
        </div>
      </section>
    </AgentWorkspaceShell>
  );
}

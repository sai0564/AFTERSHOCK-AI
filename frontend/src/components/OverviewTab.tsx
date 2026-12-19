"use client";

import { useState } from "react";
import { Activity, Database, Play, Plus, RefreshCw, Server } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Incident, SimulationState, SystemStatus } from "@/lib/types";

interface Props {
  status: SystemStatus | null;
  simulation: SimulationState | null;
  incidents: Incident[];
  onSimulateScenario: (scenarioKey: string) => Promise<void>;
  onCreateIncident: (payload: {
    title: string;
    description: string;
    severity: string;
    affected_service: string;
    logs: string;
  }) => Promise<void>;
  onResetSimulation: () => Promise<void>;
  onSelectIncident: (id: string) => void;
}

const SCENARIOS = [
  {
    key: "db_pool_exhaustion",
    title: "DB Pool Exhaustion",
    desc: "Saturates postgres-primary (99/100 slots), spikes api-gateway latency & 504s.",
    tag: "PRIMARY",
  },
  {
    key: "api_timeout",
    title: "API Worker Saturation",
    desc: "Heavy export endpoint exhausts api-gateway threads without circuit breaker.",
    tag: "LATENCY",
  },
  {
    key: "failed_deployment",
    title: "Bad Rollout v2.14.0-bad",
    desc: "Unhandled KeyError causing 62% HTTP 500 spike immediately after deploy.",
    tag: "ROLLBACK",
  },
  {
    key: "auth_dependency_failure",
    title: "Auth / Redis Cascade",
    desc: "Redis maxclients exhaustion breaks auth-service token validation (503).",
    tag: "CASCADE",
  },
];

export function OverviewTab({
  status,
  simulation,
  onSimulateScenario,
  onCreateIncident,
  onResetSimulation,
}: Props) {
  const [busyScenario, setBusyScenario] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState("high");
  const [service, setService] = useState("api-gateway");
  const [description, setDescription] = useState("");
  const [logs, setLogs] = useState("");
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleScenario = async (key: string) => {
    setBusyScenario(key);
    setErrorMsg(null);
    try {
      await onSimulateScenario(key);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to simulate scenario");
    } finally {
      setBusyScenario(null);
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      await onCreateIncident({
        title: title.trim(),
        description: description.trim(),
        severity,
        affected_service: service,
        logs: logs.trim(),
      });
      setTitle("");
      setDescription("");
      setLogs("");
      setShowCustomForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create incident");
    } finally {
      setCreating(false);
    }
  };

  const healthColor =
    simulation?.overall_health === "outage"
      ? "text-[#f59c9f]"
      : simulation?.overall_health === "degraded"
        ? "text-[#f3c75d]"
        : "text-[#6fd9aa]";

  return (
    <div className="space-y-6">
      {/* Flat Hairline KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3.5">
          <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
            Active Incidents
          </div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#e8ecf1]">
            {status?.active_incidents ?? 0}
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
            Critical Open
          </div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#f59c9f]">
            {status?.critical_incidents ?? 0}
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
            Resolved
          </div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#6fd9aa]">
            {status?.resolved_incidents ?? 0}
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
            Stored Memories
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold tabular-nums text-[#e8ecf1]">
              {status?.memory_count ?? 0}
            </span>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {status?.hindsight_connected ? "hindsight" : "sqlite"}
            </span>
          </div>
        </div>
      </div>

      {/* Controlled Fault Simulation & Intake */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#e8ecf1]">
              Fault Simulation &amp; Incident Intake
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Inject a controlled simulator failure or file a custom incident to start the 7-agent pipeline.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[#e8ecf1] hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5 text-[#d97724]" />
              New Incident
            </button>
            <button
              type="button"
              onClick={onResetSimulation}
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[#e8ecf1]"
            >
              <RefreshCw className="h-3 w-3" />
              Restore Healthy
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-[5px] border border-[var(--status-crit-border)] bg-[var(--status-crit-soft)] px-3 py-2 text-xs text-[#f59c9f]">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {SCENARIOS.map((sc) => (
            <article
              key={sc.key}
              className="flex flex-col justify-between rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#e8ecf1]">{sc.title}</span>
                  <span className="font-mono text-[9px] text-[#d97724]">{sc.tag}</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {sc.desc}
                </p>
              </div>
              <button
                type="button"
                disabled={busyScenario !== null}
                onClick={() => handleScenario(sc.key)}
                className="mt-3 inline-flex h-7 items-center justify-center gap-1.5 rounded-[5px] border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-3 text-xs font-medium text-[#f3b67a] transition-colors hover:bg-[#d97724] hover:text-[#0d0f12] disabled:opacity-50"
              >
                <Play className="h-3 w-3 fill-current" />
                {busyScenario === sc.key ? "Investigating..." : "Trigger"}
              </button>
            </article>
          ))}
        </div>

        {showCustomForm && (
          <form
            onSubmit={handleCustomSubmit}
            className="space-y-3 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Incident title"
                className="h-8 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 text-xs text-[#e8ecf1] placeholder-[var(--text-muted)]"
              />
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="h-8 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 text-xs text-[#e8ecf1]"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                value={service}
                onChange={(e) => setService(e.target.value)}
                className="h-8 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 font-mono text-xs text-[#e8ecf1]"
              >
                <option value="api-gateway">api-gateway</option>
                <option value="postgres-primary">postgres-primary</option>
                <option value="auth-service">auth-service</option>
                <option value="redis-cache">redis-cache</option>
                <option value="web-frontend">web-frontend</option>
              </select>
            </div>
            <textarea
              required
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Symptoms, error codes, or user impact..."
              className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[#e8ecf1] placeholder-[var(--text-muted)]"
            />
            <textarea
              rows={2}
              value={logs}
              onChange={(e) => setLogs(e.target.value)}
              placeholder="Optional log snippet..."
              className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono text-xs text-[#e8ecf1] placeholder-[var(--text-muted)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="rounded-[5px] border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-[5px] bg-[#d97724] px-3.5 py-1.5 text-xs font-semibold text-[#0d0f12] hover:bg-[#e58530] disabled:opacity-50"
              >
                {creating ? "Starting..." : "Create & Investigate"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Unframed Split: Service Health Matrix + Telemetry Chart */}
      <section className="grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-5 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#e8ecf1]">Simulator Service Health</h3>
            <span className={`font-mono text-[11px] font-medium uppercase ${healthColor}`}>
              {simulation?.overall_health || "healthy"}
            </span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {simulation?.services.map((svc) => (
              <div
                key={svc.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {svc.kind === "database" ? (
                    <Database className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  ) : (
                    <Server className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[11px] font-medium text-[#e8ecf1]">
                      {svc.id}
                    </div>
                    <div className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      {svc.latency_ms.toFixed(0)}ms · err {svc.error_rate.toFixed(1)}%
                      {svc.kind === "database"
                        ? ` · ${svc.db_connections}/${svc.db_max_connections}`
                        : ""}
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 font-mono text-[10px] font-medium uppercase ${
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
            ))}
          </div>
        </div>

        <div className="xl:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-3.5 w-3.5 text-[#d97724]" />
              <h3 className="text-sm font-semibold text-[#e8ecf1]">
                Telemetry — API Latency &amp; DB Connections
              </h3>
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-3 rounded-[1px] bg-[#d97724]" /> Latency (ms)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-3 rounded-[1px] bg-[#2eb67d]" /> DB Conn (/100)
              </span>
            </div>
          </div>

          <div className="h-60 w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2">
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
        </div>
      </section>
    </div>
  );
}

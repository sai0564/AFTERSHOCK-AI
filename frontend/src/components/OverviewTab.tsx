"use client";

import { useState } from "react";
import {
  Activity,
  AlertOctagon,
  Brain,
  CheckCircle2,
  Database,
  Play,
  Plus,
  RefreshCw,
  Server,
  ShieldAlert,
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
    title: "DB Connection Pool Exhaustion",
    desc: "Saturates postgres-primary (99/100 slots), spikes api-gateway latency to 4.8s & 504s.",
    badge: "Primary Demo",
  },
  {
    key: "api_timeout",
    title: "API Worker Pool Saturation",
    desc: "Heavy export endpoint exhausts api-gateway threads without a circuit breaker.",
    badge: "Latency",
  },
  {
    key: "failed_deployment",
    title: "Bad Release Rollout (v2.14.0-bad)",
    desc: "Introduces unhandled KeyError causing 62% HTTP 500 error spike.",
    badge: "Rollback",
  },
  {
    key: "auth_dependency_failure",
    title: "Auth / Redis Cache Cascade",
    desc: "Redis maxclients exhaustion breaks auth-service token validation (503).",
    badge: "Cascade",
  },
];

export function OverviewTab({
  status,
  simulation,
  incidents,
  onSimulateScenario,
  onCreateIncident,
  onResetSimulation,
  onSelectIncident,
}: Props) {
  const [busyScenario, setBusyScenario] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState("high");
  const [service, setService] = useState("api-gateway");
  const [description, setDescription] = useState("");
  const [logs, setLogs] = useState("");
  const [creating, setCreating] = useState(false);

  const handleScenario = async (key: string) => {
    setBusyScenario(key);
    try {
      await onSimulateScenario(key);
    } finally {
      setBusyScenario(null);
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setCreating(true);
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
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Incidents</span>
            <ShieldAlert className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">
            {status?.active_incidents ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Live multi-agent tracking</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Critical Incidents</span>
            <AlertOctagon className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">
            {status?.critical_incidents ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">High-priority outages</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Resolved Incidents</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">
            {status?.resolved_incidents ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Human-approved recoveries</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Hindsight Memories</span>
            <Brain className="h-4 w-4 text-teal-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">
            {status?.memory_count ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {status?.hindsight_connected ? "Hindsight active" : "Local record mirror"}
          </div>
        </div>
      </div>

      {/* Controlled Incident Simulation Triggers + Custom Incident */}
      <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Controlled Fault Simulation &amp; Incident Intake
            </h2>
            <p className="text-xs text-slate-400">
              Inject a realistic infrastructure failure into the simulation engine or log a custom incident to start the
              7-agent investigation.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5 text-emerald-400" />
              Custom Incident
            </button>
            <button
              type="button"
              onClick={onResetSimulation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Restore Healthy Sim
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {SCENARIOS.map((sc) => (
            <div
              key={sc.key}
              className="flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-950/70 p-3.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">{sc.title}</span>
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                    {sc.badge}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{sc.desc}</p>
              </div>
              <button
                type="button"
                disabled={busyScenario !== null}
                onClick={() => handleScenario(sc.key)}
                className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-600/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                <Play className="h-3 w-3 fill-current" />
                {busyScenario === sc.key ? "Investigating..." : "Trigger & Investigate"}
              </button>
            </div>
          ))}
        </div>

        {showCustomForm && (
          <form onSubmit={handleCustomSubmit} className="mt-4 space-y-3 rounded-lg border border-slate-700 bg-slate-950 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Incident title (e.g. Checkout API 504 errors)"
                className="rounded-lg border border-slate-700 bg-[#0b1322] px-3 py-2 text-xs text-slate-100"
              />
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#0b1322] px-3 py-2 text-xs text-slate-100"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                value={service}
                onChange={(e) => setService(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#0b1322] px-3 py-2 text-xs text-slate-100"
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
              placeholder="Describe symptoms, alerts, or user impact..."
              className="w-full rounded-lg border border-slate-700 bg-[#0b1322] px-3 py-2 text-xs text-slate-100"
            />
            <textarea
              rows={2}
              value={logs}
              onChange={(e) => setLogs(e.target.value)}
              placeholder="Optional log snippet..."
              className="w-full rounded-lg border border-slate-700 bg-[#0b1322] px-3 py-2 font-mono text-xs text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {creating ? "Starting..." : "Create & Run Agents"}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Service Health + Live Telemetry */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-5 xl:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Simulated Service Health</h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                simulation?.overall_health === "outage"
                  ? "bg-rose-500/20 text-rose-300"
                  : simulation?.overall_health === "degraded"
                    ? "bg-amber-500/20 text-amber-300"
                    : "bg-emerald-500/20 text-emerald-300"
              }`}
            >
              {simulation?.overall_health || "healthy"}
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {simulation?.services.map((svc) => (
              <div
                key={svc.id}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  {svc.kind === "database" ? (
                    <Database className="h-4 w-4 text-teal-400" />
                  ) : (
                    <Server className="h-4 w-4 text-slate-400" />
                  )}
                  <div>
                    <div className="text-xs font-medium text-slate-100">{svc.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {svc.id} · {svc.latency_ms.toFixed(0)}ms · err {svc.error_rate.toFixed(1)}%
                      {svc.kind === "database" ? ` · ${svc.db_connections}/${svc.db_max_connections} conn` : ""}
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    svc.status === "outage"
                      ? "bg-rose-500/20 text-rose-300"
                      : svc.status === "degraded"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-emerald-500/20 text-emerald-300"
                  }`}
                >
                  {svc.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-5 xl:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                Real-Time Simulation Telemetry (API Latency &amp; DB Connections)
              </h3>
            </div>
          </div>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={simulation?.metrics || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="timestamp" stroke="#64748b" fontSize={11} />
                <YAxis yAxisId="left" stroke="#10b981" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" stroke="#14b8a6" domain={[0, 100]} fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0b1322",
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
                  stroke="#f43f5e"
                  fill="#f43f5e"
                  fillOpacity={0.14}
                />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="db_connections"
                  name="DB Connections (/100)"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Incidents */}
      {incidents.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-5">
          <h3 className="text-sm font-semibold text-slate-100">Recent Incidents</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {incidents.slice(0, 6).map((inc) => (
              <button
                key={inc.id}
                type="button"
                onClick={() => onSelectIncident(inc.id)}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 text-left transition hover:border-emerald-500/50"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono text-teal-400">{inc.id}</span>
                  <span className="uppercase text-slate-400">{inc.status.replace("_", " ")}</span>
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-100 line-clamp-1">{inc.title}</div>
                <div className="mt-1 text-[11px] text-slate-400 line-clamp-1">
                  {inc.hypotheses[0]?.title || inc.description}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

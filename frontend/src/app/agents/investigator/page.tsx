"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileSearch,
  HelpCircle,
  Network,
  Play,
  Plus,
  RotateCw,
  Terminal,
  Upload,
} from "lucide-react";
import { AgentWorkspaceShell } from "@/components/AgentWorkspaceShell";
import { TopologyTab } from "@/components/TopologyTab";
import { SPECIALISTS } from "@/lib/agents";
import { api } from "@/lib/api";
import { useWorkspaceData } from "@/lib/useWorkspaceData";

const INVESTIGATOR_IDS = new Set(["intake", "evidence", "dependency", "root_cause"]);

export default function InvestigatorWorkspacePage() {
  const {
    status,
    simulation,
    incidents,
    activeIncident,
    activeIncidentId,
    setActiveIncidentId,
    refreshAll,
  } = useWorkspaceData();

  const [subTab, setSubTab] = useState<"evidence" | "topology" | "timeline">("evidence");
  const [busy, setBusy] = useState(false);
  const [showIntakeForm, setShowIntakeForm] = useState(false);
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState("high");
  const [service, setService] = useState("api-gateway");
  const [description, setDescription] = useState("");
  const [logs, setLogs] = useState("");

  const handleSimulate = async (key: string) => {
    setBusy(true);
    try {
      const inc = await api.simulateScenario(key);
      await refreshAll(inc.id);
    } finally {
      setBusy(false);
    }
  };

  const handleCustomIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setBusy(true);
    try {
      const inc = await api.createIncident({
        title: title.trim(),
        description: description.trim(),
        severity,
        affected_service: service,
        logs: logs.trim(),
        auto_investigate: true,
      });
      setTitle("");
      setDescription("");
      setLogs("");
      setShowIntakeForm(false);
      await refreshAll(inc.id);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadEvidence = async (
    file: File,
    note: string,
    sourceType: "log" | "screenshot" | "camera",
  ) => {
    if (!activeIncident) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("note", note);
    fd.append("source_type", sourceType);
    await api.uploadEvidence(activeIncident.id, fd);
    await refreshAll(activeIncident.id);
  };

  const handleDirectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeIncident) return;
    const isImg = file.type.startsWith("image/") || /\.(png|jpe?g)$/i.test(file.name);
    setBusy(true);
    try {
      await handleUploadEvidence(
        file,
        `Uploaded via Investigator Explorer: ${file.name}`,
        isImg ? "screenshot" : "log",
      );
    } finally {
      setBusy(false);
    }
  };

  const investigatorSteps = (activeIncident?.agent_steps || []).filter((s) =>
    INVESTIGATOR_IDS.has(s.agent_id),
  );

  const confirmedFacts = Array.from(
    new Set(activeIncident?.evidence.flatMap((e) => e.observed_facts) || []),
  );
  const unknowns = Array.from(
    new Set([
      ...(activeIncident?.evidence.flatMap((e) => e.missing_evidence) || []),
      ...(activeIncident?.hypotheses.flatMap((h) => h.missing_evidence) || []),
    ]),
  );

  const statusText = activeIncident
    ? `Analyzing ${activeIncident.id} (${activeIncident.status.replace("_", " ")})`
    : "Standby · Ready for Incident Intake";

  return (
    <AgentWorkspaceShell
      specialist={SPECIALISTS.investigator}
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
      onTriggerDemo={() => handleSimulate("db_pool_exhaustion")}
      onUploadEvidence={activeIncident ? handleUploadEvidence : undefined}
    >
      {/* Incident Intake & Quick Simulation Bar */}
      <section className="rounded-2xl border border-blue-500/25 bg-[#090f1e]/90 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Incident Intake &amp; Fault Simulation</h2>
            <p className="text-[11px] text-slate-400">
              Launch a controlled fault scenario, submit a new incident, or upload logs/screenshots/CSV files.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSimulate("db_pool_exhaustion")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Play className="h-3 w-3 fill-current" />
              Simulate DB Pool Outage
            </button>
            <button
              type="button"
              onClick={() => setShowIntakeForm((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5 text-blue-400" />
              New Incident
            </button>
            {activeIncident && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api.investigateIncident(activeIncident.id);
                    await refreshAll(activeIncident.id);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                <RotateCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                Re-investigate
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px]">
          {[
            ["api_timeout", "API Timeout"],
            ["failed_deployment", "Bad Rollout v2.14.0"],
            ["auth_dependency_failure", "Auth / Redis Cascade"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              disabled={busy}
              onClick={() => handleSimulate(key)}
              className="rounded-md border border-slate-800 bg-slate-950/80 px-2.5 py-1 text-slate-300 hover:border-blue-500/50 hover:text-white disabled:opacity-50"
            >
              + {label}
            </button>
          ))}
        </div>

        {showIntakeForm && (
          <form onSubmit={handleCustomIncident} className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/90 p-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Incident title..."
                className="rounded-lg border border-slate-700 bg-[#090f1e] px-3 py-2 text-xs text-slate-100"
              />
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#090f1e] px-3 py-2 text-xs text-slate-100"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                value={service}
                onChange={(e) => setService(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#090f1e] px-3 py-2 text-xs text-slate-100"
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
              className="w-full rounded-lg border border-slate-700 bg-[#090f1e] px-3 py-2 text-xs text-slate-100"
            />
            <textarea
              rows={2}
              value={logs}
              onChange={(e) => setLogs(e.target.value)}
              placeholder="Optional log snippet..."
              className="w-full rounded-lg border border-slate-700 bg-[#090f1e] px-3 py-2 font-mono text-xs text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowIntakeForm(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Create &amp; Investigate
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Internal 4-Agent Forensic Pipeline */}
      {activeIncident && (
        <section className="rounded-2xl border border-slate-800 bg-[#090f1e]/90 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
              <Cpu className="h-4 w-4" />
              Internal Investigation Agents (4)
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <Link href="/agents/memory" className="text-purple-300 hover:underline">
                Memory →
              </Link>
              <Link href="/agents/recovery" className="text-amber-300 hover:underline">
                Recovery →
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {investigatorSteps.map((step) => (
              <div key={step.agent_id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">{step.agent_name}</span>
                  <div className="flex items-center gap-1">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                      {step.status === "pending" ? "pending" : step.execution_mode}
                    </span>
                    {typeof step.output?.llm_error === "string" && step.output.llm_error && (
                      <span
                        title={step.output.llm_error}
                        className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300"
                      >
                        fallback
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">{step.summary || step.role}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sub-navigation: Evidence & Hypotheses | Dependency Graph | Timeline */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-xl border border-slate-800 bg-[#090f1e] p-1">
          {[
            ["evidence", "Evidence & Hypotheses", <FileSearch key="e" className="h-3.5 w-3.5" />],
            ["topology", "Dependency Graph", <Network key="n" className="h-3.5 w-3.5" />],
            ["timeline", "Timeline & Logs", <Terminal key="t" className="h-3.5 w-3.5" />],
          ].map(([id, label, icon]) => (
            <button
              key={String(id)}
              type="button"
              onClick={() => setSubTab(id as "evidence" | "topology" | "timeline")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                subTab === id ? "bg-blue-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        {activeIncident && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800">
            <Upload className="h-3.5 w-3.5 text-cyan-300" />
            <span>Upload PNG / JPG / LOG / TXT / CSV</span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.txt,.log,.csv"
              onChange={handleDirectFileUpload}
              className="hidden"
            />
          </label>
        )}
      </div>

      {subTab === "evidence" && (
        <div className="space-y-5">
          {!activeIncident ? (
            <div className="rounded-2xl border border-slate-800 bg-[#090f1e] p-8 text-center text-xs text-slate-400">
              No active incident yet. Click &ldquo;Simulate DB Pool Outage&rdquo; or &ldquo;New Incident&rdquo; above
              to start forensic investigation.
            </div>
          ) : (
            <>
              {/* Confirmed Facts vs Probable Causes vs Unknown Information */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-emerald-500/30 bg-[#090f1e]/90 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Confirmed Facts (Observed Telemetry &amp; Logs)
                  </div>
                  {confirmedFacts.length === 0 ? (
                    <p className="text-xs text-slate-400">No concrete log facts extracted yet.</p>
                  ) : (
                    <ul className="list-disc space-y-1 pl-4 text-xs text-slate-200">
                      {confirmedFacts.slice(0, 8).map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl border border-amber-500/30 bg-[#090f1e]/90 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                    <HelpCircle className="h-4 w-4" />
                    Unknown / Missing Information
                  </div>
                  {unknowns.length === 0 ? (
                    <p className="text-xs text-slate-400">No missing evidence flagged.</p>
                  ) : (
                    <ul className="list-disc space-y-1 pl-4 text-xs text-amber-100/90">
                      {unknowns.slice(0, 6).map((u, i) => (
                        <li key={i}>{u}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Probable Causes (Root Cause Hypotheses) */}
              <div className="rounded-2xl border border-slate-800 bg-[#090f1e]/90 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-100">
                    Probable Causes &amp; Ranked Hypotheses
                  </h3>
                  <Link
                    href="/agents/recovery"
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:underline"
                  >
                    Review Recovery Plan <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {activeIncident.hypotheses.map((h) => (
                  <div key={h.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-[11px] text-blue-300">
                          #{h.rank}
                        </span>
                        <span className="text-xs font-semibold text-slate-100">{h.title}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] uppercase text-slate-200">
                          {h.status}
                        </span>
                        <span className="font-mono text-xs font-semibold text-cyan-300">
                          {(h.confidence * 100).toFixed(0)}%
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300">{h.description}</p>
                    {h.supporting_evidence.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-300">
                        {h.supporting_evidence.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    )}
                    {h.contradicting_evidence.length > 0 && (
                      <div className="flex items-start gap-1.5 text-[11px] text-rose-300">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>Contradicting: {h.contradicting_evidence.join("; ")}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Uploaded Evidence Explorer */}
              <div className="rounded-2xl border border-slate-800 bg-[#090f1e]/90 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-100">Evidence Explorer</h3>
                <div className="space-y-2.5">
                  {activeIncident.evidence.map((ev) => (
                    <div key={ev.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] uppercase text-cyan-300">
                          {ev.source_type} {ev.filename ? `· ${ev.filename}` : ""}
                        </span>
                        <span className="text-[10px] text-slate-500">{ev.created_at.slice(11, 19)}Z</span>
                      </div>
                      <p className="text-slate-200">{ev.summary}</p>
                      {ev.image_preview_data_url && (
                        <img
                          src={ev.image_preview_data_url}
                          alt={ev.filename || "Uploaded visual evidence"}
                          className="max-h-44 rounded-lg border border-slate-700 object-contain"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {subTab === "topology" && <TopologyTab simulation={simulation} />}

      {subTab === "timeline" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-[#090f1e]/90 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">Incident Investigation Timeline</h3>
            {!activeIncident || activeIncident.timeline.length === 0 ? (
              <p className="text-xs text-slate-400">No timeline events recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {activeIncident.timeline.map((t) => (
                  <div key={t.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-cyan-300">{t.actor}</span>
                      <span className="font-mono text-slate-500">{t.timestamp.slice(11, 19)}Z</span>
                    </div>
                    <div className="mt-1 font-medium text-slate-100">{t.title}</div>
                    <div className="mt-0.5 text-slate-300">{t.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-black/60 p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Live Simulator Log Tail
            </h3>
            <pre className="max-h-56 overflow-auto font-mono text-[11px] leading-relaxed text-slate-300">
              {(simulation?.recent_logs || []).join("\n")}
            </pre>
          </div>
        </div>
      )}
    </AgentWorkspaceShell>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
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
    errorBanner,
    setActiveIncidentId,
    refreshAll,
  } = useWorkspaceData();

  const [subTab, setSubTab] = useState<"evidence" | "topology" | "timeline">("evidence");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showIntakeForm, setShowIntakeForm] = useState(false);
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState("high");
  const [service, setService] = useState("api-gateway");
  const [description, setDescription] = useState("");
  const [logs, setLogs] = useState("");

  const handleSimulate = async (key: string) => {
    setBusy(true);
    setActionError(null);
    try {
      const inc = await api.simulateScenario(key);
      await refreshAll(inc.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to run simulation");
    } finally {
      setBusy(false);
    }
  };

  const handleCustomIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setBusy(true);
    setActionError(null);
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
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to create incident");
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
    setActionError(null);
    try {
      await handleUploadEvidence(
        file,
        `Uploaded via Investigator Explorer: ${file.name}`,
        isImg ? "screenshot" : "log",
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to upload evidence");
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
    ? `${activeIncident.id} · ${activeIncident.status.replace("_", " ")}`
    : "Standby";

  return (
    <AgentWorkspaceShell
      specialist={SPECIALISTS.investigator}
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
      onTriggerDemo={() => handleSimulate("db_pool_exhaustion")}
      onUploadEvidence={activeIncident ? handleUploadEvidence : undefined}
    >
      {/* Compact Intake & Simulation Toolbar */}
      <section className="space-y-3 border-b border-[var(--border-subtle)] pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSimulate("db_pool_exhaustion")}
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-[#d97724] px-3 text-xs font-semibold text-[#0d0f12] hover:bg-[#e58530] disabled:opacity-50"
            >
              <Play className="h-3 w-3 fill-current" />
              Simulate DB Pool Outage
            </button>
            <button
              type="button"
              onClick={() => setShowIntakeForm((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[#e8ecf1] hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5 text-[#d97724]" />
              New Incident
            </button>
            {activeIncident && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setActionError(null);
                  try {
                    await api.investigateIncident(activeIncident.id);
                    await refreshAll(activeIncident.id);
                  } catch (err) {
                    setActionError(err instanceof Error ? err.message : "Re-investigation failed");
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex h-7 items-center gap-1 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[#e8ecf1] disabled:opacity-50"
              >
                <RotateCw className={`h-3 w-3 ${busy ? "animate-spin" : ""}`} />
                Re-run
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {[
              ["api_timeout", "API Timeout"],
              ["failed_deployment", "Bad Rollout"],
              ["auth_dependency_failure", "Auth / Redis"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                disabled={busy}
                onClick={() => handleSimulate(key)}
                className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[#e8ecf1] disabled:opacity-50"
              >
                + {label}
              </button>
            ))}
          </div>
        </div>

        {showIntakeForm && (
          <form
            onSubmit={handleCustomIncident}
            className="space-y-3 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Incident title..."
                className="h-8 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 text-xs text-[#e8ecf1]"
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
              className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[#e8ecf1]"
            />
            <textarea
              rows={2}
              value={logs}
              onChange={(e) => setLogs(e.target.value)}
              placeholder="Optional log snippet..."
              className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono text-xs text-[#e8ecf1]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowIntakeForm(false)}
                className="rounded-[5px] border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-[5px] bg-[#d97724] px-3.5 py-1.5 text-xs font-semibold text-[#0d0f12] hover:bg-[#e58530]"
              >
                Create &amp; Investigate
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 4-Agent Forensic Execution Strip */}
      {activeIncident && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              Forensic Pipeline (4 Agents)
            </h2>
            <div className="flex items-center gap-3 font-mono text-[11px]">
              <Link href="/agents/memory" className="text-[#b4cef0] hover:underline">
                Memory →
              </Link>
              <Link href="/agents/recovery" className="text-[#f3c75d] hover:underline">
                Recovery →
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-2">
            {investigatorSteps.map((step) => (
              <div key={step.agent_id} className="bg-[var(--bg-surface)] p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#e8ecf1]">{step.agent_name}</span>
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <span className="text-[#8ec2ff]">
                      {step.status === "pending" ? "pending" : step.execution_mode}
                    </span>
                    {typeof step.output?.llm_error === "string" && step.output.llm_error && (
                      <span title={step.output.llm_error} className="text-[#f3c75d]">
                        · fallback
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {step.summary || step.role}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Segmented Sub-View Controls + Upload */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div
          role="tablist"
          aria-label="Investigation views"
          className="inline-flex rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5"
        >
          {(
            [
              ["evidence", "Evidence & Hypotheses", <FileSearch key="e" className="h-3.5 w-3.5" />],
              ["topology", "Topology", <Network key="n" className="h-3.5 w-3.5" />],
              ["timeline", "Timeline & Logs", <Terminal key="t" className="h-3.5 w-3.5" />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              role="tab"
              aria-selected={subTab === id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors ${
                subTab === id
                  ? "bg-[var(--bg-elevated)] text-[#e8ecf1]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
              }`}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        {activeIncident && (
          <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[#e8ecf1] hover:bg-[var(--bg-hover)]">
            <Upload className="h-3.5 w-3.5 text-[#d97724]" />
            <span>Upload Evidence</span>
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
        <div className="space-y-6">
          {!activeIncident ? (
            <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
              No active incident. Run a simulation or file a new incident above to begin investigation.
            </div>
          ) : (
            <>
              {/* Verified Facts vs Unknowns — hairline left-stripe separation */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="border-l-2 border-[#2eb67d] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase text-[#6fd9aa]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verified Facts
                  </div>
                  {confirmedFacts.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--text-muted)]">
                      No concrete telemetry facts extracted yet.
                    </p>
                  ) : (
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                      {confirmedFacts.slice(0, 8).map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border-l-2 border-[#e5a00d] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase text-[#f3c75d]">
                    <HelpCircle className="h-3.5 w-3.5" />
                    Unknown / Missing
                  </div>
                  {unknowns.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--text-muted)]">
                      No missing evidence flagged.
                    </p>
                  ) : (
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                      {unknowns.slice(0, 6).map((u, i) => (
                        <li key={i}>{u}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Ranked AI Hypotheses */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#e8ecf1]">
                    Ranked Root-Cause Hypotheses{" "}
                    <span className="font-mono text-[10px] font-normal text-[var(--text-muted)]">
                      (AI-generated)
                    </span>
                  </h3>
                  <Link
                    href="/agents/recovery"
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[#f3c75d] hover:underline"
                  >
                    Recovery Plan <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {activeIncident.hypotheses.map((h) => (
                    <div key={h.id} className="space-y-2 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-[#8ec2ff]">#{h.rank}</span>
                          <span className="font-semibold text-[#e8ecf1]">{h.title}</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                          <span className="uppercase text-[var(--text-muted)]">{h.status}</span>
                          <span className="text-[#e8ecf1]">
                            {(h.confidence * 100).toFixed(0)}%
                          </span>
                        </div>
                      </div>
                      <p className="text-[var(--text-secondary)]">{h.description}</p>
                      {h.supporting_evidence.length > 0 && (
                        <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-[var(--text-secondary)]">
                          {h.supporting_evidence.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      )}
                      {h.contradicting_evidence.length > 0 && (
                        <div className="flex items-start gap-1.5 text-[11px] text-[#f59c9f]">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>Contradicting: {h.contradicting_evidence.join("; ")}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Evidence Ledger */}
              <section className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[#e8ecf1]">Evidence Log</h3>
                <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {activeIncident.evidence.map((ev) => (
                    <div key={ev.id} className="space-y-1.5 p-3.5 text-xs">
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="uppercase text-[#8ec2ff]">
                          {ev.source_type}
                          {ev.filename ? ` · ${ev.filename}` : ""}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {ev.created_at.slice(11, 19)}Z
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)]">{ev.summary}</p>
                      {ev.image_preview_data_url && (
                        <img
                          src={ev.image_preview_data_url}
                          alt={ev.filename || "Uploaded visual evidence"}
                          className="max-h-44 rounded-[4px] border border-[var(--border-strong)] object-contain"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {subTab === "topology" && <TopologyTab simulation={simulation} />}

      {subTab === "timeline" && (
        <div className="space-y-5">
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[#e8ecf1]">Investigation Timeline</h3>
            {!activeIncident || activeIncident.timeline.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No timeline events recorded yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {activeIncident.timeline.map((t) => (
                  <div key={t.id} className="px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-[#d97724]">{t.actor}</span>
                      <span className="text-[var(--text-muted)]">
                        {t.timestamp.slice(11, 19)}Z
                      </span>
                    </div>
                    <div className="mt-0.5 font-medium text-[#e8ecf1]">{t.title}</div>
                    <div className="mt-0.5 text-[var(--text-secondary)]">{t.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="font-mono text-[11px] font-semibold uppercase text-[var(--text-muted)]">
              Simulator Log Tail
            </h3>
            <pre className="max-h-56 overflow-auto rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
              {(simulation?.recent_logs || []).join("\n") || "No logs yet."}
            </pre>
          </section>
        </div>
      )}
    </AgentWorkspaceShell>
  );
}

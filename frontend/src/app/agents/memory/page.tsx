"use client";

import { useState } from "react";
import { AlertTriangle, Brain, CheckCircle2, Database, Search } from "lucide-react";
import { AgentWorkspaceShell } from "@/components/AgentWorkspaceShell";
import { SPECIALISTS } from "@/lib/agents";
import { api } from "@/lib/api";
import { useWorkspaceData } from "@/lib/useWorkspaceData";

export default function MemoryWorkspacePage() {
  const {
    status,
    simulation,
    incidents,
    activeIncident,
    activeIncidentId,
    errorBanner,
    setActiveIncidentId,
    memories,
    setMemories,
    hindsightConnected,
    hindsightDetail,
    setHindsightConnected,
    setHindsightDetail,
    refreshAll,
  } = useWorkspaceData();

  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "failed" | "verified">("all");
  const [searching, setSearching] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      const res = await api.listMemories(query);
      setMemories(res.memories);
      setHindsightConnected(res.hindsight_connected);
      setHindsightDetail(res.hindsight_detail);
    } finally {
      setSearching(false);
    }
  };

  const filteredMemories = memories.filter((m) => {
    if (filterMode === "failed") return m.failed_actions.length > 0;
    if (filterMode === "verified") return Boolean(m.successful_action);
    return true;
  });

  const memStep = activeIncident?.agent_steps.find((s) => s.agent_id === "memory");
  const statusText = hindsightConnected
    ? `Hindsight · ${memories.length} records`
    : `SQLite · ${memories.length} records`;

  return (
    <AgentWorkspaceShell
      specialist={SPECIALISTS.memory}
      status={status}
      simulation={simulation}
      incidents={incidents}
      activeIncidentId={activeIncidentId}
      operationalStatusText={statusText}
      errorBanner={errorBanner}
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
      {/* Honest Engine Status Strip */}
      <section className="space-y-2 border-l-2 border-[#7da6d8] bg-[var(--bg-surface)] p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-[#e8ecf1]">
            {hindsightConnected ? (
              <Brain className="h-4 w-4 text-[#7da6d8]" />
            ) : (
              <Database className="h-4 w-4 text-[#e5a00d]" />
            )}
            <span>
              {hindsightConnected
                ? "Hindsight Persistent Memory"
                : "SQLite Operational Archive (Fallback)"}
            </span>
          </div>
          {memStep && (
            <span className="font-mono text-[10px] text-[#b4cef0]">
              mode: {memStep.execution_mode}
            </span>
          )}
        </div>
        <p className="font-mono text-[11px] text-[var(--text-muted)]">{hindsightDetail}</p>
        {memStep && (
          <p className="border-t border-[var(--border-subtle)] pt-2 text-[var(--text-secondary)]">
            Active Recall: {memStep.summary}
          </p>
        )}
      </section>

      {/* Search & Segmented Filter */}
      <section className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Query past outages (e.g. 'postgres pool restart failed')..."
              className="h-8 w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] pl-8 pr-3 text-xs text-[#e8ecf1] placeholder-[var(--text-muted)] focus:border-[var(--accent-amber)] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="h-8 rounded-[5px] bg-[#d97724] px-3.5 text-xs font-semibold text-[#0d0f12] hover:bg-[#e58530] disabled:opacity-50"
          >
            {searching ? "Querying..." : "Recall"}
          </button>
        </form>

        <div
          role="group"
          aria-label="Filter memory records"
          className="inline-flex rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-[11px]"
        >
          {(
            [
              ["all", `All (${memories.length})`],
              ["failed", "Failed Fixes"],
              ["verified", "Verified Fixes"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterMode(key)}
              className={`rounded-[4px] px-2.5 py-1 font-medium transition-colors ${
                filterMode === key
                  ? "bg-[var(--bg-elevated)] text-[#e8ecf1]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Memory Records Ledger */}
      <section className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {filteredMemories.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No matching operational memory records for this filter.
          </div>
        ) : (
          filteredMemories.map((m) => (
            <article key={m.memory_id} className="space-y-2.5 p-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                    <span className="text-[#b4cef0]">{m.incident_id || m.memory_id}</span>
                    <span className="uppercase text-[var(--text-muted)]">· {m.source}</span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-[#e8ecf1]">
                    {m.incident_title}
                  </h3>
                </div>
                {m.relevance_score > 0 && (
                  <span className="font-mono text-[11px] tabular-nums text-[#b4cef0]">
                    {(m.relevance_score * 100).toFixed(0)}% match
                  </span>
                )}
              </div>

              <p className="leading-relaxed text-[var(--text-secondary)]">{m.summary}</p>

              {m.root_cause && (
                <div className="border-l-2 border-[var(--border-strong)] pl-3 text-[var(--text-secondary)]">
                  <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Root Cause:{" "}
                  </span>
                  <span className="text-[#e8ecf1]">{m.root_cause}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {m.successful_action && (
                  <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--status-ok-border)] bg-[var(--status-ok-soft)] px-2 py-0.5 text-[11px] text-[#6fd9aa]">
                    <CheckCircle2 className="h-3 w-3" />
                    Verified: {m.successful_action}
                  </span>
                )}
                {m.failed_actions.map((fa) => (
                  <span
                    key={fa}
                    className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--status-crit-border)] bg-[var(--status-crit-soft)] px-2 py-0.5 text-[11px] text-[#f59c9f]"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    Avoid: {fa}
                  </span>
                ))}
              </div>

              {m.why_relevant && (
                <div className="pt-1 font-mono text-[10px] text-[var(--text-muted)]">
                  Lesson: {m.why_relevant}
                </div>
              )}
            </article>
          ))
        )}
      </section>
    </AgentWorkspaceShell>
  );
}

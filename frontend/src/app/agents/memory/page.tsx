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
    ? `Hindsight Connected · ${memories.length} Memories`
    : `SQLite Archive Fallback · ${memories.length} Memories`;

  return (
    <AgentWorkspaceShell
      specialist={SPECIALISTS.memory}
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
      {/* Honest Memory Backend Status Card */}
      <section className="rounded-2xl border border-purple-500/30 bg-[#090f1e]/90 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-purple-200">
            {hindsightConnected ? <Brain className="h-4 w-4 text-purple-300" /> : <Database className="h-4 w-4 text-amber-300" />}
            <span>Memory Engine: {hindsightConnected ? "Hindsight Persistent Memory" : "SQLite Operational Archive (Fallback)"}</span>
          </div>
          {memStep && (
            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-purple-300">
              Agent mode: {memStep.execution_mode}
            </span>
          )}
        </div>
        <p className="font-mono text-[11px] text-slate-300">{hindsightDetail}</p>
        {memStep && (
          <p className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs text-slate-200">
            Active Incident Recall Summary: {memStep.summary}
          </p>
        )}
      </section>

      {/* Search & Filter */}
      <section className="rounded-2xl border border-slate-800 bg-[#090f1e]/90 p-4 space-y-3">
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search operational memory (e.g. 'postgres pool restart failed')..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-purple-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50"
          >
            {searching ? "Searching..." : "Recall"}
          </button>
        </form>

        <div className="flex flex-wrap gap-2 text-[11px]">
          {[
            ["all", `All Records (${memories.length})`],
            ["failed", "Includes Failed Fixes"],
            ["verified", "Has Verified Fix"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterMode(key as "all" | "failed" | "verified")}
              className={`rounded-full border px-3 py-1 transition ${
                filterMode === key
                  ? "border-purple-500/60 bg-purple-500/15 text-purple-200"
                  : "border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Memory Cards */}
      <section className="space-y-4">
        {filteredMemories.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#090f1e] p-8 text-center text-xs text-slate-400">
            No matching memory records found for this filter.
          </div>
        ) : (
          filteredMemories.map((m) => (
            <article key={m.memory_id} className="rounded-2xl border border-slate-800 bg-[#090f1e]/90 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-purple-300">{m.incident_id || m.memory_id}</span>
                    <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                      {m.source}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-100">{m.incident_title}</h3>
                </div>
                {m.relevance_score > 0 && (
                  <span className="rounded-full bg-purple-500/15 px-2.5 py-0.5 font-mono text-xs text-purple-200">
                    {(m.relevance_score * 100).toFixed(0)}% match
                  </span>
                )}
              </div>

              <p className="text-xs leading-relaxed text-slate-300">{m.summary}</p>

              {m.root_cause && (
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <span className="font-semibold text-slate-400">Root Cause: </span>
                  <span className="text-slate-100">{m.root_cause}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2 text-xs">
                {m.successful_action && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verified Fix: {m.successful_action}
                  </span>
                )}
                {m.failed_actions.map((fa) => (
                  <span
                    key={fa}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-rose-300"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Failed / Temporary: {fa}
                  </span>
                ))}
              </div>

              {m.why_relevant && (
                <div className="border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                  Lesson / Relevance: {m.why_relevant}
                </div>
              )}
            </article>
          ))
        )}
      </section>
    </AgentWorkspaceShell>
  );
}

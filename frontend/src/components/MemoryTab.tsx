"use client";

import { useState } from "react";
import { AlertTriangle, Brain, CheckCircle2, Search } from "lucide-react";
import type { MemoryMatch } from "@/lib/types";

interface Props {
  memories: MemoryMatch[];
  hindsightConnected: boolean;
  hindsightDetail: string;
  onSearch: (query: string) => Promise<void>;
}

export function MemoryTab({ memories, hindsightConnected, hindsightDetail, onSearch }: Props) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      await onSearch(query);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Hindsight Operational Memory Center</h2>
          <p className="text-xs text-slate-400">
            Persistent incident memory storing verified root causes, successful fixes, and failed attempts to avoid.
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
            hindsightConnected
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/40 bg-amber-500/10 text-amber-200"
          }`}
        >
          <Brain className="h-3.5 w-3.5" />
          <span>{hindsightConnected ? "Hindsight Active" : "Hindsight Degraded / Local Fallback"}</span>
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-[#0b1322] px-4 py-2.5 text-xs text-slate-300">
        Engine status: <span className="font-mono text-emerald-300">{hindsightDetail}</span>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Recall from Hindsight (e.g. 'database connection pool exhaustion restart')..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          {searching ? "Recalling..." : "Recall Memory"}
        </button>
      </form>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {memories.map((m) => (
          <div key={m.memory_id} className="rounded-xl border border-slate-800 bg-[#0b1322] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-teal-400">{m.incident_id || m.memory_id}</span>
                  <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                    {m.source}
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-semibold text-slate-100">{m.incident_title}</h3>
              </div>
              {m.relevance_score > 0 && (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs text-emerald-300">
                  {(m.relevance_score * 100).toFixed(0)}% match
                </span>
              )}
            </div>

            <p className="text-xs leading-relaxed text-slate-300">{m.summary}</p>

            {m.root_cause && (
              <div className="rounded-lg bg-slate-950/70 p-2.5 text-xs">
                <span className="font-semibold text-slate-400">Verified Root Cause: </span>
                <span className="text-slate-200">{m.root_cause}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-2 text-xs">
              {m.successful_action && (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Worked: {m.successful_action}
                </span>
              )}
              {m.failed_actions.map((fa) => (
                <span
                  key={fa}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-rose-300"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Failed / Temporary: {fa}
                </span>
              ))}
            </div>

            {m.why_relevant && (
              <div className="text-[11px] text-slate-400 border-t border-slate-800/80 pt-2">
                {m.why_relevant}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

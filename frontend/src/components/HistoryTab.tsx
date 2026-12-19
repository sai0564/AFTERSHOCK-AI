"use client";

import type { Incident } from "@/lib/types";

interface Props {
  incidents: Incident[];
  onSelectIncident: (id: string) => void;
}

export function HistoryTab({ incidents, onSelectIncident }: Props) {
  return (
    <div className="space-y-4">
      <div>
        <h2 id="incident-history-heading" className="text-lg font-semibold text-slate-100">
          Incident History
        </h2>
        <p className="text-xs text-slate-400">
          Complete operational audit log backed by SQLite incident records and Hindsight memory.
        </p>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="incident-history-heading"
        className="table-wrapper rounded-xl border border-slate-800 bg-[#0b1322]"
      >
        <table className="w-full border-separate border-spacing-0 text-left text-xs">
          <caption className="sr-only">Incident History</caption>
          <thead className="sticky top-0 z-10 bg-slate-900/95 text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="border-b border-slate-800 px-4 py-3">Incident</th>
              <th className="border-b border-slate-800 px-4 py-3">Service</th>
              <th className="border-b border-slate-800 px-4 py-3">Severity</th>
              <th className="border-b border-slate-800 px-4 py-3">Status</th>
              <th className="border-b border-slate-800 px-4 py-3">Top Hypothesis / Root Cause</th>
              <th className="border-b border-slate-800 px-4 py-3">Resolution</th>
              <th className="border-b border-slate-800 px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {incidents.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No incidents recorded yet. Trigger a scenario or create an incident from Overview.
                </td>
              </tr>
            ) : (
              incidents.map((inc) => (
                <tr key={inc.id} className="hover:bg-slate-900/40">
                  <th className="px-4 py-3 font-medium text-slate-100">
                    <div className="font-mono text-[11px] text-teal-400">{inc.id}</div>
                    <div>{inc.title}</div>
                  </th>
                  <td className="px-4 py-3 font-mono text-slate-300">{inc.affected_service}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        inc.severity === "critical"
                          ? "bg-rose-500/20 text-rose-300"
                          : inc.severity === "high"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-slate-700 text-slate-200"
                      }`}
                    >
                      {inc.severity}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        inc.status === "resolved"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-teal-500/20 text-teal-300"
                      }`}
                    >
                      {inc.status.replace("_", " ")}
                    </span>
                  </td>
                  <td className="max-w-xs px-4 py-3 text-slate-300">
                    {inc.hypotheses[0]?.title || "Investigation pending"}
                  </td>
                  <td className="max-w-xs px-4 py-3 text-slate-300">
                    {inc.resolution_summary || "Awaiting recovery"}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onSelectIncident(inc.id)}
                      className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-slate-800"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

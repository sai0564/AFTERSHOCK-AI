"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import type { Incident } from "@/lib/types";

interface Props {
  incidents: Incident[];
  onSelectIncident: (id: string) => void;
}

export function HistoryTab({ incidents, onSelectIncident }: Props) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved">("all");

  const filtered = incidents.filter((inc) => {
    if (statusFilter === "open" && inc.status === "resolved") return false;
    if (statusFilter === "resolved" && inc.status !== "resolved") return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      inc.id.toLowerCase().includes(q) ||
      inc.title.toLowerCase().includes(q) ||
      inc.affected_service.toLowerCase().includes(q)
    );
  });

  return (
    <section className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="incident-history-heading" className="text-sm font-semibold text-[#e8ecf1]">
            Incident Queue &amp; Audit Log
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Live records backed by SQLite and Hindsight operational memory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter ID, title, service..."
              className="h-7 w-48 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] pl-8 pr-2.5 text-xs text-[#e8ecf1] placeholder-[var(--text-muted)] focus:border-[var(--accent-amber)] focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filter incidents by status"
            className="inline-flex rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-[11px]"
          >
            {(
              [
                ["all", "All"],
                ["open", "Open"],
                ["resolved", "Resolved"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-[4px] px-2 py-0.5 font-medium transition-colors ${
                  statusFilter === key
                    ? "bg-[var(--bg-elevated)] text-[#e8ecf1]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="incident-history-heading"
        className="table-wrapper rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <table className="w-full border-separate border-spacing-0 text-left text-xs">
          <caption className="sr-only">Incident History</caption>
          <thead className="bg-[var(--bg-inset)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
            <tr>
              <th className="border-b border-[var(--border-subtle)] px-3.5 py-2.5">Incident</th>
              <th className="border-b border-[var(--border-subtle)] px-3.5 py-2.5">Service</th>
              <th className="border-b border-[var(--border-subtle)] px-3.5 py-2.5">Severity</th>
              <th className="border-b border-[var(--border-subtle)] px-3.5 py-2.5">Status</th>
              <th className="hidden border-b border-[var(--border-subtle)] px-3.5 py-2.5 lg:table-cell">
                Top Hypothesis
              </th>
              <th className="hidden border-b border-[var(--border-subtle)] px-3.5 py-2.5 xl:table-cell">
                Resolution
              </th>
              <th className="border-b border-[var(--border-subtle)] px-3.5 py-2.5 text-right">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-xs text-[var(--text-muted)]"
                >
                  No incidents match the current filter.
                </td>
              </tr>
            ) : (
              filtered.map((inc) => (
                <tr
                  key={inc.id}
                  className="transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <th className="px-3.5 py-2.5 font-normal text-[#e8ecf1]">
                    <div className="font-mono text-[10px] text-[#d97724]">{inc.id}</div>
                    <div className="font-medium line-clamp-1">{inc.title}</div>
                  </th>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                    {inc.affected_service}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span
                      className={`font-mono text-[10px] font-semibold uppercase ${
                        inc.severity === "critical"
                          ? "text-[#f59c9f]"
                          : inc.severity === "high"
                            ? "text-[#f3c75d]"
                            : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {inc.severity}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase ${
                        inc.status === "resolved"
                          ? "text-[#6fd9aa]"
                          : inc.status === "awaiting_approval"
                            ? "text-[#f3c75d]"
                            : "text-[#8ec2ff]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          inc.status === "resolved"
                            ? "bg-[#2eb67d]"
                            : inc.status === "awaiting_approval"
                              ? "bg-[#e5a00d]"
                              : "bg-[#4a9eff]"
                        }`}
                      />
                      {inc.status.replace("_", " ")}
                    </span>
                  </td>
                  <td className="hidden max-w-xs px-3.5 py-2.5 text-[var(--text-secondary)] lg:table-cell">
                    <span className="line-clamp-1">
                      {inc.hypotheses[0]?.title || "Investigation pending"}
                    </span>
                  </td>
                  <td className="hidden max-w-xs px-3.5 py-2.5 text-[var(--text-secondary)] xl:table-cell">
                    <span className="line-clamp-1">
                      {inc.resolution_summary || "Awaiting recovery"}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectIncident(inc.id)}
                      className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] font-medium text-[#e8ecf1] hover:border-[#d97724] hover:text-[#f3b67a]"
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
    </section>
  );
}

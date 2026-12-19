"use client";

import { useState } from "react";
import { Download, FileText } from "lucide-react";
import type { Incident } from "@/lib/types";

interface Props {
  incident: Incident | null;
  onGeneratePostmortem: (id: string) => Promise<void>;
}

export function PostmortemTab({ incident, onGeneratePostmortem }: Props) {
  const [busy, setBusy] = useState(false);

  if (!incident) {
    return (
      <div className="border-t border-[var(--border-subtle)] py-10 text-center text-xs text-[var(--text-muted)]">
        Select or trigger an incident to inspect or generate its postmortem report.
      </div>
    );
  }

  const pm = incident.postmortem;

  const handleGenerate = async () => {
    setBusy(true);
    try {
      await onGeneratePostmortem(incident.id);
    } finally {
      setBusy(false);
    }
  };

  const exportMarkdown = () => {
    if (!pm) return;
    const md = [
      `# ${pm.title}`,
      `Incident ID: ${pm.incident_id}`,
      `Generated: ${pm.generated_at}`,
      "",
      `## Summary\n${pm.summary}`,
      "",
      `## Root Cause\n${pm.root_cause}`,
      "",
      `## Evidence Summary\n${pm.evidence_summary.map((e) => `- ${e}`).join("\n")}`,
      "",
      `## Timeline\n${pm.timeline.map((t) => `- ${t}`).join("\n")}`,
      "",
      `## Recovery Actions\n${pm.recovery_actions.map((a) => `- ${a}`).join("\n")}`,
      "",
      `## Resolution\n${pm.resolution}`,
      "",
      `## Lessons Learned\n${pm.lessons_learned.map((l) => `- ${l}`).join("\n")}`,
    ].join("\n");

    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${pm.incident_id}-postmortem.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#e8ecf1]">Postmortem Report</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Verified outcome record synced to persistent memory.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerate}
            className="inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-[#d97724] px-3 text-xs font-semibold text-[#0d0f12] hover:bg-[#e58530] disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            {busy ? "Generating..." : pm ? "Regenerate & Sync" : "Generate Postmortem"}
          </button>
          {pm && (
            <button
              type="button"
              onClick={exportMarkdown}
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[#e8ecf1] hover:bg-[var(--bg-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export .md
            </button>
          )}
        </div>
      </div>

      {!pm ? (
        <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-xs text-[var(--text-secondary)]">
          No postmortem generated yet for{" "}
          <span className="font-mono text-[#d97724]">{incident.id}</span>. Complete verified recovery first or click Generate Postmortem.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div>
              <div className="font-mono text-[10px] text-[#d97724]">{pm.incident_id}</div>
              <h3 className="text-sm font-semibold text-[#e8ecf1]">{pm.title}</h3>
            </div>
            <span
              className={`rounded-[4px] border px-2 py-0.5 font-mono text-[10px] uppercase ${
                pm.stored_in_hindsight
                  ? "border-[var(--status-ok-border)] bg-[var(--status-ok-soft)] text-[#6fd9aa]"
                  : "border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] text-[#f3c75d]"
              }`}
            >
              {pm.stored_in_hindsight ? "Hindsight Synced" : "Local Record"}
            </span>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="p-4">
              <h4 className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Summary</h4>
              <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">{pm.summary}</p>
            </div>
            <div className="p-4">
              <h4 className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Root Cause
              </h4>
              <p className="mt-1.5 leading-relaxed text-[#e8ecf1]">{pm.root_cause}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="p-4">
              <h4 className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Evidence Summary
              </h4>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
                {pm.evidence_summary.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
            <div className="p-4">
              <h4 className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Recovery Actions
              </h4>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
                {pm.recovery_actions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="p-4">
            <h4 className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Timeline</h4>
            <ul className="mt-1.5 space-y-1 font-mono text-[11px] text-[var(--text-secondary)]">
              {pm.timeline.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>

          <div className="border-l-2 border-[#2eb67d] bg-[var(--status-ok-soft)] p-4">
            <h4 className="font-mono text-[10px] uppercase text-[#6fd9aa]">
              Resolution &amp; Lessons Learned
            </h4>
            <p className="mt-1.5 text-[#e8ecf1]">{pm.resolution}</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[#b7ebd4]">
              {pm.lessons_learned.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

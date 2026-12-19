"use client";

import { Brain, Download, FileText } from "lucide-react";
import type { Incident } from "@/lib/types";

interface Props {
  incident: Incident | null;
  onGeneratePostmortem: (id: string) => Promise<void>;
}

export function PostmortemTab({ incident, onGeneratePostmortem }: Props) {
  if (!incident) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-8 text-center text-sm text-slate-400">
        Select or create an incident first to view or generate its postmortem intelligence report.
      </div>
    );
  }

  const pm = incident.postmortem;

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Postmortem Intelligence</h2>
          <p className="text-xs text-slate-400">
            Learning &amp; Postmortem Agent report synced to Hindsight persistent memory.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onGeneratePostmortem(incident.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <FileText className="h-3.5 w-3.5" />
            {pm ? "Regenerate & Sync Memory" : "Generate Postmortem & Learn"}
          </button>
          {pm && (
            <button
              type="button"
              onClick={exportMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export .md
            </button>
          )}
        </div>
      </div>

      {!pm ? (
        <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-8 text-center text-sm text-slate-400">
          No postmortem generated yet for <span className="font-mono text-teal-400">{incident.id}</span>. Approve and
          execute recovery first (or click Generate Postmortem above).
        </div>
      ) : (
        <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0b1322] p-6 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <div>
              <div className="font-mono text-xs text-teal-400">{pm.incident_id}</div>
              <h3 className="text-base font-semibold text-slate-100">{pm.title}</h3>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                pm.stored_in_hindsight
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-200"
              }`}
            >
              <Brain className="h-3.5 w-3.5" />
              {pm.stored_in_hindsight ? "Stored in Hindsight" : "Stored in Local Record"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Summary</h4>
              <p className="mt-2 text-xs leading-relaxed text-slate-200">{pm.summary}</p>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Root Cause</h4>
              <p className="mt-2 text-xs leading-relaxed text-slate-200">{pm.root_cause}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Evidence Summary</h4>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-300">
                {pm.evidence_summary.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Recovery Actions</h4>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-300">
                {pm.recovery_actions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Timeline</h4>
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-300">
              {pm.timeline.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Resolution &amp; Lessons Learned
            </h4>
            <p className="mt-2 text-xs text-slate-200">{pm.resolution}</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-emerald-200/90">
              {pm.lessons_learned.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

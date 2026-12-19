"use client";

import Link from "next/link";
import { ArrowLeft, Play } from "lucide-react";
import type { SpecialistMeta } from "@/lib/agents";
import type { Incident, SimulationState, SystemStatus } from "@/lib/types";
import { AppHeader } from "./AppHeader";
import { SpecialistChatPanel } from "./SpecialistChatPanel";

interface Props {
  specialist: SpecialistMeta;
  status: SystemStatus | null;
  simulation: SimulationState | null;
  incidents: Incident[];
  activeIncidentId: string | null;
  operationalStatusText: string;
  onSelectIncident: (id: string) => void;
  onRefresh: () => Promise<void>;
  onSaveSettings: (payload: Record<string, string>) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onTriggerDemo?: () => Promise<void>;
  onUploadEvidence?: (file: File, note: string, sourceType: "log" | "screenshot" | "camera") => Promise<void>;
  children: React.ReactNode;
}

export function AgentWorkspaceShell({
  specialist,
  status,
  incidents,
  activeIncidentId,
  operationalStatusText,
  onSelectIncident,
  onRefresh,
  onSaveSettings,
  onResetDemo,
  onTriggerDemo,
  onUploadEvidence,
  children,
}: Props) {
  return (
    <div className="cyber-grid-bg min-h-screen bg-[#040711] text-slate-100">
      <AppHeader
        status={status}
        onRefresh={onRefresh}
        onSaveSettings={onSaveSettings}
        onResetDemo={onResetDemo}
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6">
        {/* Top Breadcrumb + Incident Context Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#090f1e] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Agent Hub
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {incidents.length > 0 ? (
              <select
                aria-label="Active incident context"
                value={activeIncidentId || ""}
                onChange={(e) => onSelectIncident(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#090f1e] px-3 py-1.5 font-mono text-xs text-slate-200"
              >
                {incidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.id} · {inc.status.toUpperCase()} · {inc.title.slice(0, 40)}
                  </option>
                ))}
              </select>
            ) : (
              onTriggerDemo && (
                <button
                  type="button"
                  onClick={onTriggerDemo}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${specialist.accentButton}`}
                >
                  <Play className="h-3 w-3 fill-current" />
                  Trigger DB Pool Demo
                </button>
              )
            )}
          </div>
        </div>

        {/* Specialist Identity Hero Banner */}
        <section
          className={`relative overflow-hidden rounded-2xl border bg-[#090f1e]/90 p-5 shadow-2xl ${specialist.accentBorder}`}
        >
          <div className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${specialist.accentGlow}`} />
          <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-5">
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-slate-700/80 bg-black shadow-xl sm:h-28 sm:w-28">
                <img
                  src={specialist.image}
                  alt={`${specialist.name} robot avatar`}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${specialist.accentBadge}`}>
                    {specialist.number}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950/70 px-2.5 py-0.5 text-[11px] text-slate-200">
                    <span className={`h-2 w-2 rounded-full ${specialist.accentDot}`} />
                    {operationalStatusText}
                  </span>
                </div>
                <h1 className="text-xl font-bold tracking-wide text-white sm:text-2xl">
                  {specialist.name} — {specialist.title}
                </h1>
                <p className="max-w-3xl text-xs leading-relaxed text-slate-300">
                  {specialist.description}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {specialist.internalAgents.map((ia) => (
                    <span
                      key={ia}
                      className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-0.5 text-[10px] text-slate-400"
                    >
                      {ia}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Workspace Content + Dedicated Specialist Chat */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-7">{children}</div>
          <div className="xl:col-span-5">
            <div className="xl:sticky xl:top-24">
              <SpecialistChatPanel
                specialist={specialist}
                activeIncidentId={activeIncidentId}
                onAfterReply={onRefresh}
                onUploadEvidence={onUploadEvidence}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

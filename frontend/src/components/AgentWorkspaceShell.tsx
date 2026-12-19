"use client";

import Link from "next/link";
import { ArrowLeft, Play } from "lucide-react";
import { SPECIALIST_LIST, type SpecialistMeta } from "@/lib/agents";
import type { Incident, SimulationState, SystemStatus } from "@/lib/types";
import { AppHeader } from "./AppHeader";
import { SpecialistChatPanel } from "./SpecialistChatPanel";
import { SpecialistIcon } from "./SpecialistIcon";

interface Props {
  specialist: SpecialistMeta;
  status: SystemStatus | null;
  simulation: SimulationState | null;
  incidents: Incident[];
  activeIncidentId: string | null;
  operationalStatusText: string;
  errorBanner?: string | null;
  onSelectIncident: (id: string) => void;
  onRefresh: () => Promise<void>;
  onSaveSettings: (payload: Record<string, string>) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onTriggerDemo?: () => Promise<void>;
  onUploadEvidence?: (
    file: File,
    note: string,
    sourceType: "log" | "screenshot" | "camera",
  ) => Promise<void>;
  children: React.ReactNode;
}

export function AgentWorkspaceShell({
  specialist,
  status,
  incidents,
  activeIncidentId,
  operationalStatusText,
  errorBanner,
  onSelectIncident,
  onRefresh,
  onSaveSettings,
  onResetDemo,
  onTriggerDemo,
  onUploadEvidence,
  children,
}: Props) {
  return (
    <div className="console-canvas min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <AppHeader
        status={status}
        errorBanner={errorBanner}
        onRefresh={onRefresh}
        onSaveSettings={onSaveSettings}
        onResetDemo={onResetDemo}
      />

      {/* Compact Workspace Context Strip */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              title="Back to Command"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[#e8ecf1]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>

            <SpecialistIcon id={specialist.id} size="sm" />

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-mono text-sm font-semibold text-[#e8ecf1]">
                  {specialist.name}
                </h1>
                <span className="text-xs text-[var(--text-muted)]">/ {specialist.title}</span>
                <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                  <span className={`h-1.5 w-1.5 rounded-full ${specialist.accentDot}`} />
                  {operationalStatusText}
                </span>
              </div>
              <div className="mt-0.5 hidden truncate text-[11px] text-[var(--text-muted)] sm:block">
                {specialist.tagline}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Compact sibling workspace switcher */}
            <div className="hidden items-center rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 xl:flex">
              {SPECIALIST_LIST.map((sp) => {
                const active = sp.id === specialist.id;
                return (
                  <Link
                    key={sp.id}
                    href={sp.route}
                    className={`rounded-[4px] px-2 py-1 font-mono text-[10px] font-medium transition-colors ${
                      active
                        ? "bg-[var(--bg-elevated)] text-[#e8ecf1]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                    }`}
                  >
                    {sp.number} {sp.id.slice(0, 4).toUpperCase()}
                  </Link>
                );
              })}
            </div>

            {incidents.length > 0 ? (
              <select
                aria-label="Active incident context"
                value={activeIncidentId || ""}
                onChange={(e) => onSelectIncident(e.target.value)}
                className="h-7 max-w-[280px] rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-2 font-mono text-[11px] text-[#e8ecf1] focus:border-[var(--accent-amber)] focus:outline-none"
              >
                {incidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.id} · {inc.status.toUpperCase()} · {inc.title.slice(0, 36)}
                  </option>
                ))}
              </select>
            ) : (
              onTriggerDemo && (
                <button
                  type="button"
                  onClick={onTriggerDemo}
                  className="inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-[#d97724] px-3 text-xs font-semibold text-[#0d0f12] transition-colors hover:bg-[#e58530]"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Run DB Pool Demo
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* Main Split Operational Pane */}
      <main className="mx-auto max-w-[1480px] px-4 sm:px-5">
        <div className="grid grid-cols-1 xl:grid-cols-12">
          <div className="min-w-0 space-y-6 py-5 xl:col-span-7 xl:border-r xl:border-[var(--border-subtle)] xl:pr-6">
            {children}
          </div>
          <div className="min-w-0 py-5 xl:col-span-5 xl:pl-6">
            <div className="xl:sticky xl:top-16">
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

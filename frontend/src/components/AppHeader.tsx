"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Activity, Brain, Cpu, Layers, Menu, Settings, ShieldCheck, X } from "lucide-react";
import type { SystemStatus } from "@/lib/types";
import { SettingsDialog } from "./SettingsDialog";

interface Props {
  status: SystemStatus | null;
  onRefresh: () => Promise<void>;
  onSaveSettings: (payload: Record<string, string>) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function AppHeader({ status, onRefresh, onSaveSettings, onResetDemo }: Props) {
  const pathname = usePathname();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const links = [
    { href: "/", label: "Agent Hub", icon: <Cpu className="h-3.5 w-3.5" /> },
    { href: "/incidents", label: "Incidents", icon: <Layers className="h-3.5 w-3.5" /> },
    { href: "/activity", label: "Activity", icon: <Activity className="h-3.5 w-3.5" /> },
    { href: "/agents/memory", label: "Operational Memory", icon: <Brain className="h-3.5 w-3.5" /> },
  ];

  const isCurrent = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#040711]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-blue-400">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-500/40 bg-gradient-to-br from-blue-500/20 to-purple-500/20 shadow-[0_0_20px_rgba(59,130,246,0.2)]">
              <ShieldCheck className="h-5 w-5 text-cyan-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-wider text-slate-100">AFTERSHOCK AI</span>
                <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                  MULTI-AGENT
                </span>
              </div>
              <div className="hidden text-[11px] text-slate-400 sm:block">
                Enterprise Operational Memory &amp; Incident Intelligence
              </div>
            </div>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            {links.map((item) => {
              const active = isCurrent(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                    active
                      ? "border border-cyan-500/40 bg-cyan-500/10 text-cyan-200"
                      : "border border-transparent text-slate-300 hover:bg-slate-900 hover:text-white"
                  }`}
                >
                  {item.icon}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 text-[11px] md:flex">
              <span
                title={status?.llm_last_error || status?.groq_text_model || ""}
                className={`rounded-full border px-2.5 py-1 font-medium ${
                  status?.llm_status === "active_verified"
                    ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-200"
                    : status?.llm_status === "fallback_deterministic"
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                      : status?.llm_status === "configured_idle"
                        ? "border-blue-500/40 bg-blue-500/10 text-blue-200"
                        : "border-slate-700 bg-slate-900 text-slate-300"
                }`}
              >
                {status?.llm_status === "active_verified"
                  ? `Groq: Active (${status.llm_successful_calls})`
                  : status?.llm_status === "fallback_deterministic"
                    ? "Groq: Fallback"
                    : status?.llm_status === "configured_idle"
                      ? "Groq: Ready"
                      : "Groq: Unconfigured"}
              </span>

              <span
                title={status?.hindsight_detail || ""}
                className={`rounded-full border px-2.5 py-1 font-medium ${
                  status?.hindsight_connected
                    ? "border-purple-500/40 bg-purple-500/10 text-purple-200"
                    : "border-slate-700 bg-slate-900 text-slate-300"
                }`}
              >
                Memory: {status?.hindsight_connected ? "Hindsight" : "SQLite Fallback"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5 text-cyan-300" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            <button
              type="button"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 lg:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav aria-label="Mobile" className="border-t border-slate-800 bg-[#060b16] px-4 py-3 lg:hidden">
            <div className="flex flex-col gap-1">
              {links.map((item) => {
                const active = isCurrent(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                      active
                        ? "border border-cyan-500/40 bg-cyan-500/10 text-cyan-200"
                        : "text-slate-300 hover:bg-slate-900"
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}

        {status?.llm_status === "fallback_deterministic" && status.llm_last_error && (
          <div className="border-t border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-center text-[11px] text-amber-200">
            Groq fallback active ({status.groq_text_model}): {status.llm_last_error}
          </div>
        )}
      </header>

      <SettingsDialog
        open={settingsOpen}
        status={status}
        onClose={() => setSettingsOpen(false)}
        onSave={async (payload) => {
          await onSaveSettings(payload);
          await onRefresh();
        }}
        onResetDemo={async () => {
          await onResetDemo();
          await onRefresh();
        }}
      />
    </>
  );
}

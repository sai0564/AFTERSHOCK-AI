"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  Layers,
  Menu,
  Radio,
  Settings,
  X,
} from "lucide-react";
import { SPECIALIST_LIST } from "@/lib/agents";
import type { SystemStatus } from "@/lib/types";
import { SettingsDialog } from "./SettingsDialog";

interface Props {
  status: SystemStatus | null;
  errorBanner?: string | null;
  onRefresh: () => Promise<void>;
  onSaveSettings: (payload: Record<string, string>) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function AppHeader({
  status,
  errorBanner,
  onRefresh,
  onSaveSettings,
  onResetDemo,
}: Props) {
  const pathname = usePathname();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [agentsMenuOpen, setAgentsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const primaryLinks = [
    { href: "/", label: "Command", icon: <Radio className="h-3.5 w-3.5" /> },
    { href: "/incidents", label: "Incidents", icon: <Layers className="h-3.5 w-3.5" /> },
    { href: "/activity", label: "Activity", icon: <Activity className="h-3.5 w-3.5" /> },
  ];

  const isCurrent = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const inAgentWorkspace = pathname.startsWith("/agents/");

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAgentsMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAgentsMenuOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const llmLabel =
    status?.llm_status === "active_verified"
      ? `Groq ${status.llm_successful_calls}`
      : status?.llm_status === "fallback_deterministic"
        ? "Groq Fallback"
        : status?.llm_status === "configured_idle"
          ? "Groq Ready"
          : "Groq Off";

  const llmDotClass =
    status?.llm_status === "active_verified"
      ? "bg-[#2eb67d]"
      : status?.llm_status === "fallback_deterministic"
        ? "bg-[#e5a00d]"
        : status?.llm_status === "configured_idle"
          ? "bg-[#4a9eff]"
          : "bg-[#697282]";

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[#0d0f12]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-12 max-w-[1480px] items-center justify-between gap-4 px-4 sm:px-5">
          {/* Brand + Compact Primary Nav */}
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 whitespace-nowrap rounded focus-visible:outline-2"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]">
                <Activity className="h-3.5 w-3.5 text-[#d97724]" />
              </span>
              <span className="font-mono text-[13px] font-semibold text-[#e8ecf1]">
                AFTERSHOCK
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              {primaryLinks.map((item) => {
                const active = isCurrent(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "bg-[var(--bg-elevated)] text-[#e8ecf1] ring-1 ring-inset ring-[var(--border-strong)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[#e8ecf1]"
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                );
              })}

              {/* Grouped Specialists Menu */}
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={agentsMenuOpen}
                  onClick={() => setAgentsMenuOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors ${
                    inAgentWorkspace || agentsMenuOpen
                      ? "bg-[var(--bg-elevated)] text-[#e8ecf1] ring-1 ring-inset ring-[var(--border-strong)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[#e8ecf1]"
                  }`}
                >
                  <span>Workspaces</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform ${
                      agentsMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {agentsMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-[calc(100%+6px)] z-40 w-64 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1 shadow-2xl"
                  >
                    {SPECIALIST_LIST.map((agent) => {
                      const active = pathname.startsWith(agent.route);
                      return (
                        <Link
                          key={agent.id}
                          role="menuitem"
                          href={agent.route}
                          onClick={() => setAgentsMenuOpen(false)}
                          className={`flex items-start gap-2.5 rounded-[5px] px-2.5 py-2 transition-colors ${
                            active
                              ? "bg-[var(--bg-surface)] text-[#e8ecf1]"
                              : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[#e8ecf1]"
                          }`}
                        >
                          <span
                            className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${agent.accentDot}`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-[#e8ecf1]">
                                {agent.name}
                              </span>
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                {agent.number}
                              </span>
                            </div>
                            <div className="truncate text-[11px] text-[var(--text-muted)]">
                              {agent.title}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </nav>
          </div>

          {/* Right Status Readouts & Settings */}
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-3 text-[11px] font-mono tabular-nums lg:flex">
              <span
                title={status?.llm_last_error || status?.groq_text_model || "LLM Status"}
                className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${llmDotClass}`} />
                {llmLabel}
              </span>

              <span className="h-3 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

              <span
                title={status?.hindsight_detail || "Memory Engine"}
                className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    status?.hindsight_connected ? "bg-[#2eb67d]" : "bg-[#697282]"
                  }`}
                />
                {status?.hindsight_connected ? "Hindsight Live" : "SQLite Archive"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Configure Groq & Hindsight"
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[#e8ecf1]"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            <button
              type="button"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] md:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <nav
            aria-label="Mobile"
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 md:hidden"
          >
            <div className="space-y-1">
              {primaryLinks.map((item) => {
                const active = isCurrent(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-xs font-medium ${
                      active
                        ? "bg-[var(--bg-elevated)] text-[#e8ecf1]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                );
              })}

              <div className="pt-2 pb-1 text-[10px] font-mono uppercase text-[var(--text-muted)] px-2.5">
                Specialist Workspaces
              </div>
              {SPECIALIST_LIST.map((agent) => {
                const active = pathname.startsWith(agent.route);
                return (
                  <Link
                    key={agent.id}
                    href={agent.route}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-xs ${
                      active
                        ? "bg-[var(--bg-elevated)] font-medium text-[#e8ecf1]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${agent.accentDot}`} />
                    <span className="font-mono text-[11px]">{agent.name}</span>
                    <span className="text-[11px] text-[var(--text-muted)]">· {agent.title}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}

        {/* Honest Operational Banners */}
        {errorBanner && (
          <div className="border-t border-[var(--status-crit-border)] bg-[var(--status-crit-soft)] px-4 py-1.5 text-xs text-[#f59c9f]">
            <div className="mx-auto flex max-w-[1480px] items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{errorBanner}</span>
            </div>
          </div>
        )}

        {!errorBanner &&
          status?.llm_status === "fallback_deterministic" &&
          status.llm_last_error && (
            <div className="border-t border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] px-4 py-1 text-[11px] text-[#f3c75d]">
              <div className="mx-auto flex max-w-[1480px] items-center gap-2 truncate">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  Deterministic fallback active ({status.groq_text_model}): {status.llm_last_error}
                </span>
              </div>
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

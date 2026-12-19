"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Play, Sparkles } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { SPECIALIST_LIST } from "@/lib/agents";
import { api } from "@/lib/api";
import type { Incident, SimulationState, SystemStatus } from "@/lib/types";

export default function AgentHubPage() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [simulation, setSimulation] = useState<SimulationState | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [startingDemo, setStartingDemo] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [st, sim, incs] = await Promise.all([
        api.getStatus(),
        api.getSimulation(),
        api.listIncidents(),
      ]);
      setStatus(st);
      setSimulation(sim);
      setIncidents(incs);
    } catch {
      // keep hub renderable even if backend is still starting
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const activeIncident = incidents.find((i) => i.status !== "resolved") || incidents[0] || null;

  const getSpecialistStatus = (id: string) => {
    if (id === "investigator") {
      if (activeIncident && activeIncident.status !== "resolved") {
        return `Investigating ${activeIncident.id}`;
      }
      return status?.active_incidents ? `${status.active_incidents} Active` : "Ready for Intake";
    }
    if (id === "memory") {
      const backend = status?.hindsight_connected ? "Hindsight Live" : "SQLite Archive";
      return `${status?.memory_count ?? 0} Memories · ${backend}`;
    }
    if (id === "recovery") {
      if (activeIncident?.status === "awaiting_approval") {
        return "Approval Requested";
      }
      return `Sim Health: ${simulation?.overall_health || "healthy"}`;
    }
    // learning
    return `${status?.resolved_incidents ?? 0} Resolved · Ready`;
  };

  const handleQuickDemo = async () => {
    setStartingDemo(true);
    try {
      await api.simulateScenario("db_pool_exhaustion");
      window.location.href = "/agents/investigator";
    } finally {
      setStartingDemo(false);
    }
  };

  return (
    <div className="cyber-grid-bg min-h-screen bg-[#040711] text-slate-100">
      <AppHeader
        status={status}
        onRefresh={refresh}
        onSaveSettings={async (payload) => {
          await api.updateSettings(payload);
        }}
        onResetDemo={async () => {
          await api.resetDemo();
        }}
      />

      <main className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:py-14">
        {/* Cinematic Hero */}
        <section className="mx-auto max-w-3xl text-center space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-medium text-cyan-200">
            <Sparkles className="h-3.5 w-3.5" />
            Autonomous Multi-Agent Incident Intelligence
          </div>

          <h1 className="bg-gradient-to-b from-white via-slate-100 to-slate-400 bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-5xl">
            Meet Your Autonomous Incident Intelligence Team
          </h1>

          <p className="text-base font-medium text-cyan-200/90 sm:text-lg">
            Four specialized AI minds. One intelligent operational recovery ecosystem.
          </p>

          <p className="mx-auto max-w-2xl text-sm text-slate-400">
            Investigate incidents, recall operational experiences, recover safely, and continuously improve.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={startingDemo}
              onClick={handleQuickDemo}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(37,99,235,0.35)] transition hover:from-blue-500 hover:to-cyan-500 disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {startingDemo ? "Launching Investigation..." : "Simulate Outage & Launch Investigator"}
            </button>

            {activeIncident && (
              <Link
                href="/agents/investigator"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-[#090f1e]/90 px-4 py-2.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:text-white"
              >
                Resume {activeIncident.id} ({activeIncident.status.replace("_", " ")})
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </section>

        {/* Four Large Interactive Robot Cards */}
        <section
          aria-label="Specialized AI Robot Agents"
          className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2"
        >
          {SPECIALIST_LIST.map((agent) => (
            <article
              key={agent.id}
              className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-[#080e1d]/85 p-6 backdrop-blur-md transition duration-300 hover:-translate-y-1 hover:shadow-2xl ${agent.accentBorder}`}
            >
              <div
                className={`pointer-events-none absolute inset-0 bg-gradient-to-br opacity-60 transition duration-300 group-hover:opacity-100 ${agent.accentGlow}`}
              />

              <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start">
                {/* Unique 3D Robot Portrait */}
                <div className="relative h-40 w-40 shrink-0 overflow-hidden rounded-2xl border border-slate-700/70 bg-black shadow-2xl sm:h-44 sm:w-44">
                  <img
                    src={agent.image}
                    alt={`${agent.name} 3D robot specialist`}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>

                <div className="flex-1 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${agent.accentBadge}`}>
                      {agent.number}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/80 px-2.5 py-0.5 text-[11px] text-slate-200">
                      <span className={`h-2 w-2 rounded-full ${agent.accentDot}`} />
                      {getSpecialistStatus(agent.id)}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-xl font-bold tracking-wide text-white">{agent.name}</h2>
                    <p className={`text-xs font-medium ${agent.accentText}`}>{agent.tagline}</p>
                  </div>

                  <ul className="space-y-1.5 text-xs text-slate-300">
                    {agent.responsibilities.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${agent.accentDot}`} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
                <div className="flex flex-wrap gap-1.5">
                  {agent.internalAgents.map((ia) => (
                    <span
                      key={ia}
                      className="rounded border border-slate-800 bg-slate-950/80 px-2 py-0.5 text-[10px] text-slate-400"
                    >
                      {ia}
                    </span>
                  ))}
                </div>

                <Link
                  href={agent.route}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold shadow-lg transition ${agent.accentButton}`}
                >
                  Enter Workspace
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}

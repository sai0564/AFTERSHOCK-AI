"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Brain,
  CheckCircle2,
  Cpu,
  FileSearch,
  Play,
  RotateCw,
  ShieldCheck,
  Terminal,
  Volume2,
  XCircle,
} from "lucide-react";
import type { Incident, SimulationState } from "@/lib/types";
import { MultimodalComposer } from "./MultimodalComposer";

interface Props {
  incidents: Incident[];
  activeIncident: Incident | null;
  simulation: SimulationState | null;
  onSelectIncident: (id: string) => void;
  onRunInvestigation: (id: string) => Promise<void>;
  onApproveRecovery: (id: string, stepId?: string) => Promise<void>;
  onRejectRecovery: (id: string, stepId?: string) => Promise<void>;
  onTestRestart: (id: string) => Promise<void>;
  onSendChat: (id: string, message: string, mode: "text" | "voice") => Promise<void>;
  onUploadEvidence: (
    id: string,
    file: File,
    note: string,
    sourceType: "log" | "screenshot" | "camera",
  ) => Promise<void>;
  onTriggerDemoScenario: (scenarioKey: string, title?: string) => Promise<void>;
  onGeneratePostmortem: (id: string) => Promise<void>;
}

export function InvestigateTab({
  incidents,
  activeIncident,
  simulation,
  onSelectIncident,
  onRunInvestigation,
  onApproveRecovery,
  onRejectRecovery,
  onTestRestart,
  onSendChat,
  onUploadEvidence,
  onTriggerDemoScenario,
  onGeneratePostmortem,
}: Props) {
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Text-to-Speech state (explicitly user controlled; never auto-speaks unless Voice Mode is ON)
  const [voiceModeEnabled, setVoiceModeEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState("");
  const [lastSpokenMsgId, setLastSpokenMsgId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      if (list.length > 0 && !selectedVoiceURI) {
        const en = list.find((v) => v.lang.startsWith("en")) || list[0];
        setSelectedVoiceURI(en.voiceURI);
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [selectedVoiceURI]);

  const speakText = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = speechRate;
    const chosen = voices.find((v) => v.voiceURI === selectedVoiceURI);
    if (chosen) utter.voice = chosen;
    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  // Optional Voice Mode: speak concise summary of newest assistant message
  useEffect(() => {
    if (!voiceModeEnabled || !activeIncident) return;
    const latestAssistant = [...activeIncident.chat_messages].reverse().find((m) => m.role === "assistant");
    if (latestAssistant && latestAssistant.id !== lastSpokenMsgId) {
      setLastSpokenMsgId(latestAssistant.id);
      const concise = latestAssistant.content.split("\n").slice(0, 2).join(" ").slice(0, 260);
      speakText(concise);
    }
  }, [voiceModeEnabled, activeIncident, lastSpokenMsgId]);

  if (!activeIncident) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-10 text-center space-y-4">
        <Bot className="mx-auto h-10 w-10 text-emerald-400" />
        <h2 className="text-lg font-semibold text-slate-100">No Active Incident Selected</h2>
        <p className="mx-auto max-w-lg text-xs text-slate-400">
          Start the primary hackathon demo scenario to watch the 7-agent orchestrator inspect logs, query Hindsight
          memory, warn against ineffective restarts, and wait for human recovery approval.
        </p>
        <button
          type="button"
          onClick={() => onTriggerDemoScenario("db_pool_exhaustion")}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Start DB Connection Pool Exhaustion Demo
        </button>
      </div>
    );
  }

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  const primaryRecovery = activeIncident.recovery_plan[0];

  return (
    <div className="space-y-5">
      {/* Incident Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0b1322] p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select incident"
              value={activeIncident.id}
              onChange={(e) => onSelectIncident(e.target.value)}
              className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs text-teal-300"
            >
              {incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.id} — {inc.title.slice(0, 42)}
                </option>
              ))}
            </select>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                activeIncident.severity === "critical"
                  ? "bg-rose-500/20 text-rose-300"
                  : "bg-amber-500/20 text-amber-300"
              }`}
            >
              {activeIncident.severity}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                activeIncident.status === "resolved"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-teal-500/20 text-teal-300"
              }`}
            >
              {activeIncident.status.replace("_", " ")}
            </span>
          </div>
          <h2 className="text-base font-semibold text-slate-100">{activeIncident.title}</h2>
          <p className="text-xs text-slate-400">{activeIncident.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runAction("investigate", () => onRunInvestigation(activeIncident.id))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <RotateCw className={`h-3.5 w-3.5 ${busyAction === "investigate" ? "animate-spin" : ""}`} />
            Re-run Orchestrator
          </button>

          {activeIncident.status === "resolved" && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runAction("repeat", () =>
                  onTriggerDemoScenario(
                    activeIncident.scenario_key || "db_pool_exhaustion",
                    "Repeat Checkout API DB Pool Saturation (Incident #2)",
                  ),
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-50"
            >
              <Brain className="h-3.5 w-3.5" />
              Trigger 2nd Similar Incident (Test Memory)
            </button>
          )}
        </div>
      </div>

      {/* 7-Agent Orchestrator Pipeline */}
      <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Cpu className="h-4 w-4 text-emerald-400" />
            Multi-Agent Orchestrator Execution
          </div>
          <span className="text-[11px] text-slate-400">
            Parallel Stage: Evidence + Dependency + Hindsight Memory → Root Cause → Recovery → Learning
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {activeIncident.agent_steps.map((step) => (
            <div
              key={step.agent_id}
              className={`rounded-lg border p-2.5 text-xs ${
                step.status === "completed"
                  ? "border-emerald-500/35 bg-emerald-500/5"
                  : step.status === "running"
                    ? "border-teal-400/50 bg-teal-500/10"
                    : "border-slate-800 bg-slate-950/60"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-slate-100 line-clamp-1">{step.agent_name}</span>
                {step.status === "completed" && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1">
                <span className="inline-block rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-teal-300">
                  {step.status === "pending" ? "pending" : step.execution_mode}
                </span>
                {typeof step.output?.llm_error === "string" && step.output.llm_error && (
                  <span
                    title={step.output.llm_error}
                    className="inline-block rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300"
                  >
                    fallback
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-slate-300 line-clamp-3">
                {step.summary || step.role}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Main 12-Col Investigation Workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left/Center 7 Cols: Hindsight Memory + Root Cause Hypotheses + Evidence */}
        <div className="space-y-5 xl:col-span-7">
          {/* Hindsight Operational Memory Panel */}
          <div className="rounded-xl border border-emerald-500/30 bg-[#0b1322] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Brain className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  Hindsight Operational Memory Retrieval
                </h3>
              </div>
              <span className="font-mono text-[11px] text-emerald-300">
                {activeIncident.memory_matches.length} memory match(es)
              </span>
            </div>

            {activeIncident.memory_matches.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">No historical matches retrieved yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {activeIncident.memory_matches.map((m) => (
                  <div key={m.memory_id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[11px] text-teal-400">{m.incident_id || m.memory_id}</span>
                        <h4 className="text-xs font-semibold text-slate-100">{m.incident_title}</h4>
                      </div>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                        {(m.relevance_score * 100).toFixed(0)}% relevance
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{m.summary}</p>
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      {m.failed_actions.map((fa) => (
                        <span
                          key={fa}
                          className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-rose-300"
                        >
                          <AlertTriangle className="h-3 w-3" />
                          Failed / Temporary Fix: {fa}
                        </span>
                      ))}
                      {m.successful_action && (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified Fix: {m.successful_action}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">Why relevant: {m.why_relevant}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Root Cause Hypotheses */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-4">
            <h3 className="text-sm font-semibold text-slate-100">Ranked Root-Cause Hypotheses</h3>
            <div className="mt-3 space-y-3">
              {activeIncident.hypotheses.map((h) => (
                <div key={h.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                        #{h.rank}
                      </span>
                      <span className="text-xs font-semibold text-slate-100">{h.title}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          h.status === "confirmed"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {h.status}
                      </span>
                      <span className="font-mono text-xs text-emerald-300">{(h.confidence * 100).toFixed(0)}%</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300">{h.description}</p>

                  {h.supporting_evidence.length > 0 && (
                    <div className="text-[11px] text-slate-300">
                      <span className="font-semibold text-emerald-300">Supporting evidence:</span>
                      <ul className="mt-1 list-disc pl-4 space-y-0.5">
                        {h.supporting_evidence.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {h.contradicting_evidence.length > 0 && (
                    <div className="text-[11px] text-rose-300">
                      <span className="font-semibold">Contradicting evidence:</span>{" "}
                      {h.contradicting_evidence.join("; ")}
                    </div>
                  )}

                  {h.missing_evidence.length > 0 && (
                    <div className="text-[11px] text-amber-200/90">
                      <span className="font-semibold">Missing evidence / uncertainty:</span>{" "}
                      {h.missing_evidence.join("; ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Evidence & Logs */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <FileSearch className="h-4 w-4 text-teal-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                Multimodal Evidence &amp; Live Simulation Logs
              </h3>
            </div>

            <div className="space-y-2.5">
              {activeIncident.evidence.map((ev) => (
                <div key={ev.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase text-teal-400">
                      {ev.source_type} {ev.filename ? `· ${ev.filename}` : ""}
                    </span>
                    <span className="text-[10px] text-slate-500">{ev.created_at.slice(11, 19)}Z</span>
                  </div>
                  <p className="text-slate-200">{ev.summary}</p>
                  {ev.image_preview_data_url && (
                    <img
                      src={ev.image_preview_data_url}
                      alt={ev.filename || "Incident visual evidence"}
                      className="max-h-40 rounded border border-slate-700 object-contain"
                    />
                  )}
                  {ev.observed_facts.length > 0 && (
                    <ul className="list-disc pl-4 text-[11px] text-slate-300">
                      {ev.observed_facts.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-slate-800 bg-black/50 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <Terminal className="h-3.5 w-3.5" />
                Live Simulation Telemetry Stream
              </div>
              <pre className="max-h-36 overflow-auto font-mono text-[11px] leading-relaxed text-slate-300">
                {(simulation?.recent_logs || []).slice(-8).join("\n")}
              </pre>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Human Approval Gate + Multimodal Agent Chat */}
        <div className="space-y-5 xl:col-span-5">
          {/* Recovery Recommendation & Human Approval */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1322] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-100">Human-Approved Recovery Gate</h3>
              </div>
              {primaryRecovery && (
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                  Risk: {primaryRecovery.risk_level}
                </span>
              )}
            </div>

            {primaryRecovery ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
                  <div className="font-semibold text-slate-100">{primaryRecovery.title}</div>
                  <div className="font-mono text-[11px] text-teal-400">
                    Target: {primaryRecovery.target_service} · Action: {primaryRecovery.action_key}
                  </div>
                  <p className="text-slate-300">{primaryRecovery.description}</p>
                  <div className="text-[11px] text-emerald-300">
                    Expected impact: {primaryRecovery.expected_impact}
                  </div>

                  {primaryRecovery.warnings.length > 0 && (
                    <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                      {primaryRecovery.warnings.map((w, i) => (
                        <div key={i}>⚠ {w}</div>
                      ))}
                    </div>
                  )}

                  {primaryRecovery.verification_steps.length > 0 && (
                    <div className="pt-1 text-[11px] text-slate-300">
                      <span className="font-semibold text-slate-200">Verification checks:</span>
                      <ul className="mt-1 list-disc pl-4 space-y-0.5">
                        {primaryRecovery.verification_steps.map((v, i) => (
                          <li key={i}>{v}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {primaryRecovery.execution_result && (
                    <div className="rounded border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-200">
                      {primaryRecovery.execution_result}
                    </div>
                  )}
                </div>

                {primaryRecovery.approval_status === "pending" && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          runAction("approve", () => onApproveRecovery(activeIncident.id, primaryRecovery.id))
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {busyAction === "approve" ? "Executing..." : "Approve & Execute Simulated Recovery"}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          runAction("reject", () => onRejectRecovery(activeIncident.id, primaryRecovery.id))
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" />
                        Reject
                      </button>
                    </div>

                    {activeIncident.scenario_key === "db_pool_exhaustion" && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => runAction("test_restart", () => onTestRestart(activeIncident.id))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                      >
                        Test Why App Restart Fails (Simulate Temporary Relief Only)
                      </button>
                    )}
                  </div>
                )}

                {activeIncident.status === "resolved" && !activeIncident.postmortem && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => runAction("pm", () => onGeneratePostmortem(activeIncident.id))}
                    className="w-full rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-500"
                  >
                    Generate Postmortem &amp; Retain in Hindsight
                  </button>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-400">Run investigation to generate a safe recovery plan.</div>
            )}
          </div>

          {/* AFTERSHOCK Multimodal Commander Chat */}
          <div className="flex h-[500px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0b1322]">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-100">AFTERSHOCK Multimodal Commander</h3>
              </div>
              <span className="text-[11px] text-slate-400">Text · Voice · Camera · Logs</span>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {activeIncident.chat_messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl border p-3 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "ml-6 border-teal-500/30 bg-teal-500/10 text-slate-100"
                      : "mr-4 border-slate-800 bg-slate-950/80 text-slate-200"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-slate-400">
                    <span>
                      {msg.role === "user" ? `Engineer (${msg.input_mode})` : "AFTERSHOCK Commander"}
                    </span>
                    {msg.role === "assistant" && (
                      <button
                        type="button"
                        onClick={() => speakText(msg.content)}
                        title="Read this response aloud"
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-slate-800"
                      >
                        <Volume2 className="h-3 w-3" />
                        Speak
                      </button>
                    )}
                  </div>
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                  {msg.evidence_notes.length > 0 && (
                    <div className="mt-2 border-t border-slate-800/80 pt-1.5 text-[11px] text-emerald-300/90">
                      {msg.evidence_notes.join(" · ")}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <MultimodalComposer
              voiceModeEnabled={voiceModeEnabled}
              isSpeaking={isSpeaking}
              speechRate={speechRate}
              voices={voices}
              selectedVoiceURI={selectedVoiceURI}
              onToggleVoiceMode={() => {
                if (voiceModeEnabled) stopSpeaking();
                setVoiceModeEnabled((v) => !v);
              }}
              onStopSpeaking={stopSpeaking}
              onChangeSpeechRate={setSpeechRate}
              onChangeVoice={setSelectedVoiceURI}
              onSendMessage={(m, mode) => onSendChat(activeIncident.id, m, mode)}
              onUploadEvidence={(file, note, type) => onUploadEvidence(activeIncident.id, file, note, type)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

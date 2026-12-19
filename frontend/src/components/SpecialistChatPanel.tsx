"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { api } from "@/lib/api";
import type { SpecialistMeta } from "@/lib/agents";
import type { SpecialistChatTurn } from "@/lib/types";
import { MultimodalComposer } from "./MultimodalComposer";

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  inputMode: "text" | "voice";
  usedGroq?: boolean;
  llmError?: string | null;
  groundedIncidentId?: string | null;
  evidenceNotes?: string[];
}

interface Props {
  specialist: SpecialistMeta;
  activeIncidentId: string | null;
  onAfterReply?: () => Promise<void>;
  onUploadEvidence?: (file: File, note: string, sourceType: "log" | "screenshot" | "camera") => Promise<void>;
}

export function SpecialistChatPanel({
  specialist,
  activeIncidentId,
  onAfterReply,
  onUploadEvidence,
}: Props) {
  const storageKey = `aftershock-chat-${specialist.id}`;
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "assistant",
      content: specialist.welcomeMessage,
      inputMode: "text",
    },
  ]);
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // TTS state
  const [voiceModeEnabled, setVoiceModeEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState("");
  const lastSpokenIdRef = useRef<string | null>("welcome");

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatEntry[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, storageKey]);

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

  useEffect(() => {
    if (!voiceModeEnabled) return;
    const latest = [...messages].reverse().find((m) => m.role === "assistant");
    if (latest && latest.id !== lastSpokenIdRef.current) {
      lastSpokenIdRef.current = latest.id;
      speakText(latest.content.slice(0, 260));
    }
  }, [voiceModeEnabled, messages]);

  const sendMessage = async (text: string, mode: "text" | "voice" = "text") => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userEntry: ChatEntry = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      inputMode: mode,
    };

    const history: SpecialistChatTurn[] = messages
      .filter((m) => m.id !== "welcome")
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userEntry]);
    setLoading(true);
    try {
      const res = await api.specialistChat(specialist.id, {
        message: trimmed,
        incident_id: activeIncidentId,
        history,
        input_mode: mode,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.reply,
          inputMode: "text",
          usedGroq: res.used_groq,
          llmError: res.llm_error,
          groundedIncidentId: res.grounded_in_incident_id,
          evidenceNotes: res.evidence_notes,
        },
      ]);
      if (onAfterReply) await onAfterReply();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `Unable to reach specialist backend: ${err instanceof Error ? err.message : "unknown error"}`,
          inputMode: "text",
          usedGroq: false,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const clearConversation = () => {
    stopSpeaking();
    const initial: ChatEntry[] = [
      {
        id: "welcome",
        role: "assistant",
        content: specialist.welcomeMessage,
        inputMode: "text",
      },
    ];
    setMessages(initial);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };

  return (
    <section className="flex h-[680px] flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-[#080e1d]/95 shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <img
            src={specialist.image}
            alt={specialist.name}
            className="h-8 w-8 rounded-lg border border-slate-700 object-cover"
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-bold tracking-wider text-slate-100">{specialist.name} CONSOLE</h2>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${specialist.accentBadge}`}>
                {activeIncidentId ? `Context: ${activeIncidentId}` : "Standby"}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Conversational &amp; evidence-grounded specialist</p>
          </div>
        </div>

        <button
          type="button"
          onClick={clearConversation}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
        >
          <RotateCcw className="h-3 w-3" />
          Clear
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-800/60 bg-slate-950/40 px-4 py-2">
        {specialist.samplePrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => sendMessage(prompt, "text")}
            className="inline-flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-50"
          >
            <Sparkles className="h-2.5 w-2.5 text-cyan-300" />
            {prompt}
          </button>
        ))}
      </div>

      {/* Transcript */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
              msg.role === "user"
                ? "ml-8 border-cyan-500/30 bg-cyan-500/10 text-slate-100"
                : "mr-4 border-slate-800 bg-[#0d162a]/90 text-slate-200"
            }`}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-slate-400">
              <div className="flex items-center gap-2">
                <span>{msg.role === "user" ? `Engineer (${msg.inputMode})` : specialist.name}</span>
                {msg.role === "assistant" && msg.usedGroq !== undefined && (
                  <span
                    title={msg.llmError || undefined}
                    className={`rounded px-1.5 py-0.5 font-mono text-[9px] ${
                      msg.usedGroq
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {msg.usedGroq ? "groq llm" : "deterministic fallback"}
                  </span>
                )}
              </div>

              {msg.role === "assistant" && (
                <button
                  type="button"
                  onClick={() => speakText(msg.content)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-cyan-300 hover:bg-slate-800"
                >
                  <Volume2 className="h-3 w-3" />
                  Speak
                </button>
              )}
            </div>

            <div className="whitespace-pre-wrap">{msg.content}</div>

            {msg.evidenceNotes && msg.evidenceNotes.length > 0 && (
              <div className="mt-2 border-t border-slate-800/70 pt-1.5 text-[10px] text-slate-400">
                {msg.evidenceNotes.join(" · ")}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="mr-8 flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0d162a]/70 px-3.5 py-2.5 text-xs text-slate-300">
            <span className={`h-2 w-2 animate-pulse rounded-full ${specialist.accentDot}`} />
            <span>{specialist.name} is analyzing context via Groq...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <MultimodalComposer
        disabled={loading}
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
        onSendMessage={sendMessage}
        onUploadEvidence={
          onUploadEvidence ||
          (async () => {
            throw new Error("Create or select an incident in Investigator to upload evidence files.");
          })
        }
      />
    </section>
  );
}

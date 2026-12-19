"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Terminal, Volume2 } from "lucide-react";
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
  onUploadEvidence?: (
    file: File,
    note: string,
    sourceType: "log" | "screenshot" | "camera",
  ) => Promise<void>;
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
          content: `Backend request failed: ${err instanceof Error ? err.message : "unknown error"}`,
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
    <section
      aria-label={`${specialist.name} operational console`}
      className="flex h-[calc(100vh-148px)] min-h-[540px] max-h-[780px] flex-col overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <h2 className="truncate font-mono text-[11px] font-semibold text-[#e8ecf1]">
            {specialist.name} CONSOLE
          </h2>
          <span className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
            {activeIncidentId || "NO_CTX"}
          </span>
        </div>

        <button
          type="button"
          onClick={clearConversation}
          title="Clear conversation"
          className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] px-2 text-[10px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[#e8ecf1]"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2">
        {specialist.samplePrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => sendMessage(prompt, "text")}
            className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[#e8ecf1] disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Transcript — flat log-entry styling */}
      <div className="flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`px-3.5 py-3 text-xs leading-relaxed ${
              msg.role === "user"
                ? "bg-[var(--bg-inset)]"
                : "border-l-2 bg-transparent"
            }`}
            style={
              msg.role === "assistant"
                ? { borderLeftColor: specialist.accentHex }
                : undefined
            }
          >
            <div className="mb-1 flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--text-muted)]">
              <div className="flex items-center gap-2">
                <span className={msg.role === "user" ? "text-[#e8ecf1]" : specialist.accentText}>
                  {msg.role === "user" ? `OPERATOR [${msg.inputMode.toUpperCase()}]` : specialist.name}
                </span>
                {msg.role === "assistant" && msg.usedGroq !== undefined && (
                  <span
                    title={msg.llmError || undefined}
                    className={
                      msg.usedGroq ? "text-[#2eb67d]" : "text-[#e5a00d]"
                    }
                  >
                    {msg.usedGroq ? "· groq_llm" : "· fallback"}
                  </span>
                )}
              </div>

              {msg.role === "assistant" && (
                <button
                  type="button"
                  onClick={() => speakText(msg.content)}
                  title="Read response aloud"
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[#e8ecf1]"
                >
                  <Volume2 className="h-3 w-3" />
                  Speak
                </button>
              )}
            </div>

            <div className="whitespace-pre-wrap text-[#dce2ea]">{msg.content}</div>

            {msg.evidenceNotes && msg.evidenceNotes.length > 0 && (
              <div className="mt-2 font-mono text-[10px] text-[var(--text-muted)]">
                Source: {msg.evidenceNotes.join(" · ")}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 px-3.5 py-3 text-xs text-[var(--text-secondary)]">
            <span className={`h-1.5 w-1.5 animate-pulse rounded-full ${specialist.accentDot}`} />
            <span className="font-mono text-[11px]">{specialist.name} querying context...</span>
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
            throw new Error("Open Investigator with an active incident to upload evidence files.");
          })
        }
      />
    </section>
  );
}

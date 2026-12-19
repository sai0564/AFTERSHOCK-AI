"use client";

import { useEffect, useRef, useState } from "react";
import { KeyRound, RotateCcw, X } from "lucide-react";
import type { SystemStatus } from "@/lib/types";

interface Props {
  open: boolean;
  status: SystemStatus | null;
  onClose: () => void;
  onSave: (payload: Record<string, string>) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function SettingsDialog({ open, status, onClose, onSave, onResetDemo }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [groqKey, setGroqKey] = useState("");
  const [textModel, setTextModel] = useState("openai/gpt-oss-120b");
  const [visionModel, setVisionModel] = useState("meta-llama/llama-4-scout-17b-16e-instruct");
  const [hindsightMode, setHindsightMode] = useState("embedded");
  const [hindsightUrl, setHindsightUrl] = useState("http://localhost:8888");
  const [hindsightKey, setHindsightKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      if (status) {
        setTextModel(status.groq_text_model || "openai/gpt-oss-120b");
        setVisionModel(status.groq_vision_model || "meta-llama/llama-4-scout-17b-16e-instruct");
        setHindsightMode(status.hindsight_mode || "embedded");
      }
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, status]);

  const handleClose = () => {
    const dlg = dialogRef.current;
    if (dlg) dlg.returnValue = "";
    setMsg(null);
    onClose();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const payload: Record<string, string> = {
        groq_text_model: textModel,
        groq_vision_model: visionModel,
        hindsight_mode: hindsightMode,
        hindsight_base_url: hindsightUrl,
      };
      if (groqKey.trim()) payload.groq_api_key = groqKey.trim();
      if (hindsightKey.trim()) payload.hindsight_api_key = hindsightKey.trim();
      await onSave(payload);
      setGroqKey("");
      setMsg({ text: "Configuration saved and status refreshed.", isError: false });
    } catch (err) {
      setMsg({
        text: err instanceof Error ? err.message : "Failed to save settings",
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-dialog-title"
      onClose={handleClose}
      className="m-auto w-full max-w-lg rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-0 text-[var(--text-primary)] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#d97724]" />
          <h2 id="settings-dialog-title" className="text-sm font-semibold">
            Provider &amp; Memory Configuration
          </h2>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close settings"
          className="rounded-[4px] p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[#e8ecf1]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-4 p-5 text-xs">
        <div className="border-l-2 border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[var(--text-secondary)]">
          Keys remain in backend process memory or server `.env` only and are never exposed to client code.
        </div>

        <div>
          <label
            className="mb-1 block font-medium text-[var(--text-secondary)]"
            htmlFor="groq-key-input"
          >
            Groq API Key{" "}
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              ({status?.groq_configured ? "configured" : "not set"})
            </span>
          </label>
          <input
            id="groq-key-input"
            type="password"
            autoFocus
            value={groqKey}
            onChange={(e) => setGroqKey(e.target.value)}
            placeholder={status?.groq_configured ? "Leave blank to keep existing key" : "gsk_..."}
            className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[#e8ecf1] placeholder-[var(--text-muted)] focus:border-[var(--accent-amber)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              className="mb-1 block font-medium text-[var(--text-secondary)]"
              htmlFor="groq-text-model"
            >
              Text Model
            </label>
            <input
              id="groq-text-model"
              value={textModel}
              onChange={(e) => setTextModel(e.target.value)}
              className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[#e8ecf1] focus:border-[var(--accent-amber)] focus:outline-none"
            />
          </div>
          <div>
            <label
              className="mb-1 block font-medium text-[var(--text-secondary)]"
              htmlFor="groq-vision-model"
            >
              Vision Model
            </label>
            <input
              id="groq-vision-model"
              value={visionModel}
              onChange={(e) => setVisionModel(e.target.value)}
              className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[#e8ecf1] focus:border-[var(--accent-amber)] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              className="mb-1 block font-medium text-[var(--text-secondary)]"
              htmlFor="hindsight-mode"
            >
              Hindsight Mode
            </label>
            <select
              id="hindsight-mode"
              value={hindsightMode}
              onChange={(e) => setHindsightMode(e.target.value)}
              className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[#e8ecf1] focus:border-[var(--accent-amber)] focus:outline-none"
            >
              <option value="embedded">Embedded (pg0 + hindsight-all)</option>
              <option value="remote">Remote Hindsight API</option>
            </select>
          </div>
          <div>
            <label
              className="mb-1 block font-medium text-[var(--text-secondary)]"
              htmlFor="hindsight-url"
            >
              Hindsight URL
            </label>
            <input
              id="hindsight-url"
              value={hindsightUrl}
              onChange={(e) => setHindsightUrl(e.target.value)}
              className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[#e8ecf1] focus:border-[var(--accent-amber)] focus:outline-none"
            />
          </div>
        </div>

        {hindsightMode === "remote" && (
          <div>
            <label
              className="mb-1 block font-medium text-[var(--text-secondary)]"
              htmlFor="hindsight-key"
            >
              Hindsight API Key
            </label>
            <input
              id="hindsight-key"
              type="password"
              value={hindsightKey}
              onChange={(e) => setHindsightKey(e.target.value)}
              placeholder="Optional for local Docker, required for Cloud"
              className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[#e8ecf1] placeholder-[var(--text-muted)] focus:border-[var(--accent-amber)] focus:outline-none"
            />
          </div>
        )}

        {msg && (
          <div
            className={`rounded-[5px] border px-3 py-2 ${
              msg.isError
                ? "border-[var(--status-crit-border)] bg-[var(--status-crit-soft)] text-[#f59c9f]"
                : "border-[var(--status-ok-border)] bg-[var(--status-ok-soft)] text-[#6fd9aa]"
            }`}
          >
            {msg.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            onClick={async () => {
              await onResetDemo();
              setMsg({ text: "Demo incidents and simulation reset to baseline.", isError: false });
            }}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-medium text-[var(--text-secondary)] hover:text-[#e8ecf1]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-[5px] border border-[var(--border-subtle)] px-3 py-1.5 font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[#e8ecf1]"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-[5px] bg-[#d97724] px-3.5 py-1.5 font-semibold text-[#0d0f12] hover:bg-[#e58530] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Configuration"}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}

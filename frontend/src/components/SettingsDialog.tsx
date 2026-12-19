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
  const [msg, setMsg] = useState<string | null>(null);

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
      setMsg("Runtime settings saved and Hindsight status refreshed.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-dialog-title"
      onClose={handleClose}
      className="m-auto w-full max-w-lg rounded-xl border border-slate-700/80 bg-[#0b1322] p-0 text-slate-100 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-emerald-400" />
          <h1 id="settings-dialog-title" className="text-base font-semibold">
            AI Provider &amp; Hindsight Configuration
          </h1>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close settings"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-4 p-5 text-sm">
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
          Keys stay in backend process memory / `.env` only and are never exposed to client JS.
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="groq-key-input">
            Groq API Key {status?.groq_configured ? "(configured)" : "(not configured)"}
          </label>
          <input
            id="groq-key-input"
            type="password"
            autoFocus
            value={groqKey}
            onChange={(e) => setGroqKey(e.target.value)}
            placeholder={status?.groq_configured ? "Leave blank to keep existing key" : "gsk_..."}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="groq-text-model">
              Groq Text Model
            </label>
            <input
              id="groq-text-model"
              value={textModel}
              onChange={(e) => setTextModel(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="groq-vision-model">
              Groq Vision Model
            </label>
            <input
              id="groq-vision-model"
              value={visionModel}
              onChange={(e) => setVisionModel(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="hindsight-mode">
              Hindsight Mode
            </label>
            <select
              id="hindsight-mode"
              value={hindsightMode}
              onChange={(e) => setHindsightMode(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="embedded">Embedded (Local pg0 + hindsight-all)</option>
              <option value="remote">Remote Hindsight API</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="hindsight-url">
              Hindsight URL (Remote mode)
            </label>
            <input
              id="hindsight-url"
              value={hindsightUrl}
              onChange={(e) => setHindsightUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {hindsightMode === "remote" && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="hindsight-key">
              Hindsight API Key
            </label>
            <input
              id="hindsight-key"
              type="password"
              value={hindsightKey}
              onChange={(e) => setHindsightKey(e.target.value)}
              placeholder="Optional for local Docker, required for Hindsight Cloud"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        )}

        {msg && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {msg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={async () => {
              await onResetDemo();
              setMsg("Demo incidents and simulation reset to baseline.");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo State
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Configuration"}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}

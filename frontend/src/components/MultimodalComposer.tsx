"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface Props {
  disabled?: boolean;
  voiceModeEnabled: boolean;
  isSpeaking: boolean;
  speechRate: number;
  voices: SpeechSynthesisVoice[];
  selectedVoiceURI: string;
  onToggleVoiceMode: () => void;
  onStopSpeaking: () => void;
  onChangeSpeechRate: (rate: number) => void;
  onChangeVoice: (uri: string) => void;
  onSendMessage: (message: string, mode: "text" | "voice") => Promise<void>;
  onUploadEvidence: (
    file: File,
    note: string,
    sourceType: "log" | "screenshot" | "camera",
  ) => Promise<void>;
}

export function MultimodalComposer({
  disabled,
  voiceModeEnabled,
  isSpeaking,
  speechRate,
  voices,
  selectedVoiceURI,
  onToggleVoiceMode,
  onStopSpeaking,
  onChangeSpeechRate,
  onChangeVoice,
  onSendMessage,
  onUploadEvidence,
}: Props) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  // Voice Recognition state
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef("");

  // Camera modal state
  const cameraDialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraNote, setCameraNote] = useState("");

  // File upload input ref
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  const stopCameraTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraTracks();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleSubmitText = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = text.trim();
    if (!cleaned || sending || disabled) return;
    if (cleaned.toLowerCase() === "stop speaking") {
      onStopSpeaking();
      setText("");
      return;
    }
    setSending(true);
    try {
      await onSendMessage(cleaned, "text");
      setText("");
    } finally {
      setSending(false);
    }
  };

  const startVoiceInput = () => {
    setVoiceError(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceError(
        "Web Speech Recognition is unavailable in this browser. Type your command or upload logs.",
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      finalTranscriptRef.current = "";
      setLiveTranscript("");

      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscriptRef.current += `${piece} `;
          } else {
            interim += piece;
          }
        }
        const combined = `${finalTranscriptRef.current}${interim}`.trim();
        setLiveTranscript(combined);
        if (combined.toLowerCase().includes("stop speaking")) {
          onStopSpeaking();
        }
      };

      rec.onerror = (ev) => {
        setVoiceError(`Microphone error: ${ev.error}`);
        setListening(false);
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "Could not start speech recognition");
      setListening(false);
    }
  };

  const stopAndSubmitVoice = async () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
    const spoken = (liveTranscript || finalTranscriptRef.current).trim();
    setLiveTranscript("");
    finalTranscriptRef.current = "";
    if (!spoken) return;
    if (spoken.toLowerCase() === "stop speaking") {
      onStopSpeaking();
      return;
    }
    setSending(true);
    try {
      await onSendMessage(spoken, "voice");
    } finally {
      setSending(false);
    }
  };

  const openCameraModal = async () => {
    setCameraError(null);
    setUploadError(null);
    setCapturedDataUrl(null);
    setCameraNote("");
    setCameraOpen(true);
    cameraDialogRef.current?.showModal();
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera API unavailable in this browser context. Use File Upload instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : "Camera permission denied.");
    }
  };

  const closeCameraModal = () => {
    stopCameraTracks();
    setCameraOpen(false);
    setCapturedDataUrl(null);
    if (cameraDialogRef.current?.open) {
      cameraDialogRef.current.returnValue = "";
      cameraDialogRef.current.close();
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth || 960;
    canvas.height = video.videoHeight || 540;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/png");
    setCapturedDataUrl(url);
    stopCameraTracks();
  };

  const submitCapturedPhoto = async () => {
    if (!capturedDataUrl) return;
    setUploading(true);
    setCameraError(null);
    try {
      const res = await fetch(capturedDataUrl);
      const blob = await res.blob();
      const file = new File([blob], `camera-capture-${Date.now()}.png`, { type: "image/png" });
      await onUploadEvidence(file, cameraNote || "Camera capture of operational evidence", "camera");
      closeCameraModal();
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : "Failed to upload captured evidence");
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const isImage = file.type.startsWith("image/") || /\.(png|jpe?g)$/i.test(file.name);
    setUploading(true);
    setUploadError(null);
    try {
      await onUploadEvidence(
        file,
        isImage ? `Uploaded screenshot: ${file.name}` : `Uploaded log/telemetry file: ${file.name}`,
        isImage ? "screenshot" : "log",
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Evidence upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      {/* TTS Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleVoiceMode}
            title="Toggle automatic spoken summaries"
            className={`inline-flex h-6 items-center gap-1.5 rounded-[4px] border px-2 font-medium transition-colors ${
              voiceModeEnabled
                ? "border-[var(--status-ok-border)] bg-[var(--status-ok-soft)] text-[#6fd9aa]"
                : "border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
            }`}
          >
            {voiceModeEnabled ? (
              <Volume2 className="h-3 w-3" />
            ) : (
              <VolumeX className="h-3 w-3" />
            )}
            Voice {voiceModeEnabled ? "ON" : "OFF"}
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[var(--status-crit-border)] bg-[var(--status-crit-soft)] px-2 font-medium text-[#f59c9f]"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              Stop
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {voices.length > 0 && (
            <select
              aria-label="TTS voice"
              value={selectedVoiceURI}
              onChange={(e) => onChangeVoice(e.target.value)}
              className="h-6 max-w-32 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 text-[10px] text-[var(--text-secondary)]"
            >
              {voices.slice(0, 12).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name.slice(0, 22)}
                </option>
              ))}
            </select>
          )}
          <label className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums">
            <span>{speechRate.toFixed(1)}x</span>
            <input
              type="range"
              min="0.8"
              max="1.5"
              step="0.1"
              value={speechRate}
              onChange={(e) => onChangeSpeechRate(parseFloat(e.target.value))}
              className="w-14 accent-[#d97724]"
              aria-label="Speech speed"
            />
          </label>
        </div>
      </div>

      {/* Live Voice Recording Indicator */}
      {listening && (
        <div className="flex items-center justify-between gap-3 rounded-[5px] border border-[var(--status-crit-border)] bg-[var(--status-crit-soft)] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#e5484d]" />
            <div className="flex h-3.5 items-center gap-0.5" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  style={{ animationDelay: `${i * 0.12}s` }}
                  className="voice-bar h-3 w-0.5 rounded-full bg-[#d97724]"
                />
              ))}
            </div>
            <span className="truncate text-xs text-[#e8ecf1]">
              {liveTranscript || "Listening... speak command"}
            </span>
          </div>
          <button
            type="button"
            onClick={stopAndSubmitVoice}
            className="shrink-0 rounded-[4px] bg-[#e5484d] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#ef5d62]"
          >
            Send
          </button>
        </div>
      )}

      {(voiceError || uploadError) && (
        <div className="rounded-[4px] border border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] px-2.5 py-1.5 text-[11px] text-[#f3c75d]">
          {voiceError || uploadError}
        </div>
      )}

      {/* Composer Row */}
      <form onSubmit={handleSubmitText} className="flex items-center gap-1.5">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={disabled || sending}
          placeholder="Ask about facts, dependencies, memory, or recovery..."
          className="h-8 min-w-0 flex-1 rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 text-xs text-[#e8ecf1] placeholder-[var(--text-muted)] focus:border-[var(--accent-amber)] focus:outline-none"
        />

        <input
          ref={fileInputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.txt,.log,.csv"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || uploading}
          title="Attach log, CSV, or screenshot (PNG/JPG/TXT/LOG/CSV)"
          aria-label="Attach evidence file"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[#e8ecf1] disabled:opacity-50"
        >
          <Paperclip className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={openCameraModal}
          disabled={disabled || uploading}
          title="Capture visual evidence via camera"
          aria-label="Capture camera evidence"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[#e8ecf1] disabled:opacity-50"
        >
          <Camera className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={listening ? stopAndSubmitVoice : startVoiceInput}
          disabled={disabled || sending}
          title={speechSupported ? "Voice input" : "Speech recognition unavailable in this browser"}
          aria-label={listening ? "Stop voice input" : "Start voice input"}
          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border transition-colors disabled:opacity-50 ${
            listening
              ? "border-[#e5484d] bg-[#e5484d] text-white"
              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[#e8ecf1]"
          }`}
        >
          {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        </button>

        <button
          type="submit"
          disabled={disabled || sending || !text.trim()}
          title="Send message"
          className="inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#d97724] px-3 text-xs font-semibold text-[#0d0f12] hover:bg-[#e58530] disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{sending ? "..." : "Send"}</span>
        </button>
      </form>

      {/* Camera Capture Native Dialog */}
      <dialog
        ref={cameraDialogRef}
        aria-labelledby="camera-dialog-title"
        onClose={closeCameraModal}
        className="m-auto w-full max-w-xl rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-0 text-[var(--text-primary)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h2 id="camera-dialog-title" className="text-sm font-semibold">
            Visual Evidence — Camera Capture
          </h2>
          <button
            type="button"
            onClick={closeCameraModal}
            aria-label="Cancel camera"
            className="rounded-[4px] p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[#e8ecf1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <p className="text-xs text-[var(--text-secondary)]">
            Capture a server screen, dashboard, or alert panel. Visual evidence supports investigation only and never triggers recovery.
          </p>

          {cameraError ? (
            <div className="rounded-[5px] border border-[var(--status-warn-border)] bg-[var(--status-warn-soft)] p-3 text-xs text-[#f3c75d]">
              {cameraError}
            </div>
          ) : capturedDataUrl ? (
            <img
              src={capturedDataUrl}
              alt="Captured visual evidence preview"
              className="max-h-72 w-full rounded-[5px] border border-[var(--border-strong)] bg-black object-contain"
            />
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="max-h-72 w-full rounded-[5px] border border-[var(--border-strong)] bg-black object-contain"
            />
          )}

          <canvas ref={canvasRef} className="hidden" />

          {capturedDataUrl && (
            <input
              type="text"
              value={cameraNote}
              onChange={(e) => setCameraNote(e.target.value)}
              placeholder="Optional note (e.g. Postgres Grafana pool graph)"
              className="w-full rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[#e8ecf1]"
            />
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeCameraModal}
              className="rounded-[5px] border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[#e8ecf1]"
            >
              Cancel
            </button>
            {!capturedDataUrl && cameraOpen && !cameraError && (
              <button
                type="button"
                onClick={capturePhoto}
                className="rounded-[5px] bg-[#d97724] px-3.5 py-1.5 text-xs font-semibold text-[#0d0f12] hover:bg-[#e58530]"
              >
                Capture Photo
              </button>
            )}
            {capturedDataUrl && (
              <>
                <button
                  type="button"
                  onClick={openCameraModal}
                  className="rounded-[5px] border border-[var(--border-strong)] px-3 py-1.5 text-xs text-[#e8ecf1] hover:bg-[var(--bg-hover)]"
                >
                  Retake
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={submitCapturedPhoto}
                  className="rounded-[5px] bg-[#2eb67d] px-3.5 py-1.5 text-xs font-semibold text-[#0d0f12] hover:bg-[#38c78c] disabled:opacity-50"
                >
                  {uploading ? "Analyzing..." : "Submit Evidence"}
                </button>
              </>
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
}

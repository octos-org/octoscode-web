import { useEffect, useRef, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import { micRecordingErrorMessage } from "./mic-recording-error.ts";
import styles from "./ComposerInput.module.css";

export interface VoiceInputBarProps {
  language: "en" | "zh";
  disabled: boolean;
  onTranscribe: (
    audio: Blob,
    filename: string,
    language: string,
  ) => Promise<string>;
  onTranscript: (text: string) => void;
}

function MicGlyph() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" x2="12" y1="19" y2="22" />
    </svg>
  );
}

function AudioClipGlyph() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 10v3" />
      <path d="M6 6v11" />
      <path d="M10 3v18" />
      <path d="M14 8v7" />
      <path d="M18 5v13" />
      <path d="M22 10v3" />
    </svg>
  );
}

/**
 * Server-backed ASR voice input bar inside ComposerInput (lazy chunk).
 * Records via browser MediaRecorder or accepts an audio clip, then transcribes
 * through Octos `/api/audio/transcriptions` (910B2 Qwen3-ASR).
 */
export function VoiceInputBar({
  language,
  disabled,
  onTranscribe,
  onTranscript,
}: VoiceInputBarProps) {
  const t = useUiText();
  const [phase, setPhase] = useState<"idle" | "recording" | "transcribing">(
    "idle",
  );
  const [elapsedSec, setElapsedSec] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const unmountedRef = useRef(false);

  useEffect(() => {
    if (phase !== "recording") return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        try {
          if (recorder.state !== "inactive") recorder.stop();
        } catch {
          // ignore cleanup error
        }
        recorderRef.current = null;
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  const asrLang = language === "zh" ? "Chinese" : "English";

  async function runTranscribe(blob: Blob, filename: string) {
    setPhase("transcribing");
    setStatusError(null);
    try {
      const text = (await onTranscribe(blob, filename, asrLang)).trim();
      if (unmountedRef.current) return;
      if (text) {
        onTranscript(text);
      } else {
        setStatusError(t("No speech was recognized. Try again."));
      }
    } catch (error) {
      if (unmountedRef.current) return;
      setStatusError(
        error instanceof Error
          ? error.message
          : t("Voice transcription failed"),
      );
    } finally {
      if (!unmountedRef.current) {
        setPhase("idle");
        setElapsedSec(0);
      }
    }
  }

  async function toggleRecord() {
    if (phase === "recording") {
      recorderRef.current?.stop();
      return;
    }
    if (phase !== "idle" || disabled) return;
    setStatusError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setStatusError(
        t(
          "Browser microphone recording is unavailable; upload an audio clip instead.",
        ),
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        const type = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (blob.size > 0) {
          const ext = type.includes("mp4") ? "m4a" : "webm";
          void runTranscribe(blob, `voice-${Date.now()}.${ext}`);
        } else {
          setPhase("idle");
        }
      };
      recorderRef.current = recorder;
      setElapsedSec(0);
      setPhase("recording");
      recorder.start();
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      setPhase("idle");
      setStatusError(micRecordingErrorMessage(error, t));
    }
  }

  const mm = String(Math.floor(elapsedSec / 60)).padStart(1, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className={styles.asrBar}>
      <button
        type="button"
        className={
          phase === "recording"
            ? `${styles.asrBtn} ${styles.asrBtnActive}`
            : phase === "transcribing"
              ? styles.asrBtn
              : `${styles.asrBtn} ${styles.asrIconBtn}`
        }
        disabled={disabled || phase === "transcribing"}
        aria-pressed={phase === "recording"}
        aria-label={
          phase === "recording"
            ? t("Stop recording and transcribe")
            : t("Voice input (ASR)")
        }
        data-tip={
          phase === "recording"
            ? t("Stop recording and transcribe")
            : t("Voice input (ASR)")
        }
        data-tip-side="top"
        onClick={() => void toggleRecord()}
      >
        <MicGlyph />
        {phase === "recording" ? (
          <span>
            {mm}:{ss}
          </span>
        ) : phase === "transcribing" ? (
          <span>{t("Transcribing…")}</span>
        ) : null}
      </button>
      <input
        ref={fileInputRef}
        type="file"
        hidden
        accept=".wav,.mp3,.m4a,.ogg,.webm,.flac,audio/*"
        aria-label={t("Transcribe audio clip")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void runTranscribe(file, file.name);
        }}
      />
      <button
        type="button"
        className={`${styles.asrUploadBtn} ${styles.asrIconBtn}`}
        disabled={disabled || phase !== "idle"}
        aria-label={t("Transcribe an audio file into the prompt")}
        data-tip={t("Transcribe an audio file into the prompt")}
        data-tip-side="top"
        onClick={() => fileInputRef.current?.click()}
      >
        <AudioClipGlyph />
      </button>
      {statusError ? (
        <span className={styles.asrError} role="status">
          {statusError}
        </span>
      ) : null}
    </div>
  );
}

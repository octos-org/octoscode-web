import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { OctosUiClient } from "@octos-org/octospace-client/protocol";
import type { VoiceRecord } from "@octos-org/octospace-client/media-proxy";
import { BookOpenIcon, CheckIcon } from "../../ui/Icon.tsx";
import { useOutsideDismiss } from "../product-controls/SessionControlBar.tsx";
import type { LipSyncViseme } from "./aec3-audio.ts";
import { VoiceCall, type CallSettings } from "./voice-call.ts";
import {
  VOICE_PERSONAS,
  VoiceAvatar,
  parseVoiceAvatarPersona,
  type VoiceAvatarPersona,
  type VoiceAvatarState,
} from "./VoiceAvatar.tsx";
import { VoiceWaveform } from "./VoiceWaveform.tsx";
import styles from "./VoiceCallView.module.css";

const PERSONA_STORAGE_KEY = "octospace.voice.persona";

type VoiceHeaderMenu = "persona" | "voice" | "audio" | null;

function readStoredPersona(): VoiceAvatarPersona {
  try {
    return (
      parseVoiceAvatarPersona(
        window.localStorage.getItem(PERSONA_STORAGE_KEY),
      ) ?? "nangong"
    );
  } catch {
    return "nangong";
  }
}

export interface VoiceCallViewProps {
  client: OctosUiClient;
  workspaceRoot?: string | undefined;
  activeSessionId?: string | null | undefined;
  language: "en" | "zh";
  initialVoice?: string | undefined;
  initialSpeechLang?: "zh" | "en" | "auto" | undefined;
  initialWebSearch?: boolean | undefined;
  initialPersona?: VoiceAvatarPersona | undefined;
  autoStart?: boolean | undefined;
  standalone?: boolean | undefined;
  onExitStandalone?: (() => void) | undefined;
  onCallActiveChange?: (active: boolean) => void;
  onOpenNotebookSession?: (sessionId: string, workspaceRoot?: string) => void;
}

interface VoiceTurnItem {
  id: string;
  role: "user" | "assistant";
  text: string;
  timeLabel: string;
  tools?: string[];
  interrupted?: boolean;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function shortTimeLabel(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

function PhoneGlyph() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function HangupGlyph() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
      <line x1="22" y1="2" x2="2" y2="22" />
    </svg>
  );
}

function MicGlyph({ muted }: { muted: boolean }) {
  return muted ? (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="2" y1="2" x2="22" y2="22" />
      <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
      <path d="M5 10v2a7 7 0 0 0 12 5" />
      <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
      <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  ) : (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function InterruptGlyph() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

function KeyboardGlyph() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="20" height="14" x="2" y="5" rx="2" />
      <path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M8 13h8" />
    </svg>
  );
}

function TranscriptGlyph() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function PopOutGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function WorkspaceGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M9 3v18" />
    </svg>
  );
}

function GlobeGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

function VoiceToneGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11 5 6 9H2v6h4l5 4V5Z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

function TuneGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="4" x2="20" y1="7" y2="7" />
      <line x1="4" x2="20" y1="17" y2="17" />
      <circle cx="9" cy="7" r="2.2" />
      <circle cx="15" cy="17" r="2.2" />
    </svg>
  );
}

function formatVoiceToolLabel(name: string, zh: boolean): string {
  const lower = name.toLowerCase();
  if (lower.includes("web_search") || lower.includes("deep_search")) {
    return zh ? "正在联网搜索…" : "Searching the web…";
  }
  if (lower.includes("web_fetch")) {
    return zh ? "正在读取网页…" : "Reading webpage…";
  }
  return zh ? `正在调用工具：${name}…` : `Running tool: ${name}…`;
}

/**
 * Full-screen immersive ChatGPT Talk / Doubao-style real-time voice call view:
 * - Pure-Rust WebRTC M145 WASM AEC3 inside AudioWorklet (supports speakerphone barge-in)
 * - Virtual Avatar with real-time 6-viseme lip-sync driven by actual speaker PCM
 * - Procedural pentatonic "ding-dong" thinking chimes & call micro-SFX
 * - Multi-layer animated Aurora Mesh gradient backdrop
 * - Automatic real-time Notebook note sync after every turn
 */
export function VoiceCallView({
  client,
  workspaceRoot,
  activeSessionId,
  language,
  initialVoice,
  initialSpeechLang,
  initialWebSearch,
  initialPersona,
  autoStart = false,
  standalone = false,
  onExitStandalone,
  onCallActiveChange,
  onOpenNotebookSession,
}: VoiceCallViewProps) {
  const zh = language === "zh";

  const [avatarState, setAvatarState] = useState<VoiceAvatarState>("idle");
  const callActive = avatarState !== "idle";
  const [persona, setPersona] = useState<VoiceAvatarPersona>(
    () => initialPersona ?? readStoredPersona(),
  );
  const selectPersona = useCallback((next: VoiceAvatarPersona) => {
    setPersona(next);
    try {
      window.localStorage.setItem(PERSONA_STORAGE_KEY, next);
    } catch {
      // ignore storage quota errors
    }
  }, []);
  const activePersonaMeta = useMemo(
    () => VOICE_PERSONAS.find((p) => p.id === persona) ?? VOICE_PERSONAS[0]!,
    [persona],
  );
  const [viseme, setViseme] = useState<LipSyncViseme>(0);
  const [micLevel, setMicLevel] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [waveBars, setWaveBars] = useState<number[]>(() =>
    Array.from({ length: 28 }, () => 0),
  );
  const [muted, setMuted] = useState(false);
  const [webSearchEnabled, setWebSearchEnabled] = useState(
    initialWebSearch ?? true,
  );
  const [chimesEnabled, setChimesEnabled] = useState(true);
  const [autoBargeIn, setAutoBargeIn] = useState(true);
  const [showTextBar, setShowTextBar] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [callSeconds, setCallSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Voice & language selection (default "auto" supports seamless Chinese/English speech)
  const [voices, setVoices] = useState<VoiceRecord[]>([]);
  const [selectedVoice, setSelectedVoice] = useState(initialVoice || "vivian");
  const [speechLang, setSpeechLang] = useState<"zh" | "en" | "auto">(
    initialSpeechLang ?? "auto",
  );

  // Captions, tools, AEC3 telemetry and archive acknowledgments.
  const [liveUserLine, setLiveUserLine] = useState("");
  const [liveAssistantLine, setLiveAssistantLine] = useState("");
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [aecDelayMs, setAecDelayMs] = useState<number | null>(null);
  const [aecErleDb, setAecErleDb] = useState<number | null>(null);
  const [turns, setTurns] = useState<VoiceTurnItem[]>([]);
  const [boundSessionId, setBoundSessionId] = useState<string | null>(null);
  const [boundWorkspaceRoot, setBoundWorkspaceRoot] = useState<string | null>(
    null,
  );
  const [savedTurnCount, setSavedTurnCount] = useState(0);
  const [openMenu, setOpenMenu] = useState<VoiceHeaderMenu>(null);
  const menuBarRef = useRef<HTMLDivElement>(null);

  useOutsideDismiss(openMenu !== null, menuBarRef, () => setOpenMenu(null));
  useEffect(() => {
    if (!openMenu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpenMenu(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [openMenu]);

  const callRef = useRef<VoiceCall | null>(null);
  const autoStartedRef = useRef(false);

  const selectedVoiceLabel = useMemo(
    () => voices.find((v) => v.id === selectedVoice)?.name ?? selectedVoice,
    [voices, selectedVoice],
  );

  const { builtinVoices, clonedVoices } = useMemo(() => {
    const preferredOrder = ["vivian", "serena"];
    const builtin = voices
      .filter((v) => v.builtin)
      .sort((a, b) => {
        const ia = preferredOrder.indexOf(a.id.toLowerCase());
        const ib = preferredOrder.indexOf(b.id.toLowerCase());
        if (ia !== -1 || ib !== -1) {
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        }
        return a.name.localeCompare(b.name);
      });
    const cloned = voices.filter((v) => !v.builtin);
    return { builtinVoices: builtin, clonedVoices: cloned };
  }, [voices]);

  useEffect(() => {
    let active = true;
    void client
      .mediaProxyCommands()
      .then((api) => api.listVoices())
      .then((list) => {
        if (!active || list.length === 0) return;
        setVoices(list);
        if (initialVoice && list.some((v) => v.id === initialVoice)) {
          setSelectedVoice(initialVoice);
          return;
        }
        const preferred =
          list.find((v) => v.builtin && v.id.toLowerCase() === "vivian") ??
          list.find((v) => v.builtin && v.id.toLowerCase() === "serena") ??
          list.find((v) => v.builtin) ??
          list[0]!;
        setSelectedVoice(preferred.id);
      })
      .catch(() => {
        // Keep default built-in voice if voice list fails
      });
    return () => {
      active = false;
    };
  }, [client, initialVoice]);

  useEffect(() => {
    onCallActiveChange?.(callActive);
  }, [callActive, onCallActiveChange]);

  useEffect(() => {
    if (!callActive) {
      setCallSeconds(0);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      setCallSeconds(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callActive]);

  const settings = useMemo<CallSettings>(
    () => ({
      voice: selectedVoice,
      language: speechLang,
      webSearch: webSearchEnabled,
      autoBargeIn,
      chimes: chimesEnabled,
      muted,
    }),
    [
      selectedVoice,
      speechLang,
      webSearchEnabled,
      autoBargeIn,
      chimesEnabled,
      muted,
    ],
  );

  useEffect(() => {
    callRef.current?.update(settings);
  }, [settings]);

  const finishCall = useCallback((message?: string) => {
    callRef.current = null;
    setAvatarState("idle");
    setViseme(0);
    setMicLevel(0);
    setWaveBars(Array.from({ length: 28 }, () => 0));
    setAecDelayMs(null);
    setAecErleDb(null);
    setActiveTool(null);
    if (message) setError(message);
  }, []);

  const endCall = useCallback(() => {
    callRef.current?.stop(true);
    finishCall();
  }, [finishCall]);

  // A settings change should never tear down a call. Scope changes remount
  // this view, which also disposes a microphone acquisition still in flight.
  useEffect(
    () => () => {
      callRef.current?.stop();
      callRef.current = null;
    },
    [],
  );

  useEffect(() => () => onCallActiveChange?.(false), [onCallActiveChange]);

  const startCall = useCallback(() => {
    if (callRef.current) return;
    const addTurn = (item: Omit<VoiceTurnItem, "id" | "timeLabel">) => {
      const timeLabel = shortTimeLabel();
      setTurns((prev) => [
        ...prev,
        { ...item, timeLabel, id: String(prev.length) },
      ]);
    };
    const call = new VoiceCall(settings, {
      phase: setAvatarState,
      ready(sessionId, root) {
        setBoundSessionId(sessionId);
        setBoundWorkspaceRoot(root ?? null);
      },
      user(text) {
        setLiveUserLine(text);
        addTurn({ role: "user", text });
      },
      caption: setLiveAssistantLine,
      reply(text, tools, interrupted) {
        addTurn({ role: "assistant", text, tools, interrupted });
      },
      tool: setActiveTool,
      archived: (count) => setSavedTurnCount((saved) => saved + count),
      archiveError: (message) =>
        setError(
          zh ? `笔记保存失败 · ${message}` : `Could not save note · ${message}`,
        ),
      error: setError,
      ended: finishCall,
      meter(viseme, level, wave, frame) {
        setViseme(viseme);
        setWaveBars(wave);
        setMicLevel(level);
        if (frame.delayMs !== undefined && frame.delayMs >= 0)
          setAecDelayMs(frame.delayMs);
        if (frame.erleDb !== undefined) setAecErleDb(frame.erleDb);
      },
    });
    callRef.current = call;
    setError(null);
    setAvatarState("connecting");
    setLiveUserLine("");
    setLiveAssistantLine("");
    setActiveTool(null);
    setSavedTurnCount(0);
    setTurns([]);
    void call.start(client, workspaceRoot, activeSessionId);
  }, [activeSessionId, client, finishCall, settings, workspaceRoot, zh]);

  useEffect(() => {
    if (!autoStart || autoStartedRef.current) return;
    // Avoid acquiring a microphone for a discarded StrictMode mount.
    const task = window.setTimeout(() => {
      autoStartedRef.current = true;
      startCall();
    }, 0);
    return () => window.clearTimeout(task);
  }, [autoStart, startCall]);

  const handlePopOutWindow = useCallback(() => {
    const wasActive = callActive;
    const sid = boundSessionId;
    const wsRoot = boundWorkspaceRoot || workspaceRoot || null;
    const url = new URL(window.location.href);
    url.searchParams.set("view", "voice");
    url.searchParams.set("voice", selectedVoice);
    url.searchParams.set("lang", speechLang);
    url.searchParams.set("web", webSearchEnabled ? "1" : "0");
    url.searchParams.set("persona", persona);
    if (sid) url.searchParams.set("session", sid);
    else url.searchParams.delete("session");
    if (wsRoot) url.searchParams.set("ws", wsRoot);
    else url.searchParams.delete("ws");
    if (wasActive) url.searchParams.set("autostart", "1");
    else url.searchParams.delete("autostart");

    const popup = window.open(
      url.href,
      "octo-live-voice-window",
      "popup=yes,width=440,height=780,resizable=yes,scrollbars=no",
    );
    if (!popup) {
      setError(
        zh
          ? "浏览器拦截了弹窗，请允许本站弹出独立通话窗口。"
          : "Popup blocked by browser — allow popups for this site to open a standalone call window.",
      );
    } else {
      if (wasActive) endCall();
      popup.focus();
    }
  }, [
    boundSessionId,
    boundWorkspaceRoot,
    callActive,
    endCall,
    persona,
    selectedVoice,
    speechLang,
    webSearchEnabled,
    workspaceRoot,
    zh,
  ]);

  function handleTextSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = textInput.trim();
    if (trimmed && callRef.current?.submit(trimmed)) setTextInput("");
  }

  const stateHeadline = useMemo(() => {
    if (avatarState === "idle") {
      return zh
        ? "点击下方绿色通话键，开启全双工实时语音"
        : "Tap the call button to start a full-duplex voice call";
    }
    if (avatarState === "connecting") {
      return zh
        ? "正在加载纯 Rust WASM AEC3 引擎…"
        : "Loading WASM AEC3 engine…";
    }
    if (avatarState === "transcribing") {
      return zh ? "正在听写你的语音…" : "Transcribing speech…";
    }
    if (avatarState === "thinking") {
      return zh ? "思考中…" : "Thinking…";
    }
    if (avatarState === "speaking") {
      return autoBargeIn
        ? zh
          ? "Octo 正在回复 · 随时可直接开口打断"
          : "Octo is speaking · Just speak anytime to interrupt"
        : zh
          ? "Octo 正在回复…"
          : "Octo is speaking…";
    }
    if (avatarState === "interrupted") {
      return zh ? "已打断，请继续说…" : "Interrupted — listening…";
    }
    return muted
      ? zh
        ? "麦克风已静音"
        : "Microphone muted"
      : zh
        ? "正在聆听，请直接说话…"
        : "Listening — go ahead and speak…";
  }, [avatarState, autoBargeIn, muted, zh]);

  const notebookSessionTarget = boundSessionId;
  const speechLangLabel =
    speechLang === "zh"
      ? zh
        ? "中文"
        : "Chinese"
      : speechLang === "en"
        ? "English"
        : zh
          ? "自动"
          : "Auto";
  const aecTelemetryText =
    aecDelayMs !== null
      ? `WASM AEC3 · ${aecDelayMs}ms${aecErleDb !== null ? ` · ${aecErleDb.toFixed(0)}dB` : ""}`
      : zh
        ? "纯 Rust WASM AEC3 已就绪"
        : "Pure-Rust WASM AEC3 Ready";
  const notebookTip =
    savedTurnCount > 0
      ? zh
        ? `已归档 ${savedTurnCount} 条消息 · 打开语音笔记`
        : `${savedTurnCount} messages archived · Open voice notes`
      : notebookSessionTarget && onOpenNotebookSession
        ? zh
          ? "打开当前工作区的语音笔记"
          : "Open this workspace’s voice notes"
        : zh
          ? "通话会保存在当前工作区的语音笔记中"
          : "Calls are saved in this workspace’s voice notes";

  return (
    <section
      className={styles.root}
      data-voice-call="root"
      data-call-state={avatarState}
    >
      <div className={styles.auroraLayer} aria-hidden="true" />

      {/* Ultra-Clean Icon-Only Glass Header Bar with Click-to-Open Popovers */}
      <header className={styles.topBar}>
        <div className={styles.topLeft}>
          <span
            className={styles.brandPill}
            data-tip={aecTelemetryText}
            data-tip-side="bottom"
            data-voice-aec-pill="true"
          >
            <span
              className={`${styles.liveDot} ${callActive ? styles.liveDotActive : ""}`}
            />
            <span>{zh ? "Octo 语音" : "Octo Voice"}</span>
            {callActive ? (
              <span className={styles.timerInline}>
                {formatClock(callSeconds)}
              </span>
            ) : null}
          </span>
        </div>

        <div className={styles.topRight} ref={menuBarRef}>
          {/* 1. Virtual Persona Picker Icon + Floating Character Gallery */}
          <div className={styles.menuAnchor}>
            <button
              type="button"
              className={`${styles.iconCircleBtn} ${styles.personaIconBtn} ${openMenu === "persona" ? styles.iconCircleBtnActive : ""}`}
              data-voice-menu="persona"
              aria-haspopup="menu"
              aria-expanded={openMenu === "persona"}
              aria-label={
                zh
                  ? `切换虚拟人 · ${activePersonaMeta.nameZh}`
                  : `Avatar · ${activePersonaMeta.nameEn}`
              }
              data-tip={
                zh
                  ? `形象：${activePersonaMeta.nameZh}（点击切换）`
                  : `Avatar: ${activePersonaMeta.nameEn}`
              }
              data-tip-side="bottom"
              onClick={() =>
                setOpenMenu((cur) => (cur === "persona" ? null : "persona"))
              }
            >
              {activePersonaMeta.restUrl ? (
                <img
                  className={styles.personaIconImg}
                  src={activePersonaMeta.restUrl}
                  alt=""
                  decoding="async"
                  draggable={false}
                />
              ) : (
                <span className={styles.personaOrbMini} aria-hidden="true" />
              )}
            </button>

            {openMenu === "persona" ? (
              <div
                className={`${styles.glassPopover} ${styles.personaPopover}`}
                role="menu"
                aria-label={zh ? "选择虚拟人形象" : "Choose companion avatar"}
                data-voice-persona-popover="true"
              >
                <div className={styles.popoverTitle}>
                  {zh ? "虚拟人形象" : "Companion Avatar"}
                </div>
                <div className={styles.personaGrid}>
                  {VOICE_PERSONAS.map((item) => {
                    const active = item.id === persona;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        data-persona-id={item.id}
                        className={`${styles.personaCard} ${active ? styles.personaCardActive : ""}`}
                        onClick={() => {
                          selectPersona(item.id);
                          setOpenMenu(null);
                        }}
                      >
                        {item.restUrl ? (
                          <img
                            className={styles.personaCardImg}
                            src={item.restUrl}
                            alt=""
                            decoding="async"
                            draggable={false}
                          />
                        ) : (
                          <span
                            className={styles.personaOrbCard}
                            aria-hidden="true"
                          />
                        )}
                        <span className={styles.personaCardName}>
                          {zh ? item.nameZh : item.nameEn}
                        </span>
                        <span className={styles.personaCardTitle}>
                          {zh ? item.titleZh : item.titleEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          {/* 2. Voice & Language Picker Icon + Floating Popover */}
          <div className={styles.menuAnchor}>
            <button
              type="button"
              className={`${styles.iconCircleBtn} ${openMenu === "voice" ? styles.iconCircleBtnActive : ""}`}
              data-voice-menu="voice"
              aria-haspopup="menu"
              aria-expanded={openMenu === "voice"}
              aria-label={
                zh
                  ? `音色与语言：${selectedVoiceLabel} · ${speechLangLabel}`
                  : `Voice & Language: ${selectedVoiceLabel} · ${speechLangLabel}`
              }
              data-tip={
                zh
                  ? `音色：${selectedVoiceLabel} · 语言：${speechLangLabel}`
                  : `Voice: ${selectedVoiceLabel} · Lang: ${speechLangLabel}`
              }
              data-tip-side="bottom"
              onClick={() =>
                setOpenMenu((cur) => (cur === "voice" ? null : "voice"))
              }
            >
              <VoiceToneGlyph />
            </button>

            {openMenu === "voice" ? (
              <div
                className={`${styles.glassPopover} ${styles.voicePopover}`}
                role="menu"
                aria-label={zh ? "播报音色与语言" : "Voice & Language"}
                data-voice-picker-popover="true"
              >
                <div className={styles.popoverTitle}>
                  {zh ? "识别语言" : "Speech Language"}
                </div>
                <div className={styles.langSegment}>
                  {(
                    [
                      ["auto", zh ? "自动" : "Auto"],
                      ["zh", zh ? "中文" : "Chinese"],
                      ["en", "English"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      role="menuitemradio"
                      aria-checked={speechLang === val}
                      className={`${styles.langSegBtn} ${speechLang === val ? styles.langSegBtnActive : ""}`}
                      onClick={() => setSpeechLang(val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className={styles.popoverTitle}>
                  {zh ? "播报音色" : "Speaker Voice"}
                </div>
                <div className={styles.voiceList}>
                  {voices.length === 0 ? (
                    (["vivian", "serena"] as const).map((vid) => (
                      <button
                        key={vid}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selectedVoice === vid}
                        className={`${styles.voiceOption} ${selectedVoice === vid ? styles.voiceOptionActive : ""}`}
                        onClick={() => {
                          setSelectedVoice(vid);
                          setOpenMenu(null);
                        }}
                      >
                        <span>{vid === "vivian" ? "Vivian" : "Serena"}</span>
                        {selectedVoice === vid ? <CheckIcon size={14} /> : null}
                      </button>
                    ))
                  ) : (
                    <>
                      {builtinVoices.length > 0 ? (
                        <div className={styles.voiceGroupLabel}>
                          {zh ? "内置音色" : "Built-in"}
                        </div>
                      ) : null}
                      {builtinVoices.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selectedVoice === v.id}
                          className={`${styles.voiceOption} ${selectedVoice === v.id ? styles.voiceOptionActive : ""}`}
                          onClick={() => {
                            setSelectedVoice(v.id);
                            setOpenMenu(null);
                          }}
                        >
                          <span className={styles.voiceOptionName}>
                            {v.name}
                            <small>{v.lang}</small>
                          </span>
                          {selectedVoice === v.id ? (
                            <CheckIcon size={14} />
                          ) : null}
                        </button>
                      ))}
                      {clonedVoices.length > 0 ? (
                        <div className={styles.voiceGroupLabel}>
                          {zh ? "克隆音色库" : "Cloned"}
                        </div>
                      ) : null}
                      {clonedVoices.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selectedVoice === v.id}
                          className={`${styles.voiceOption} ${selectedVoice === v.id ? styles.voiceOptionActive : ""}`}
                          onClick={() => {
                            setSelectedVoice(v.id);
                            setOpenMenu(null);
                          }}
                        >
                          <span className={styles.voiceOptionName}>
                            {v.name}
                            <small>{zh ? "克隆" : "Clone"}</small>
                          </span>
                          {selectedVoice === v.id ? (
                            <CheckIcon size={14} />
                          ) : null}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>
            ) : null}
          </div>

          {/* 3. Web Search 1-Click Toggle Icon */}
          <button
            type="button"
            className={`${styles.iconCircleBtn} ${webSearchEnabled ? styles.iconCircleBtnActive : ""}`}
            data-voice-web-toggle="true"
            aria-pressed={webSearchEnabled}
            aria-label={
              webSearchEnabled
                ? zh
                  ? "联网搜索：已开启"
                  : "Web Search: On"
                : zh
                  ? "联网搜索：已关闭"
                  : "Web Search: Off"
            }
            data-tip={
              webSearchEnabled
                ? zh
                  ? "联网搜索：已开启（点击关闭）"
                  : "Web Search: On (click to turn off)"
                : zh
                  ? "联网搜索：已关闭（点击开启）"
                  : "Web Search: Off (click to turn on)"
            }
            data-tip-side="bottom"
            onClick={() => setWebSearchEnabled((v) => !v)}
          >
            <GlobeGlyph />
          </button>

          {/* 4. Call Audio Settings (Chimes + Speakerphone Barge-in + AEC3) */}
          <div className={styles.menuAnchor}>
            <button
              type="button"
              className={`${styles.iconCircleBtn} ${openMenu === "audio" ? styles.iconCircleBtnActive : ""}`}
              data-voice-menu="audio"
              aria-haspopup="menu"
              aria-expanded={openMenu === "audio"}
              aria-label={zh ? "音效与通话设置" : "Audio & call settings"}
              data-tip={zh ? "音效与通话设置" : "Sound & call settings"}
              data-tip-side="bottom"
              onClick={() =>
                setOpenMenu((cur) => (cur === "audio" ? null : "audio"))
              }
            >
              <TuneGlyph />
            </button>

            {openMenu === "audio" ? (
              <div
                className={`${styles.glassPopover} ${styles.audioPopover}`}
                role="menu"
                aria-label={zh ? "音效与通话设置" : "Audio & call settings"}
                data-voice-audio-popover="true"
              >
                <div className={styles.popoverTitle}>
                  {zh ? "通话偏好" : "Call Audio"}
                </div>
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={chimesEnabled}
                  className={styles.toggleRow}
                  onClick={() => setChimesEnabled((v) => !v)}
                >
                  <span>{zh ? "叮咚思考音效" : "Thinking chimes"}</span>
                  <span
                    className={`${styles.switchTrack} ${chimesEnabled ? styles.switchTrackOn : ""}`}
                    aria-hidden="true"
                  >
                    <span className={styles.switchThumb} />
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={autoBargeIn}
                  className={styles.toggleRow}
                  onClick={() => setAutoBargeIn((v) => !v)}
                >
                  <span>{zh ? "外放随时打断" : "Speakerphone barge-in"}</span>
                  <span
                    className={`${styles.switchTrack} ${autoBargeIn ? styles.switchTrackOn : ""}`}
                    aria-hidden="true"
                  >
                    <span className={styles.switchThumb} />
                  </span>
                </button>
                <div className={styles.popoverFoot}>{aecTelemetryText}</div>
              </div>
            ) : null}
          </div>

          {/* 5. Workspace voice notes */}
          <button
            type="button"
            className={`${styles.iconCircleBtn} ${savedTurnCount > 0 ? styles.iconCircleBtnActive : ""}`}
            data-voice-notebook-open="true"
            disabled={!notebookSessionTarget || !onOpenNotebookSession}
            aria-label={notebookTip}
            data-tip={notebookTip}
            data-tip-side="bottom"
            onClick={() => {
              if (notebookSessionTarget && onOpenNotebookSession) {
                onOpenNotebookSession(
                  notebookSessionTarget,
                  boundWorkspaceRoot ?? workspaceRoot,
                );
              }
            }}
          >
            <BookOpenIcon size={16} />
            {savedTurnCount > 0 ? (
              <span className={styles.iconCountBadge}>{savedTurnCount}</span>
            ) : null}
          </button>

          {/* 6. Pop-Out Standalone Window / Return to Full Workspace Icon */}
          {standalone ? (
            onExitStandalone ? (
              <button
                type="button"
                className={styles.iconCircleBtn}
                aria-label={zh ? "返回完整工作区" : "Full workspace"}
                data-tip={zh ? "返回完整工作区" : "Return to full workspace"}
                data-tip-side="bottom"
                onClick={onExitStandalone}
              >
                <WorkspaceGlyph />
              </button>
            ) : null
          ) : (
            <button
              type="button"
              className={styles.iconCircleBtn}
              data-voice-popout="true"
              aria-label={zh ? "弹出独立通话窗口" : "Pop out call window"}
              data-tip={zh ? "弹出独立通话窗口" : "Pop out call window"}
              data-tip-side="bottom"
              onClick={() => void handlePopOutWindow()}
            >
              <PopOutGlyph />
            </button>
          )}
        </div>
      </header>

      {/* Center Stage: Background-Free Floating 3D Companion + Live Waveform */}
      <main className={styles.centerStage}>
        <VoiceAvatar
          state={avatarState}
          viseme={viseme}
          micLevel={micLevel}
          persona={persona}
          muted={muted}
        />

        <div className={styles.personaMetaRow}>
          <span className={styles.personaName}>
            {zh ? activePersonaMeta.nameZh : activePersonaMeta.nameEn}
          </span>
          <span className={styles.personaTitle}>
            {zh ? activePersonaMeta.titleZh : activePersonaMeta.titleEn}
          </span>
        </div>

        <VoiceWaveform bars={waveBars} state={avatarState} muted={muted} />

        <p className={styles.stateLabel} data-voice-state-label="true">
          {stateHeadline}
        </p>

        {activeTool ? (
          <span className={styles.toolChip}>
            {formatVoiceToolLabel(activeTool, zh)}
          </span>
        ) : null}

        {error ? <div className={styles.errorBanner}>{error}</div> : null}

        {liveUserLine || liveAssistantLine ? (
          <div className={styles.subtitleCard} data-voice-subtitles="true">
            {liveUserLine ? (
              <p className={styles.subtitleUser}>
                {zh ? "你：" : "You: "}
                {liveUserLine}
              </p>
            ) : null}
            {liveAssistantLine ? (
              <p className={styles.subtitleAssistant}>{liveAssistantLine}</p>
            ) : null}
          </div>
        ) : null}

        {showTranscript && turns.length > 0 ? (
          <div className={styles.transcriptDrawer}>
            {turns.map((item) => (
              <div key={item.id} className={styles.transcriptRow}>
                <span
                  className={`${styles.transcriptRole} ${item.role === "user" ? styles.transcriptRoleUser : ""}`}
                >
                  {item.role === "user" ? (zh ? "你" : "You") : "Octo"} ·{" "}
                  {item.timeLabel}
                  {item.interrupted
                    ? zh
                      ? " · 已打断"
                      : " · interrupted"
                    : ""}
                </span>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        ) : null}
      </main>

      {/* Bottom Floating Call Dock */}
      <footer className={styles.bottomArea}>
        {showTextBar && callActive && avatarState !== "connecting" ? (
          <form className={styles.textPromptForm} onSubmit={handleTextSubmit}>
            <input
              type="text"
              className={styles.textPromptInput}
              placeholder={
                zh
                  ? "也可以直接打字发给 Octo，它会立刻用语音回复…"
                  : "Type a message to Octo and hear the spoken reply…"
              }
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
            />
            <button type="submit" className={styles.textSendBtn}>
              {zh ? "发送" : "Send"}
            </button>
          </form>
        ) : null}

        <div className={styles.callDock}>
          <button
            type="button"
            className={`${styles.dockBtn} ${muted ? styles.dockBtnActive : ""}`}
            disabled={!callActive}
            aria-label={
              muted ? (zh ? "取消静音" : "Unmute") : zh ? "静音" : "Mute"
            }
            data-tip={
              muted ? (zh ? "取消静音" : "Unmute") : zh ? "静音" : "Mute"
            }
            onClick={() => setMuted((v) => !v)}
          >
            <MicGlyph muted={muted} />
          </button>

          <button
            type="button"
            className={`${styles.callPrimaryBtn} ${callActive ? styles.callHangupBtn : ""}`}
            data-voice-call-toggle="true"
            aria-label={
              callActive
                ? zh
                  ? "挂断语音通话"
                  : "End voice call"
                : zh
                  ? "开始实时语音通话"
                  : "Start voice call"
            }
            onClick={(event) => {
              if (event.detail > 1) return;
              if (callActive) {
                endCall();
              } else {
                startCall();
              }
            }}
          >
            {callActive ? <HangupGlyph /> : <PhoneGlyph />}
          </button>

          <button
            type="button"
            className={styles.dockBtn}
            disabled={
              !callActive ||
              (avatarState !== "speaking" &&
                avatarState !== "thinking" &&
                avatarState !== "transcribing")
            }
            aria-label={zh ? "打断 Octo" : "Interrupt Octo"}
            data-tip={zh ? "立刻打断" : "Interrupt"}
            onClick={() => callRef.current?.interrupt()}
          >
            <InterruptGlyph />
          </button>

          <button
            type="button"
            className={`${styles.dockBtn} ${showTextBar ? styles.dockBtnActive : ""}`}
            disabled={!callActive || avatarState === "connecting"}
            aria-label={zh ? "文字输入" : "Type message"}
            data-tip={zh ? "文字速发" : "Type"}
            onClick={() => setShowTextBar((v) => !v)}
          >
            <KeyboardGlyph />
          </button>

          <button
            type="button"
            className={`${styles.dockBtn} ${showTranscript ? styles.dockBtnActive : ""}`}
            disabled={turns.length === 0}
            aria-label={zh ? "通话记录" : "Call transcript"}
            data-tip={zh ? "通话记录" : "Transcript"}
            onClick={() => setShowTranscript((v) => !v)}
          >
            <TranscriptGlyph />
          </button>
        </div>

        <p className={styles.hintLine}>
          {zh
            ? "纯 Rust WASM AEC3 实时消回声 · 外放可随时开口打断 · 对话自动沉淀为 Notebook 笔记"
            : "Pure-Rust WASM AEC3 · Full-duplex speakerphone barge-in · Auto-saved to Notebook"}
        </p>
      </footer>
    </section>
  );
}

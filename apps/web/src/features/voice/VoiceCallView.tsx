import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { OctosUiClient } from "@octos-org/octospace-client/protocol";
import type {
  VoiceDuplexSession,
  VoiceRecord,
} from "@octos-org/octospace-client/media-proxy";
import { BookOpenIcon, CheckIcon } from "../../ui/Icon.tsx";
import { useOutsideDismiss } from "../product-controls/SessionControlBar.tsx";
import {
  createAec3AudioEngine,
  createLipSyncTracker,
  downsampleToPcm16,
  type Aec3AudioEngine,
  type LipSyncViseme,
} from "./aec3-audio.ts";
import {
  createThinkingChimes,
  type ThinkingChimeController,
} from "./thinking-chimes.ts";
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
const UNIFIED_SESSION_STORAGE_KEY = "octospace.voice.unifiedSessionId";
const UNIFIED_NOTE_TITLE_ZH = "Octo 实时语音笔记";
const UNIFIED_NOTE_TITLE_EN = "Octo Live Voice Notes";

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

function readStoredUnifiedSessionId(): string | null {
  try {
    const raw = window.localStorage
      .getItem(UNIFIED_SESSION_STORAGE_KEY)
      ?.trim();
    return raw ? raw : null;
  } catch {
    return null;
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

function buildUnifiedVoiceNotebookMarkdown(
  priorMarkdown: string,
  callHeading: string,
  turns: readonly VoiceTurnItem[],
  voiceName: string,
  zh: boolean,
): string {
  const sectionLines = [
    `## ${callHeading}`,
    "",
    zh
      ? `- 播报音色：${voiceName} · 本次通话 ${turns.length} 条记录`
      : `- Voice: ${voiceName} · ${turns.length} turns in this call`,
    "",
  ];
  for (const item of turns) {
    const who = item.role === "user" ? (zh ? "你" : "You") : "Octo";
    const suffix = item.interrupted
      ? zh
        ? " *(已打断)*"
        : " *(interrupted)*"
      : "";
    sectionLines.push(`### [${item.timeLabel}] ${who}${suffix}`);
    if (item.tools && item.tools.length > 0) {
      sectionLines.push(
        zh
          ? `> 调用工具：${item.tools.join("、")}`
          : `> Tools: ${item.tools.join(", ")}`,
      );
    }
    sectionLines.push("", item.text.trim(), "");
  }
  const section = sectionLines.join("\n").trim();
  const prior = priorMarkdown.trim();
  if (prior) {
    return `${prior}\n\n---\n\n${section}\n`;
  }
  const rootTitle = zh ? UNIFIED_NOTE_TITLE_ZH : UNIFIED_NOTE_TITLE_EN;
  const intro = zh
    ? `- 统一会话自动归档（纯 Rust WASM AEC3 + OASP WS 全双工实时语音）`
    : `- Unified session archive (Pure-Rust WASM AEC3 + OASP WS full-duplex voice)`;
  return `# ${rootTitle}\n\n${intro}\n\n---\n\n${section}\n`;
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

  const [callActive, setCallActive] = useState(false);
  const [avatarState, setAvatarState] = useState<VoiceAvatarState>("idle");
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

  // Live captions, tools, AEC3 telemetry, and auto-Notebook sync state
  const [liveUserLine, setLiveUserLine] = useState("");
  const [liveAssistantLine, setLiveAssistantLine] = useState("");
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [aecDelayMs, setAecDelayMs] = useState<number | null>(null);
  const [aecErleDb, setAecErleDb] = useState<number | null>(null);
  const [turns, setTurns] = useState<VoiceTurnItem[]>([]);
  const [boundSessionId, setBoundSessionId] = useState<string | null>(
    () => activeSessionId || readStoredUnifiedSessionId(),
  );
  const [boundWorkspaceRoot, setBoundWorkspaceRoot] = useState<string | null>(
    null,
  );
  const [savedTurnCount, setSavedTurnCount] = useState(0);
  const [noteSyncing, setNoteSyncing] = useState(false);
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

  // Refs for real-time audio / WS hot path (zero stale closures)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const aecEngineRef = useRef<Aec3AudioEngine | null>(null);
  const voiceWsRef = useRef<VoiceDuplexSession | null>(null);
  const chimesRef = useRef<ThinkingChimeController | null>(null);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const autoBargeRef = useRef(true);
  autoBargeRef.current = autoBargeIn;
  const avatarStateRef = useRef<VoiceAvatarState>("idle");
  avatarStateRef.current = avatarState;
  const boundSessionIdRef = useRef<string | null>(null);
  boundSessionIdRef.current = boundSessionId;
  const savedNoteIdRef = useRef<string | null>(null);
  const priorNoteMarkdownRef = useRef<string>("");
  const noteLoadedForSessionRef = useRef<string | null>(null);
  const syncedTurnCountRef = useRef<number>(0);
  const turnsRef = useRef<VoiceTurnItem[]>([]);
  turnsRef.current = turns;
  const callTitleRef = useRef<string>("");
  const currentToolsRef = useRef<string[]>([]);
  const currentAssistantAccRef = useRef<string>("");
  const turnDonePendingAudioRef = useRef<boolean>(false);

  // Client-side speech VAD + 320ms pre-roll ring buffer (32 x 10ms frames)
  const preRollRef = useRef<Int16Array[]>([]);
  const userSpeakingRef = useRef<boolean>(false);
  const speechOnsetFramesRef = useRef<number>(0);
  const silenceFramesRef = useRef<number>(0);
  const bargeStreakRef = useRef<number>(0);
  const uiThrottleRef = useRef<number>(0);
  const smoothWaveRef = useRef<Float32Array>(new Float32Array(28));
  const lipSyncRef = useRef(createLipSyncTracker());
  const autoStartedRef = useRef(false);

  // Audio decode chain so WAV chunks enqueue strictly in sequence order
  const decodeChainRef = useRef<Promise<void>>(Promise.resolve());
  const audioEpochRef = useRef<number>(0);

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
    chimesRef.current?.setEnabled(chimesEnabled);
  }, [chimesEnabled]);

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

  // Sync updated voice/language/web-search config over live WS mid-call
  useEffect(() => {
    if (!callActive || !voiceWsRef.current) return;
    voiceWsRef.current.sendConfig({
      voice: selectedVoice,
      language: speechLang,
      web_search: webSearchEnabled,
    });
  }, [callActive, selectedVoice, speechLang, webSearchEnabled]);

  const rememberUnifiedSessionId = useCallback((sid: string) => {
    boundSessionIdRef.current = sid;
    setBoundSessionId(sid);
    try {
      window.localStorage.setItem(UNIFIED_SESSION_STORAGE_KEY, sid);
    } catch {
      // ignore storage errors
    }
  }, []);

  const syncConversationToNotebook = useCallback(
    async (allTurns: readonly VoiceTurnItem[]) => {
      const targetSessionId =
        activeSessionId || boundSessionIdRef.current || null;
      if (!targetSessionId || allTurns.length === 0) return;
      setNoteSyncing(true);
      try {
        const commands = await client.notebookCommands(targetSessionId);
        // Load existing unified voice note once per call so every call appends cleanly
        // into ONE unified Notebook session + ONE unified Voice note instead of scattering entries.
        if (noteLoadedForSessionRef.current !== targetSessionId) {
          noteLoadedForSessionRef.current = targetSessionId;
          const existingNotes = await commands.listNotes().catch(() => []);
          const unifiedExisting =
            existingNotes.find(
              (n) =>
                n.title === UNIFIED_NOTE_TITLE_ZH ||
                n.title === UNIFIED_NOTE_TITLE_EN,
            ) ?? existingNotes[0];
          if (unifiedExisting) {
            savedNoteIdRef.current = unifiedExisting.id;
            priorNoteMarkdownRef.current =
              unifiedExisting.content_markdown.trim();
          } else {
            savedNoteIdRef.current = null;
            priorNoteMarkdownRef.current = "";
          }
        }
        const callHeading =
          callTitleRef.current ||
          `${zh ? "通话" : "Call"} · ${shortTimeLabel()}`;
        const unifiedTitle = zh ? UNIFIED_NOTE_TITLE_ZH : UNIFIED_NOTE_TITLE_EN;
        const markdown = buildUnifiedVoiceNotebookMarkdown(
          priorNoteMarkdownRef.current,
          callHeading,
          allTurns,
          selectedVoiceLabel,
          zh,
        );
        const saved = await commands.upsertNote({
          ...(savedNoteIdRef.current
            ? { note_id: savedNoteIdRef.current }
            : {}),
          title: unifiedTitle,
          content_markdown: markdown,
        });
        savedNoteIdRef.current = saved.id;
        syncedTurnCountRef.current = allTurns.length;
        setSavedTurnCount(allTurns.length);
      } catch {
        // Non-fatal if session does not have notebook enabled yet
      } finally {
        setNoteSyncing(false);
      }
    },
    [activeSessionId, client, selectedVoiceLabel, zh],
  );

  const triggerBargeIn = useCallback(
    (preserveCapturingSpeech: boolean) => {
      audioEpochRef.current += 1;
      chimesRef.current?.stopThinking();
      chimesRef.current?.playBargeIn();
      aecEngineRef.current?.clearPlayback();
      voiceWsRef.current?.bargeIn();
      turnDonePendingAudioRef.current = false;

      const partial = currentAssistantAccRef.current.trim();
      if (partial) {
        const partialItem: VoiceTurnItem = {
          id: `asst_int_${Date.now()}`,
          role: "assistant",
          text: partial,
          timeLabel: shortTimeLabel(),
          ...(currentToolsRef.current.length > 0
            ? { tools: [...currentToolsRef.current] }
            : {}),
          interrupted: true,
        };
        currentAssistantAccRef.current = "";
        currentToolsRef.current = [];
        setTurns((prev) => {
          const next = [...prev, partialItem];
          void syncConversationToNotebook(next);
          return next;
        });
      }

      setActiveTool(null);
      setViseme(0);
      setAvatarState("interrupted");
      if (!preserveCapturingSpeech) {
        userSpeakingRef.current = false;
        speechOnsetFramesRef.current = 0;
        silenceFramesRef.current = 0;
        voiceWsRef.current?.resetAudio();
      }
      window.setTimeout(() => {
        setAvatarState((cur) => (cur === "interrupted" ? "listening" : cur));
      }, 360);
    },
    [syncConversationToNotebook],
  );

  const endCall = useCallback(async () => {
    if (turnsRef.current.length > syncedTurnCountRef.current) {
      void syncConversationToNotebook(turnsRef.current);
    }
    chimesRef.current?.playDisconnect();
    chimesRef.current?.dispose();
    chimesRef.current = null;
    audioEpochRef.current += 1;

    voiceWsRef.current?.close();
    voiceWsRef.current = null;

    aecEngineRef.current?.destroy();
    aecEngineRef.current = null;

    micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    micStreamRef.current = null;

    if (audioCtxRef.current) {
      await audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    preRollRef.current = [];
    userSpeakingRef.current = false;
    speechOnsetFramesRef.current = 0;
    silenceFramesRef.current = 0;
    bargeStreakRef.current = 0;
    setCallActive(false);
    setAvatarState("idle");
    lipSyncRef.current.reset();
    setViseme(0);
    setMicLevel(0);
    smoothWaveRef.current.fill(0);
    setWaveBars(Array.from({ length: 28 }, () => 0));
    setActiveTool(null);
  }, [syncConversationToNotebook]);

  useEffect(() => {
    return () => {
      void endCall();
      onCallActiveChange?.(false);
    };
  }, [endCall, onCallActiveChange]);

  const startCall = useCallback(async () => {
    if (callActive) return;
    setError(null);
    setAvatarState("connecting");
    setLiveUserLine("");
    setLiveAssistantLine("");
    setActiveTool(null);
    noteLoadedForSessionRef.current = null;
    priorNoteMarkdownRef.current = "";
    syncedTurnCountRef.current = 0;
    setSavedTurnCount(0);
    setTurns([]);
    callTitleRef.current = `${zh ? "通话" : "Call"} · ${new Date().toLocaleString(zh ? "zh-CN" : "en-US", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}`;

    try {
      // Disable browser AEC so pure-Rust WebRTC M145 WASM AEC3 handles echo cancellation directly.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      micStreamRef.current = stream;

      const ctx = new AudioContext({ latencyHint: "interactive" });
      await ctx.resume();
      audioCtxRef.current = ctx;

      const chimes = createThinkingChimes(
        () => audioCtxRef.current,
        chimesEnabled,
      );
      chimesRef.current = chimes;

      const api = await client.mediaProxyCommands();
      const ws = await api.openVoiceSession({
        onReady(info) {
          if (info.session_id) {
            rememberUnifiedSessionId(info.session_id);
          }
          if (info.workspace_root) {
            setBoundWorkspaceRoot(info.workspace_root);
          }
        },
        onState(nextState, meta) {
          if (meta?.session_id) {
            rememberUnifiedSessionId(meta.session_id);
          }
          if (nextState === "transcribing") {
            setAvatarState("transcribing");
            chimesRef.current?.startThinking();
          } else if (nextState === "thinking") {
            setAvatarState("thinking");
            chimesRef.current?.startThinking();
          } else if (nextState === "listening") {
            chimesRef.current?.stopThinking();
            setAvatarState("listening");
          }
        },
        onTranscript(info) {
          const text = info.text.trim();
          if (!text) return;
          setLiveUserLine(text);
          setLiveAssistantLine("");
          currentAssistantAccRef.current = "";
          currentToolsRef.current = [];
          const userItem: VoiceTurnItem = {
            id: `usr_${Date.now()}`,
            role: "user",
            text,
            timeLabel: shortTimeLabel(),
          };
          // Keep in call buffer and sync as a complete round on turn_done / barge_in / hangup
          setTurns((prev) => [...prev, userItem]);
        },
        onAssistantDelta({ delta }) {
          currentAssistantAccRef.current += delta;
          setLiveAssistantLine(currentAssistantAccRef.current);
        },
        onTool({ name, status }) {
          if (status === "running") {
            setActiveTool(name);
            if (!currentToolsRef.current.includes(name)) {
              currentToolsRef.current.push(name);
            }
          } else {
            setActiveTool((cur) => (cur === name ? null : cur));
          }
        },
        onAudio(chunk) {
          const epochAtReceive = audioEpochRef.current;
          chimesRef.current?.stopThinking();
          setActiveTool(null);
          setAvatarState("speaking");

          // Decode 24 kHz WAV -> AudioContext sampleRate mono PCM strictly in order
          decodeChainRef.current = decodeChainRef.current
            .then(async () => {
              const curCtx = audioCtxRef.current;
              const curEngine = aecEngineRef.current;
              if (
                !curCtx ||
                !curEngine ||
                epochAtReceive !== audioEpochRef.current
              ) {
                return;
              }
              const decoded = await curCtx.decodeAudioData(
                chunk.wavBytes.slice(0),
              );
              if (epochAtReceive !== audioEpochRef.current) return;
              curEngine.pushRenderPcm(decoded.getChannelData(0));
            })
            .catch(() => {
              // Ignore decode error on aborted chunk
            });
        },
        onTurnDone({ session_id, text }) {
          if (session_id) {
            rememberUnifiedSessionId(session_id);
          }
          chimesRef.current?.stopThinking();
          setActiveTool(null);
          const finalReply =
            text.trim() || currentAssistantAccRef.current.trim();
          currentAssistantAccRef.current = "";
          const usedTools = [...currentToolsRef.current];
          currentToolsRef.current = [];

          if (finalReply) {
            setLiveAssistantLine(finalReply);
            const assistantItem: VoiceTurnItem = {
              id: `asst_${Date.now()}`,
              role: "assistant",
              text: finalReply,
              timeLabel: shortTimeLabel(),
              ...(usedTools.length > 0 ? { tools: usedTools } : {}),
            };
            setTurns((prev) => {
              const next = [...prev, assistantItem];
              void syncConversationToNotebook(next);
              return next;
            });
          }
          if (avatarStateRef.current === "speaking") {
            turnDonePendingAudioRef.current = true;
          } else {
            setAvatarState("listening");
          }
        },
        onInterrupted() {
          chimesRef.current?.stopThinking();
          setActiveTool(null);
        },
        onError(message) {
          chimesRef.current?.stopThinking();
          setError(message);
          setAvatarState("listening");
        },
        onClose() {
          chimesRef.current?.stopThinking();
        },
      });
      voiceWsRef.current = ws;

      const engine = await createAec3AudioEngine(ctx, stream, {
        nsLevel: 2,
        enableAgc: true,
        enableHpf: true,
        onPlaybackDrained() {
          lipSyncRef.current.reset();
          setViseme(0);
          if (turnDonePendingAudioRef.current) {
            turnDonePendingAudioRef.current = false;
            setAvatarState("listening");
          }
        },
        onCapture(frame) {
          // 1. Update calm syllable-paced lip-sync, real-time waveform & mic halo
          const lip = lipSyncRef.current.update(
            frame.spkRms,
            frame.spkZcr,
            frame.spkActive,
          );
          if (frame.wave) {
            const smooth = smoothWaveRef.current;
            const gain = frame.spkActive ? 5.2 : 6.4;
            const n = Math.min(smooth.length, frame.wave.length);
            for (let i = 0; i < n; i += 1) {
              const target =
                mutedRef.current && !frame.spkActive
                  ? 0
                  : Math.min(1, Math.pow(frame.wave[i]! * gain, 0.72));
              // Fast attack, smooth organic release
              smooth[i] =
                target > smooth[i]!
                  ? smooth[i]! * 0.3 + target * 0.7
                  : smooth[i]! * 0.72 + target * 0.28;
            }
          }
          uiThrottleRef.current += 1;
          if (uiThrottleRef.current % 3 === 0) {
            setViseme(lip.viseme);
            setWaveBars(Array.from(smoothWaveRef.current));
            const level: 0 | 1 | 2 | 3 | 4 =
              mutedRef.current || frame.rms < 0.014
                ? 0
                : frame.rms < 0.032
                  ? 1
                  : frame.rms < 0.065
                    ? 2
                    : frame.rms < 0.11
                      ? 3
                      : 4;
            setMicLevel(level);
          }
          if (typeof frame.delayMs === "number" && frame.delayMs >= 0) {
            setAecDelayMs(frame.delayMs);
          }
          if (typeof frame.erleDb === "number") {
            setAecErleDb(frame.erleDb);
          }

          if (mutedRef.current) return;

          const pcm16 = downsampleToPcm16(frame.pcm, ctx.sampleRate, 16000);
          const curState = avatarStateRef.current;

          // 2. Full-duplex barge-in detection while Octo is speaking / thinking
          const aiBusy =
            frame.spkActive ||
            curState === "speaking" ||
            curState === "thinking" ||
            curState === "transcribing";
          if (aiBusy) {
            // Keep pre-roll fresh so the interrupting first syllable is never clipped!
            preRollRef.current.push(pcm16);
            if (preRollRef.current.length > 32) preRollRef.current.shift();

            if (autoBargeRef.current && frame.rms > 0.052) {
              bargeStreakRef.current += 1;
              if (bargeStreakRef.current >= 20) {
                // 200ms sustained human voice above WASM-AEC3 floor -> instant barge-in!
                bargeStreakRef.current = 0;
                triggerBargeIn(true);
                userSpeakingRef.current = true;
                silenceFramesRef.current = 0;
                voiceWsRef.current?.resetAudio();
                for (const pre of preRollRef.current) {
                  voiceWsRef.current?.sendAudioPcm16(pre);
                }
                preRollRef.current = [];
              }
            } else {
              bargeStreakRef.current = 0;
            }
            return;
          }

          // 3. Normal listening VAD (onset 140ms, silence endpoint 700ms)
          const speechThresh = 0.024;
          if (!userSpeakingRef.current) {
            preRollRef.current.push(pcm16);
            if (preRollRef.current.length > 32) preRollRef.current.shift();

            if (frame.rms > speechThresh) {
              speechOnsetFramesRef.current += 1;
              if (speechOnsetFramesRef.current >= 14) {
                userSpeakingRef.current = true;
                speechOnsetFramesRef.current = 0;
                silenceFramesRef.current = 0;
                voiceWsRef.current?.resetAudio();
                for (const pre of preRollRef.current) {
                  voiceWsRef.current?.sendAudioPcm16(pre);
                }
                preRollRef.current = [];
              }
            } else {
              speechOnsetFramesRef.current = 0;
            }
          } else {
            voiceWsRef.current?.sendAudioPcm16(pcm16);
            if (frame.rms > speechThresh * 0.72) {
              silenceFramesRef.current = 0;
            } else {
              silenceFramesRef.current += 1;
              if (silenceFramesRef.current >= 70) {
                // 700ms silence -> commit utterance for instant ASR + Agent + streaming TTS!
                userSpeakingRef.current = false;
                silenceFramesRef.current = 0;
                voiceWsRef.current?.commit();
              }
            }
          }
        },
        onError(err) {
          setError(err.message);
        },
      });
      aecEngineRef.current = engine;

      ws.sendConfig({
        ...(activeSessionId ? { session_id: activeSessionId } : {}),
        ...(workspaceRoot ? { workspace_root: workspaceRoot } : {}),
        voice: selectedVoice,
        language: speechLang,
        sample_rate: 16000,
        web_search: webSearchEnabled,
      });

      setCallActive(true);
      setAvatarState("listening");
      chimes.playConnect();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : zh
            ? "启动实时语音通话失败"
            : "Failed to start voice call",
      );
      await endCall();
    }
  }, [
    activeSessionId,
    callActive,
    chimesEnabled,
    client,
    endCall,
    rememberUnifiedSessionId,
    selectedVoice,
    speechLang,
    syncConversationToNotebook,
    triggerBargeIn,
    webSearchEnabled,
    workspaceRoot,
    zh,
  ]);

  useEffect(() => {
    if (!autoStart || autoStartedRef.current || callActive) return;
    autoStartedRef.current = true;
    void startCall();
  }, [autoStart, callActive, startCall]);

  const handlePopOutWindow = useCallback(async () => {
    const wasActive = callActive;
    const sid = activeSessionId || boundSessionIdRef.current || null;
    const wsRoot = boundWorkspaceRoot || workspaceRoot || null;
    if (wasActive) {
      // Release mic/AEC3 in main tab before handing off to the standalone call window
      await endCall();
    }
    const url = new URL(window.location.href);
    url.searchParams.set("view", "voice");
    url.searchParams.set("voice", selectedVoice);
    url.searchParams.set("lang", speechLang);
    url.searchParams.set("web", webSearchEnabled ? "1" : "0");
    url.searchParams.set("persona", persona);
    if (sid) url.searchParams.set("session", sid);
    if (wsRoot) url.searchParams.set("ws", wsRoot);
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
      popup.focus();
    }
  }, [
    activeSessionId,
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
    if (!trimmed || !voiceWsRef.current) return;
    setTextInput("");
    if (
      avatarState === "speaking" ||
      avatarState === "thinking" ||
      avatarState === "transcribing"
    ) {
      triggerBargeIn(false);
    }
    voiceWsRef.current.commit(trimmed);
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
      return zh ? "叮咚思考中…" : "Thinking…";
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

  const notebookSessionTarget = activeSessionId || boundSessionId;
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
  const notebookTip = noteSyncing
    ? zh
      ? "正在统一归档到语音 Notebook…"
      : "Syncing to unified Voice Notebook…"
    : savedTurnCount > 0
      ? zh
        ? `已统一归档 ${savedTurnCount} 条对话 · 点击打开语音 Notebook`
        : `${savedTurnCount} turns archived · Open unified Voice Notebook`
      : notebookSessionTarget && onOpenNotebookSession
        ? zh
          ? "打开统一语音 Notebook 会话"
          : "Open unified Voice Notebook session"
        : zh
          ? "对话将统一归档到同一个语音 Notebook 会话"
          : "Calls archive into one unified Voice Notebook session";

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

          {/* 5. Unified Voice Notebook Icon */}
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
        {showTextBar && callActive ? (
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
            onClick={() => {
              if (callActive) {
                void endCall();
              } else {
                void startCall();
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
            onClick={() => triggerBargeIn(false)}
          >
            <InterruptGlyph />
          </button>

          <button
            type="button"
            className={`${styles.dockBtn} ${showTextBar ? styles.dockBtnActive : ""}`}
            disabled={!callActive}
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

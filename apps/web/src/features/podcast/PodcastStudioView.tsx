import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { OctosUiClient } from "@octos-org/octospace-client/protocol";
import type {
  PodcastRecord,
  PodcastTurnInput,
  VoiceRecord,
} from "@octos-org/octospace-client/media-proxy";
import {
  ArrowLeftIcon,
  CopyIcon,
  DownloadIcon,
  PencilIcon,
  PlusIcon,
  SparkIcon,
  TrashIcon,
  UploadIcon,
} from "../../ui/Icon.tsx";
import {
  cleanEpisodeTitle,
  episodeLanguageTag,
  episodePaletteIndex,
  estimateTurnTimestamps,
  formatDuration,
  formatEpisodeDate,
  formatTurnsToScript,
  hostInitial,
} from "./podcast-artwork.ts";
import {
  PODCAST_LANGUAGE_OPTIONS,
  cleanSpokenText,
  readStoredPodcastLanguage,
  writeStoredPodcastLanguage,
  type PodcastSpeechLanguage,
} from "./podcast-language.ts";
import { DEEP_RESEARCH_PRESET } from "../notebook/studio-presets.ts";
import {
  STUDIO_NOTE_CONTEXT_CHAR_BUDGET,
  allocateNoteContext,
  type NoteContextInput,
} from "../notebook/note-context.ts";
import type { MediaStudioSeed } from "../notebook/notebook-generation.ts";
import type { ManagedBackgroundSessionHost } from "../session/use-octos-session.ts";
import { setDraftSkill } from "../skills/draft.ts";
import {
  extractPodcastDialogue,
  useStudioAgent,
  type StudioComposerConfig,
} from "./use-studio-agent.ts";
import {
  beginDraftTransaction,
  commitDraftTransaction,
  createStudioDraftState,
  emptyStudioDraftSnapshot,
  readScopedStudioDraft,
  rollbackDraftTransaction,
  studioDraftStorageKey,
  undoCommittedDraft,
  updateCommittedDraft,
  updateDraftTransactionPreview,
  visibleStudioDraft,
  writeScopedStudioDraft,
  type StudioDraftScope,
  type StudioDraftTransactionState,
  type StudioNoteContextSnapshot,
} from "./studio-draft-store.ts";
import { StudioComposerToolbar } from "./StudioComposerToolbar.tsx";
import styles from "./PodcastStudioView.module.css";

function seedNotesFrom(
  seed: MediaStudioSeed,
  fallbackTitle: string,
): NoteContextInput[] {
  if (seed.sourceNotes && seed.sourceNotes.length > 0) {
    return [...seed.sourceNotes];
  }
  if (seed.sourceMarkdown?.trim()) {
    return [{ title: fallbackTitle, markdown: seed.sourceMarkdown }];
  }
  return [];
}

export interface PodcastLiveStatus {
  phase: "drafting" | "synthesizing";
  title: string;
  elapsedSec: number;
  detail?: string;
}

export interface PodcastStudioViewProps {
  client: OctosUiClient;
  sessionHost: ManagedBackgroundSessionHost;
  workspaceRoot?: string | undefined;
  language: "en" | "zh";
  active?: boolean;
  canCloneVoice?: boolean;
  composerConfig?: StudioComposerConfig | undefined;
  initialSeed?: MediaStudioSeed | null;
  focusStudioNonce?: number | undefined;
  onBusyChange?: (busy: boolean) => void;
  onLiveStatusChange?: (status: PodcastLiveStatus | null) => void;
  onPlayingChange?: (playing: boolean) => void;
  onBack?: () => void;
}

const SPEED_OPTIONS = [1, 1.25, 1.5, 2, 0.8] as const;
const STREAMING_EPISODE_ID = "__streaming_podcast__";

interface StreamTurnAudio {
  index: number;
  url: string;
  durationSec: number;
  startOffsetSec: number;
}

interface LiveStreamingPodcast {
  id: string;
  title: string;
  hostALabel: string;
  hostBLabel: string;
  pauseMs: number;
  turns: PodcastTurnInput[];
  totalTurns: number;
  readyCount: number;
  readyDurationSec: number;
  currentTurnIdx: number;
  waitingForTurn: boolean;
  createdAt: number;
  completedRecord?: PodcastRecord;
}

const REFINE_CHIPS = [
  {
    id: "natural",
    labelZh: "更口语自然",
    labelEn: "More conversational",
    promptZh: "把台词改得更像真人播客闲聊，口语自然、少书面腔，有接话互动感。",
    promptEn:
      "Make the dialogue sound more natural and conversational, like two real podcast hosts riffing with lively back-and-forth.",
  },
  {
    id: "expand",
    labelZh: "扩写到 6 轮深聊",
    labelEn: "Expand to 6 turns",
    promptZh: "把对话扩展到 6 轮，补充更具体的细节追问和观点延伸。",
    promptEn:
      "Expand the dialogue to 6 alternating turns with deeper follow-up questions and concrete takeaways.",
  },
  {
    id: "tighter",
    labelZh: "更精炼（30秒内）",
    labelEn: "Tighter (<30s)",
    promptZh: "精简压缩为 4 轮以内，每轮一句直击重点，适合 30 秒内快速听完。",
    promptEn:
      "Tighten into 4 crisp turns max, one punchy sentence per turn for a fast sub-30-second listen.",
  },
  {
    id: "debate",
    labelZh: "增加观点交锋",
    labelEn: "Sharper debate",
    promptZh:
      "让主持人 B 多提出犀利反问或不同角度的质疑，主持人 A 给出具体回应，更有张力。",
    promptEn:
      "Make Host B push back with a sharper counterpoint or skeptical question so the conversation has real tension.",
  },
  {
    id: "outro",
    labelZh: "加一句金句收尾",
    labelEn: "Punchy closing line",
    promptZh: "保留核心信息，在最后一轮加入一句有记忆点的总结金句收尾。",
    promptEn:
      "Keep the core points and finish the final turn with a memorable, punchy closing takeaway.",
  },
] as const;

const STARTER_SAMPLES = [
  {
    id: "tech-cluster",
    labelEn: "Local AI Cluster",
    labelZh: "本地算力集群示例",
    titleEn: "Local Apple Silicon AI Cluster",
    titleZh: "四机苹果芯片本地集群",
    scriptEn: [
      "Host A: Welcome to today's deep dive. We're testing real-time voice cloning and video generation running entirely on a four-Mac Apple Silicon cluster.",
      "Host B: What surprised me most is how crisp the cloned voices sound while the same cluster serves DeepSeek V4.1 Flash and MiniMax H3.",
      "Host A: With Dual-ANE super-resolution, a five-second HD clip with stereo audio renders in under twenty seconds.",
      "Host B: That turns a desk-side cluster into a complete local research and media studio.",
    ].join("\n"),
    scriptZh: [
      "Host A: 欢迎收听今天的科技播客，咱们聊一聊本地四台苹果芯片集群跑大模型、声音克隆和视频生成。",
      "Host B: 最让我意外的是克隆出来的音色非常自然清晰，而且同一套集群还能同时跑 DeepSeek 和视频模型。",
      "Host A: 加上双神经网络引擎超分之后，五秒高清有声视频不到二十秒就能出片。",
      "Host B: 以后从深度调研到双人播客和短片，一个本地工作室就能全链路搞定。",
    ].join("\n"),
  },
  {
    id: "research-brief",
    labelEn: "Research Debrief",
    labelZh: "研究复盘示例",
    titleEn: "Weekly Research Debrief",
    titleZh: "深度研究复盘对谈",
    scriptEn: [
      "Host A: Let's unpack the biggest takeaways from this week's research sprint.",
      "Host B: Long-context caching cut prefill latency sharply, and turning dense notes into a two-minute podcast changed how fast the team reviews findings.",
      "Host A: Which part made the biggest day-to-day difference?",
      "Host B: Listening to the synthesis while walking instead of skimming thirty pages of raw markdown.",
    ].join("\n"),
    scriptZh: [
      "Host A: 我们今天快速复盘一下本周深度调研里最关键的几个结论。",
      "Host B: 长上下文缓存大幅压低了首字延迟，而且把几十页笔记变成两分钟双人播客，团队同步效率提升特别明显。",
      "Host A: 你觉得日常体验差异最大的是哪一点？",
      "Host B: 通勤路上就能听完核心结论，还能随时点回原文逐字稿核对细节。",
    ].join("\n"),
  },
] as const;

function parseDialogueScript(
  script: string,
  hostAVoice: string,
  hostBVoice: string,
  speechLang: PodcastSpeechLanguage,
): PodcastTurnInput[] {
  const turns: PodcastTurnInput[] = [];
  const explicitLang = speechLang === "auto" ? undefined : speechLang;
  let nextIsA = true;
  for (const rawLine of script.split(/\n+/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match =
      /^(Host\s*A|Host\s*B|主持[人]?A|主持[人]?B|A|B)\s*[:：]\s*(.+)$/i.exec(
        line,
      );
    if (match) {
      const label = match[1]!.toUpperCase();
      const text = cleanSpokenText(match[2]!);
      if (!text) continue;
      const isB = label.endsWith("B");
      turns.push({
        speaker: isB ? "Host B" : "Host A",
        voice: isB ? hostBVoice : hostAVoice,
        ...(explicitLang ? { lang: explicitLang } : {}),
        text,
      });
      nextIsA = isB;
    } else {
      const text = cleanSpokenText(line);
      if (!text) continue;
      turns.push({
        speaker: nextIsA ? "Host A" : "Host B",
        voice: nextIsA ? hostAVoice : hostBVoice,
        ...(explicitLang ? { lang: explicitLang } : {}),
        text,
      });
      nextIsA = !nextIsA;
    }
  }
  return turns;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function PodcastGlyph() {
  return (
    <svg
      width="17"
      height="17"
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
      <line x1="12" x2="12" y1="19" y2="22" />
    </svg>
  );
}

function PlayGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z" />
    </svg>
  );
}

function PauseGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="6" y="4" width="4.5" height="16" rx="1.2" />
      <rect x="13.5" y="4" width="4.5" height="16" rx="1.2" />
    </svg>
  );
}

function SkipBack15Glyph() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <text
        x="12"
        y="15"
        textAnchor="middle"
        fontSize="7"
        fontWeight="700"
        fill="currentColor"
        stroke="none"
      >
        15
      </text>
    </svg>
  );
}

function SkipFwd15Glyph() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
      <path d="M21 3v5h-5" />
      <text
        x="12"
        y="15"
        textAnchor="middle"
        fontSize="7"
        fontWeight="700"
        fill="currentColor"
        stroke="none"
      >
        15
      </text>
    </svg>
  );
}

function EpisodeArtwork({
  id,
  epNumber,
  size,
  playing = false,
}: {
  id: string;
  epNumber: number;
  size: "sm" | "lg";
  playing?: boolean;
}) {
  const paletteIdx = episodePaletteIndex(id);
  const label = `EP ${String(epNumber).padStart(2, "0")}`;
  return (
    <div
      className={size === "lg" ? styles.artworkLg : styles.artworkSm}
      data-palette={String(paletteIdx)}
      aria-hidden="true"
    >
      <span className={styles.artRingOuter} />
      <span className={styles.artRingInner} />
      {playing ? (
        <span className={styles.eqBars}>
          <i />
          <i />
          <i />
        </span>
      ) : (
        <span className={styles.artLabel}>{label}</span>
      )}
    </div>
  );
}

/**
 * Podcast-native Library, Custom Audio Player, Synced Transcript, Voice Manager,
 * and Interactive DeepSeek Script Fine-Tune Studio powered by Qwen3-TTS.
 */
export function PodcastStudioView({
  client,
  sessionHost,
  workspaceRoot,
  language,
  active = true,
  canCloneVoice = true,
  composerConfig,
  initialSeed,
  focusStudioNonce,
  onBusyChange,
  onLiveStatusChange,
  onPlayingChange,
}: PodcastStudioViewProps) {
  const zh = language === "zh";
  const titleId = useId();
  const hostAId = useId();
  const hostBId = useId();
  const langId = useId();
  const pauseId = useId();
  const formatId = useId();
  const scriptId = useId();
  const refineId = useId();
  const cloneNameId = useId();
  const cloneLangId = useId();

  // Stage mode: "listen" (Podcast player & transcript) vs "studio" (Script & Fine-Tune composer)
  const [stageMode, setStageMode] = useState<"listen" | "studio">(() =>
    initialSeed?.sourceMarkdown || initialSeed?.script ? "studio" : "listen",
  );
  const [voicesDrawerOpen, setVoicesDrawerOpen] = useState(false);
  const [audioSettingsOpen, setAudioSettingsOpen] = useState(false);

  // Episode library filtering & management
  const [searchQuery, setSearchQuery] = useState("");
  const [langFilter, setLangFilter] = useState<"all" | "zh" | "en">("all");
  const [sortBy, setSortBy] = useState<"newest" | "longest">("newest");
  const [renamingTarget, setRenamingTarget] = useState<{
    id: string;
    surface: "list" | "hero";
  } | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDeleteEpId, setConfirmDeleteEpId] = useState<string | null>(
    null,
  );
  const [confirmDeleteVoiceId, setConfirmDeleteVoiceId] = useState<
    string | null
  >(null);

  // Voices & cloning state
  const [voices, setVoices] = useState<VoiceRecord[]>([]);
  const [hostAVoice, setHostAVoice] = useState("");
  const [hostBVoice, setHostBVoice] = useState("");
  const [speechLang, setSpeechLang] = useState<PodcastSpeechLanguage>(() =>
    readStoredPodcastLanguage(),
  );
  const useZhSamples =
    speechLang === "chinese" || (speechLang === "auto" && zh);

  const [cloneName, setCloneName] = useState("");
  const [cloneLang, setCloneLang] = useState<"Chinese" | "English">(
    zh ? "Chinese" : "English",
  );
  const [cloneClip, setCloneClip] = useState<{
    blob: Blob;
    filename: string;
  } | null>(null);
  const [recordingClone, setRecordingClone] = useState(false);
  const [cloneBusy, setCloneBusy] = useState(false);

  // Scoped transactional draft state (restores committed draft per workspace/profile; never persists mid-stream previews)
  const scopeIdentity = sessionHost.scopeIdentity();
  const draftScope: StudioDraftScope = useMemo(
    () => ({
      endpoint: scopeIdentity.endpoint,
      profileId: scopeIdentity.profileId,
      workspaceRoot: workspaceRoot ?? "",
      kind: "podcast",
    }),
    [scopeIdentity.endpoint, scopeIdentity.profileId, workspaceRoot],
  );
  const initialSavedDraftRef = useRef(
    initialSeed?.sourceNotes?.length ||
      initialSeed?.sourceMarkdown ||
      initialSeed?.script
      ? null
      : readScopedStudioDraft(draftScope),
  );
  const [draftTx, setDraftTx] = useState<StudioDraftTransactionState>(() =>
    createStudioDraftState(
      initialSeed?.sourceNotes?.length || initialSeed?.sourceMarkdown
        ? {
            title: initialSeed.title
              ? cleanEpisodeTitle(initialSeed.title)
              : "",
            content: "",
          }
        : initialSeed?.script
          ? {
              title: initialSeed.title
                ? cleanEpisodeTitle(initialSeed.title)
                : "",
              content: initialSeed.script,
            }
          : initialSavedDraftRef.current,
    ),
  );
  const visibleDraft = visibleStudioDraft(draftTx);
  const title = visibleDraft.title;
  const script = visibleDraft.content;
  const noteContext = visibleDraft.noteContext;
  const scriptHistory = draftTx.undoStack;
  const setTitle = useCallback(
    (next: string) =>
      setDraftTx((cur) => updateCommittedDraft(cur, { title: next })),
    [],
  );
  const setScript = useCallback(
    (next: string) =>
      setDraftTx((cur) => updateCommittedDraft(cur, { content: next })),
    [],
  );
  const [refinePrompt, setRefinePrompt] = useState("");
  const [draftLabel, setDraftLabel] = useState<string | null>(null);
  const [pauseMs, setPauseMs] = useState<number>(320);
  const [responseFormat, setResponseFormat] = useState<"mp3" | "wav">("mp3");

  // Episodes & on-demand audio player state (zero eager audio pre-loading!)
  const [podcasts, setPodcasts] = useState<PodcastRecord[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  const studioAgent = useStudioAgent({
    client,
    sessionHost,
    kind: "podcast",
    workspaceRoot,
    language,
    initialPermission: composerConfig?.initialPermission,
    permissionEditable: composerConfig?.permissionEditable,
  });
  const drafting = studioAgent.running;
  const draftElapsedSec = studioAgent.elapsedSec;

  const [generating, setGenerating] = useState(false);
  const [generatingJob, setGeneratingJob] = useState<{
    title: string;
    turnCount: number;
    readyTurns: number;
    hostALabel: string;
    hostBLabel: string;
    format: "mp3" | "wav";
  } | null>(null);
  const [streamEpisode, setStreamEpisode] =
    useState<LiveStreamingPodcast | null>(null);
  const streamTurnsRef = useRef<Map<number, StreamTurnAudio>>(new Map());
  const streamCurrentIdxRef = useRef<number>(-1);
  const streamWaitingRef = useRef<boolean>(false);
  const streamPauseTimerRef = useRef<number | null>(null);
  const streamMetaRef = useRef<{
    pauseMs: number;
    totalTurns: number;
    completedRecord?: PodcastRecord;
    completedUrl?: string;
  } | null>(null);
  const playingIdRef = useRef<string | null>(null);
  playingIdRef.current = playingId;

  useEffect(() => {
    if (!focusStudioNonce) return;
    setVoicesDrawerOpen(false);
    setStageMode("studio");
  }, [focusStudioNonce]);

  useEffect(() => {
    onBusyChange?.(drafting || generating);
  }, [drafting, generating, onBusyChange]);

  useEffect(() => {
    onPlayingChange?.(isPlaying);
  }, [isPlaying, onPlayingChange]);

  useEffect(() => {
    return () => {
      onBusyChange?.(false);
      onLiveStatusChange?.(null);
      onPlayingChange?.(false);
    };
  }, [onBusyChange, onLiveStatusChange, onPlayingChange]);

  // Reattach remembered Studio session via SessionRecordManager hydrate once on initial mount
  const activeScopeKey = studioDraftStorageKey(draftScope);
  const loadedScopeKeyRef = useRef(activeScopeKey);
  const loadedWorkspaceRef = useRef(draftScope.workspaceRoot);

  useEffect(() => {
    const saved = initialSavedDraftRef.current;
    if (!saved) return;
    initialSavedDraftRef.current = null;
    if (saved.sessionId) {
      studioAgent.restoreConversation(saved.sessionId);
    }
  }, [studioAgent.restoreConversation]);

  // Reload scoped draft cleanly when workspace/profile/endpoint scope changes
  // without leaking the previous workspace's draft into the new scope — and
  // NEVER wipe an in-flight Studio turn or draft transaction.
  useEffect(() => {
    if (loadedScopeKeyRef.current === activeScopeKey) return;
    if (studioAgent.running || draftTx.pending) return;
    const prevWorkspace = loadedWorkspaceRef.current;
    loadedScopeKeyRef.current = activeScopeKey;
    loadedWorkspaceRef.current = draftScope.workspaceRoot;
    const scoped = readScopedStudioDraft(draftScope);
    // If Studio opened on the landing view before any workspace resolved ("")
    // and now acquires its first real workspace root with no prior saved draft
    // there, keep the user's current uncommitted work smoothly.
    if (
      !prevWorkspace &&
      draftScope.workspaceRoot &&
      !scoped &&
      (draftTx.committed.content.trim() ||
        draftTx.committed.title.trim() ||
        studioAgent.sessionId)
    ) {
      if (studioAgent.sessionId || draftTx.committed.sessionId) {
        studioAgent.resetConversation();
        setDraftTx((cur) => updateCommittedDraft(cur, { sessionId: null }));
      }
      return;
    }
    setDraftTx(createStudioDraftState(scoped));
    if (scoped?.sessionId) {
      studioAgent.restoreConversation(scoped.sessionId);
    } else {
      studioAgent.resetConversation();
    }
  }, [
    activeScopeKey,
    draftScope,
    draftTx.committed.content,
    draftTx.committed.title,
    draftTx.pending,
    studioAgent.resetConversation,
    studioAgent.restoreConversation,
    studioAgent.running,
    studioAgent.sessionId,
  ]);

  // Persist ONLY committed draft snapshots scoped to (endpoint, profileId, workspaceRoot, "podcast")
  useEffect(() => {
    if (draftTx.pending || loadedScopeKeyRef.current !== activeScopeKey) return;
    const nextCommitted = {
      ...draftTx.committed,
      sessionId: studioAgent.sessionId ?? draftTx.committed.sessionId,
    };
    writeScopedStudioDraft(draftScope, nextCommitted);
  }, [
    activeScopeKey,
    draftScope,
    draftTx.committed,
    draftTx.pending,
    studioAgent.sessionId,
  ]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const txCounterRef = useRef(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const urlsRef = useRef<Record<string, string>>({});
  const cloneFileRef = useRef<HTMLInputElement>(null);
  const cloneRecorderRef = useRef<MediaRecorder | null>(null);
  const cloneStreamRef = useRef<MediaStream | null>(null);
  const cloneChunksRef = useRef<Blob[]>([]);
  const agentThreadRef = useRef<HTMLDivElement | null>(null);
  const pendingAutoGenRef = useRef<{
    nonce: number;
    title: string;
    script: string;
  } | null>(null);

  useEffect(() => {
    const el = agentThreadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [
    studioAgent.messages.length,
    studioAgent.streamingText,
    studioAgent.activeTools.length,
  ]);

  const runLlmDraft = useCallback(
    async (opts: {
      sourceNotes?: readonly NoteContextInput[];
      stagedNoteContext?: StudioNoteContextSnapshot | null;
      stagedTitle?: string;
      currentScript?: string;
      instruction?: string;
      epTitle: string;
      targetLang: PodcastSpeechLanguage;
      hostALabel?: string;
      hostBLabel?: string;
      clearBefore?: boolean;
      statusLabel?: string;
      logEntry?: string;
    }): Promise<string | null> => {
      const txId = `pod_tx_${++txCounterRef.current}`;
      setDraftLabel(opts.statusLabel ?? null);
      setError(null);
      studioAgent.clearError();
      setDraftTx((cur) =>
        beginDraftTransaction(cur, {
          txId,
          ...(opts.stagedTitle !== undefined
            ? { nextTitle: opts.stagedTitle }
            : {}),
          ...(opts.stagedNoteContext !== undefined
            ? { nextNoteContext: opts.stagedNoteContext }
            : {}),
          clearBefore: opts.clearBefore,
        }),
      );

      const prevScript = opts.currentScript?.trim() || "";
      const allocatedNotes =
        opts.sourceNotes && opts.sourceNotes.length > 0
          ? allocateNoteContext(
              opts.sourceNotes,
              STUDIO_NOTE_CONTEXT_CHAR_BUDGET,
              opts.epTitle,
            )
          : null;
      const targetLangName =
        opts.targetLang === "chinese"
          ? "Chinese"
          : opts.targetLang === "english"
            ? "English"
            : opts.targetLang === "japanese"
              ? "Japanese"
              : opts.targetLang === "korean"
                ? "Korean"
                : /[\u4e00-\u9fff]/.test(
                      opts.instruction ||
                        opts.currentScript ||
                        allocatedNotes?.combinedMarkdown ||
                        "",
                    )
                  ? "Chinese"
                  : "English";

      const hostA = opts.hostALabel || "Host A";
      const hostB = opts.hostBLabel || "Host B";
      const useDeepResearch =
        studioAgent.deepResearch && studioAgent.permission.network === "allow";
      const networkPolicyInstruction =
        studioAgent.permission.network === "deny"
          ? "Network access is BLOCKED by the user's permission mode. Do NOT call workflow_run, web_search, web_fetch, or external network tools; work strictly from the provided notes, current script, and local workspace files."
          : useDeepResearch
            ? 'Deep Research mode is ENABLED: follow the `deep-research` skill and make `workflow_run` (`driver: "web-tools"`, `workflow: "deep_research"`, `next: "continue"`) your FIRST web action (do NOT run ad-hoc `web_search` or `web_fetch` loops before calling `workflow_run`). After `workflow_run` returns its synthesized findings, immediately turn those verified facts into the complete spoken two-host podcast dialogue in this same turn.'
            : 'You have full Octos tools (workspace files, memory, deep-research workflow, web search). Only invoke tools when the user explicitly asks to read workspace files/notes or research external facts (and when they ask for deep research / 深度调研, use `workflow_run` with `driver: "web-tools"`, `workflow: "deep_research"`, `next: "continue"`); for pure tone, pacing, humor, expansion, or wording edits on the provided script, revise directly without calling tools.';
      const sections: string[] = [
        `You are the Octos Podcast Studio scriptwriter & editor. Write spoken two-host dialogue strictly in ${targetLangName}.`,
        `Hosts: Host A (${hostA}) and Host B (${hostB}). Topic: ${opts.epTitle}.`,
        networkPolicyInstruction,
        "Output the complete dialogue script DIRECTLY in your final reply — do NOT call write_file or exec_command to save the script to a file. ALWAYS output the COMPLETE dialogue script from start to finish (all turns — never output only a partial snippet or only the edited closing line). Format every turn strictly as:\nHost A: <natural spoken line>\nHost B: <natural spoken line>\nWrite 6 to 12 alternating turns for in-depth / research episodes (or 4 to 6 turns for quick drafts) unless the user specifies a different turn count; when refining an existing script without changing length, preserve all existing turns. Avoid Markdown bullets, bold markers, or code paths inside spoken lines.",
      ];
      if (prevScript) {
        sections.push(`Current podcast script:\n${prevScript}`);
      }
      if (allocatedNotes?.combinedMarkdown) {
        sections.push(`Reference notes:\n${allocatedNotes.combinedMarkdown}`);
      }
      if (opts.instruction?.trim()) {
        sections.push(`User instruction:\n${opts.instruction.trim()}`);
      }

      const rawPrompt = sections.join("\n\n");
      const finalPromptText = useDeepResearch
        ? setDraftSkill(
            rawPrompt,
            DEEP_RESEARCH_PRESET.skillName,
            language,
            true,
          )
        : rawPrompt;

      const displayLabel =
        opts.logEntry ||
        opts.instruction?.trim() ||
        (zh
          ? `根据笔记生成「${opts.epTitle}」播客脚本`
          : `Draft podcast script for "${opts.epTitle}"`);

      try {
        const outcome = await studioAgent.sendTurn({
          displayLabel,
          promptText: finalPromptText,
          onStreamDelta: (accumulated) => {
            const liveParsed = extractPodcastDialogue(accumulated);
            if (liveParsed) {
              setDraftTx((cur) =>
                updateDraftTransactionPreview(cur, txId, liveParsed.script),
              );
            }
          },
          onResultSummary: (finalText) => {
            const parsed = extractPodcastDialogue(finalText);
            if (parsed) {
              return zh
                ? `已更新 ${parsed.turnCount} 轮双人脚本`
                : `Updated ${parsed.turnCount}-turn script`;
            }
            return undefined;
          },
        });
        if (outcome.status !== "completed" || !outcome.text) {
          setDraftTx((cur) => rollbackDraftTransaction(cur, txId));
          return null;
        }
        const parsed = extractPodcastDialogue(outcome.text);
        if (parsed) {
          setDraftTx((cur) =>
            commitDraftTransaction(cur, txId, {
              content: parsed.script,
              ...(opts.stagedTitle !== undefined
                ? { title: opts.stagedTitle }
                : {}),
            }),
          );
          return parsed.script;
        }
        // Pure conversational answer from Octos — keep committed script intact
        setDraftTx((cur) => rollbackDraftTransaction(cur, txId));
        return outcome.text;
      } finally {
        setDraftLabel(null);
      }
    },
    [language, studioAgent, zh],
  );

  // React to Note-seeded handoffs transactionally (rolls back cleanly on cancel/error)
  useEffect(() => {
    if (!initialSeed) return;
    setStageMode("studio");
    studioAgent.resetConversation();
    const ctxTitle = initialSeed.title
      ? cleanEpisodeTitle(initialSeed.title)
      : zh
        ? "选中笔记播客"
        : "Notes Podcast";
    const notes = seedNotesFrom(initialSeed, ctxTitle);
    if (notes.length > 0) {
      const nextNoteContext: StudioNoteContextSnapshot = {
        title: ctxTitle,
        notes,
        count: initialSeed.sourceCount ?? notes.length,
      };
      void runLlmDraft({
        sourceNotes: notes,
        stagedTitle: ctxTitle,
        stagedNoteContext: nextNoteContext,
        epTitle: ctxTitle,
        targetLang: speechLang,
        clearBefore: true,
        statusLabel: zh
          ? `Octos 正在根据选中的 ${nextNoteContext.count} 条笔记起草播客脚本…`
          : `Octos is drafting the podcast script from ${nextNoteContext.count} selected note(s)…`,
      });
      return;
    }
    if (!initialSeed.script) return;
    setDraftTx((cur) =>
      updateCommittedDraft(
        cur,
        {
          title: initialSeed.title ? cleanEpisodeTitle(initialSeed.title) : "",
          content: initialSeed.script ?? "",
          noteContext: null,
        },
        { clearUndo: true, cancelPending: true },
      ),
    );
    if (initialSeed.autoGenerate) {
      pendingAutoGenRef.current = {
        nonce: initialSeed.nonce,
        title: initialSeed.title ?? "",
        script: initialSeed.script,
      };
    }
  }, [initialSeed?.nonce]);

  const clearStreamPauseTimer = useCallback(() => {
    if (streamPauseTimerRef.current !== null) {
      window.clearTimeout(streamPauseTimerRef.current);
      streamPauseTimerRef.current = null;
    }
  }, []);

  const revokeStreamTurns = useCallback(() => {
    clearStreamPauseTimer();
    for (const seg of streamTurnsRef.current.values()) {
      URL.revokeObjectURL(seg.url);
    }
    streamTurnsRef.current.clear();
    streamCurrentIdxRef.current = -1;
    streamWaitingRef.current = false;
    streamMetaRef.current = null;
  }, [clearStreamPauseTimer]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokeStreamTurns();
      for (const url of Object.values(urlsRef.current)) {
        URL.revokeObjectURL(url);
      }
      urlsRef.current = {};
      const recorder = cloneRecorderRef.current;
      if (recorder) {
        try {
          if (recorder.state !== "inactive") recorder.stop();
        } catch {
          // ignore
        }
      }
      cloneStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, [revokeStreamTurns]);

  useEffect(() => {
    if (!generating) {
      setElapsedSec(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [generating]);

  const applyDefaultHosts = useCallback((list: VoiceRecord[]) => {
    if (list.length === 0) return;
    const custom = list.filter((v) => !v.builtin);
    const preferredA = custom[0]?.id ?? list[0]!.id;
    const preferredB =
      custom[1]?.id ?? list.find((v) => v.id !== preferredA)?.id ?? preferredA;
    setHostAVoice((cur) =>
      cur && list.some((v) => v.id === cur) ? cur : preferredA,
    );
    setHostBVoice((cur) =>
      cur && list.some((v) => v.id === cur) ? cur : preferredB,
    );
  }, []);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingLibrary(true);
      try {
        const api = await client.mediaProxyCommands();
        const [voiceList, podcastList] = await Promise.all([
          api.listVoices(),
          api.listPodcasts(),
        ]);
        setVoices(voiceList);
        applyDefaultHosts(voiceList);
        setPodcasts(podcastList);
        setSelectedId((cur) =>
          cur === STREAMING_EPISODE_ID
            ? cur
            : cur && podcastList.some((p) => p.id === cur)
              ? cur
              : (podcastList[0]?.id ?? null),
        );
        if (!silent && podcastList.length === 0) {
          setStageMode("studio");
        }
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error
              ? err.message
              : zh
                ? "加载播客数据失败"
                : "Failed to load Podcast data",
          );
        }
      } finally {
        if (!silent) setLoadingLibrary(false);
      }
    },
    [applyDefaultHosts, client, zh],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Silently refresh episode library whenever user returns to Podcast Studio
  // or refocuses the window so newly synthesized episodes appear immediately.
  const wasActiveRef = useRef(active);
  useEffect(() => {
    if (active && !wasActiveRef.current) {
      void loadData(true);
    }
    wasActiveRef.current = active;
  }, [active, loadData]);

  useEffect(() => {
    if (!active) return;
    const onFocus = () => void loadData(true);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [active, loadData]);

  // Keep <audio> element synced with playbackRate (including across .load() resets!)
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.defaultPlaybackRate = playbackRate;
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Episode numbering (oldest = EP 01, newest = EP N)
  const episodeNumberMap = useMemo(() => {
    const map = new Map<string, number>();
    const total = podcasts.length;
    podcasts.forEach((ep, idx) => {
      map.set(ep.id, total - idx);
    });
    return map;
  }, [podcasts]);

  const filteredPodcasts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = podcasts.filter((ep) => {
      if (langFilter !== "all" && episodeLanguageTag(ep) !== langFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        cleanEpisodeTitle(ep.title),
        ep.host_a_label,
        ep.host_b_label,
        ...ep.turns.map((turn) => turn.text),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
    if (sortBy === "longest") {
      return [...list].sort(
        (a, b) => (b.duration_sec ?? 0) - (a.duration_sec ?? 0),
      );
    }
    return list;
  }, [podcasts, searchQuery, langFilter, sortBy]);

  const streamingVirtualRecord: PodcastRecord | null = useMemo(() => {
    if (!streamEpisode) return null;
    return {
      id: STREAMING_EPISODE_ID,
      title: streamEpisode.title,
      handle: "",
      filename: `${streamEpisode.title}.wav`,
      mime_type: "audio/wav",
      size_bytes: 0,
      duration_sec: streamEpisode.readyDurationSec,
      turn_count: streamEpisode.totalTurns,
      host_a_label: streamEpisode.hostALabel,
      host_b_label: streamEpisode.hostBLabel,
      turns: streamEpisode.turns,
      created_at: streamEpisode.createdAt,
    };
  }, [streamEpisode]);

  const activeEpisode =
    selectedId === STREAMING_EPISODE_ID && streamingVirtualRecord
      ? streamingVirtualRecord
      : (podcasts.find((p) => p.id === selectedId) ??
        streamingVirtualRecord ??
        podcasts[0] ??
        null);
  const isViewingStreaming =
    activeEpisode?.id === STREAMING_EPISODE_ID && streamEpisode !== null;

  const activeUrl = activeEpisode ? audioUrls[activeEpisode.id] : undefined;
  const activeDuration = isViewingStreaming
    ? Math.max(streamEpisode.readyDurationSec, 1)
    : activeEpisode && playingId === activeEpisode.id && audioDuration > 0
      ? audioDuration
      : (activeEpisode?.duration_sec ?? 0);
  const activeTime = isViewingStreaming
    ? playingId === STREAMING_EPISODE_ID
      ? (streamTurnsRef.current.get(streamEpisode.currentTurnIdx)
          ?.startOffsetSec ?? 0) + currentTime
      : 0
    : activeEpisode && playingId === activeEpisode.id
      ? currentTime
      : 0;

  const timedTurns = useMemo(() => {
    if (!activeEpisode) return [];
    if (isViewingStreaming && streamEpisode) {
      let runningSec = 0;
      const pauseSec = streamEpisode.pauseMs / 1000;
      return activeEpisode.turns.map((turn, idx) => {
        const ready = streamTurnsRef.current.get(idx);
        const startSec = ready ? ready.startOffsetSec : runningSec;
        const dur = ready ? ready.durationSec : 0;
        const endSec = startSec + dur;
        runningSec = endSec + (dur > 0 ? pauseSec : 0);
        return { turn, startSec, endSec };
      });
    }
    return estimateTurnTimestamps(activeEpisode.turns, activeDuration);
  }, [activeEpisode, activeDuration, isViewingStreaming, streamEpisode]);

  const activeTurnIndex = useMemo(() => {
    if (isViewingStreaming && streamEpisode) {
      return playingId === STREAMING_EPISODE_ID
        ? streamEpisode.currentTurnIdx
        : -1;
    }
    if (!activeEpisode || playingId !== activeEpisode.id || activeTime <= 0) {
      return -1;
    }
    return timedTurns.findIndex(
      (item) => activeTime >= item.startSec && activeTime < item.endSec + 0.15,
    );
  }, [
    activeEpisode,
    playingId,
    activeTime,
    timedTurns,
    isViewingStreaming,
    streamEpisode,
  ]);

  const playStreamTurn = useCallback(
    async (turnIdx: number) => {
      const seg = streamTurnsRef.current.get(turnIdx);
      const audio = audioRef.current;
      if (!seg || !audio) return;
      clearStreamPauseTimer();
      streamCurrentIdxRef.current = turnIdx;
      streamWaitingRef.current = false;
      setSelectedId(STREAMING_EPISODE_ID);
      setPlayingId(STREAMING_EPISODE_ID);
      setCurrentTime(0);
      setAudioDuration(seg.durationSec);
      setStreamEpisode((cur) =>
        cur ? { ...cur, currentTurnIdx: turnIdx, waitingForTurn: false } : cur,
      );
      audio.src = seg.url;
      audio.defaultPlaybackRate = playbackRate;
      audio.load();
      audio.playbackRate = playbackRate;
      try {
        await audio.play();
      } catch {
        // Browser autoplay policy may require an explicit play click.
      }
    },
    [clearStreamPauseTimer, playbackRate],
  );

  const finalizeStreamingHandoff = useCallback(
    (continuePlayback: boolean, seekSec = 0) => {
      const meta = streamMetaRef.current;
      const record = meta?.completedRecord;
      const fullUrl = meta?.completedUrl;
      revokeStreamTurns();
      setStreamEpisode(null);
      if (!record || !fullUrl) return;
      setSelectedId((cur) => (cur === STREAMING_EPISODE_ID ? record.id : cur));
      const audio = audioRef.current;
      if (!audio) return;
      if (playingIdRef.current !== STREAMING_EPISODE_ID && !continuePlayback) {
        return;
      }
      setPlayingId(record.id);
      setCurrentTime(seekSec);
      setAudioDuration(record.duration_sec ?? 0);
      pendingSeekRef.current = seekSec > 0 ? seekSec : null;
      audio.src = fullUrl;
      audio.defaultPlaybackRate = playbackRate;
      audio.load();
      audio.playbackRate = playbackRate;
      if (continuePlayback) {
        void audio.play().catch(() => {
          // Ignore autoplay block on handoff.
        });
      } else {
        setIsPlaying(false);
      }
    },
    [playbackRate, revokeStreamTurns],
  );

  const handleStreamTurnEnded = useCallback(() => {
    const meta = streamMetaRef.current;
    if (!meta) {
      setIsPlaying(false);
      return;
    }
    const nextIdx = streamCurrentIdxRef.current + 1;
    if (meta.completedRecord && meta.completedUrl) {
      if (nextIdx >= meta.totalTurns) {
        finalizeStreamingHandoff(false, 0);
        return;
      }
      const nextSeg = streamTurnsRef.current.get(nextIdx);
      const nextOffset = nextSeg ? nextSeg.startOffsetSec : 0;
      clearStreamPauseTimer();
      streamPauseTimerRef.current = window.setTimeout(() => {
        streamPauseTimerRef.current = null;
        finalizeStreamingHandoff(true, nextOffset);
      }, meta.pauseMs);
      return;
    }

    if (nextIdx >= meta.totalTurns) {
      streamWaitingRef.current = true;
      setIsPlaying(false);
      setStreamEpisode((cur) => (cur ? { ...cur, waitingForTurn: true } : cur));
      return;
    }

    const nextSeg = streamTurnsRef.current.get(nextIdx);
    if (nextSeg) {
      clearStreamPauseTimer();
      streamPauseTimerRef.current = window.setTimeout(() => {
        streamPauseTimerRef.current = null;
        void playStreamTurn(nextIdx);
      }, meta.pauseMs);
    } else {
      streamWaitingRef.current = true;
      setIsPlaying(false);
      setStreamEpisode((cur) => (cur ? { ...cur, waitingForTurn: true } : cur));
    }
  }, [clearStreamPauseTimer, finalizeStreamingHandoff, playStreamTurn]);

  // On-demand audio loader: fetches audio ONLY when the user explicitly plays or downloads!
  const ensureAudioUrl = useCallback(
    async (episode: PodcastRecord): Promise<string | null> => {
      const existing = urlsRef.current[episode.id];
      if (existing) return existing;
      setLoadingAudioId(episode.id);
      setError(null);
      try {
        const api = await client.mediaProxyCommands();
        const blob = await api.fetchMediaBlob(episode.handle);
        const url = URL.createObjectURL(blob);
        urlsRef.current[episode.id] = url;
        setAudioUrls((prev) => ({ ...prev, [episode.id]: url }));
        return url;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : zh
              ? "加载播客音频失败"
              : "Failed to load podcast audio",
        );
        return null;
      } finally {
        setLoadingAudioId((cur) => (cur === episode.id ? null : cur));
      }
    },
    [client, zh],
  );

  async function playEpisode(episode: PodcastRecord, seekToSec?: number) {
    setSelectedId(episode.id);
    const audio = audioRef.current;
    if (!audio) return;

    if (episode.id === STREAMING_EPISODE_ID) {
      if (
        playingId === STREAMING_EPISODE_ID &&
        seekToSec === undefined &&
        !audio.paused
      ) {
        audio.pause();
        return;
      }
      if (
        playingId === STREAMING_EPISODE_ID &&
        audio.src &&
        seekToSec === undefined
      ) {
        try {
          await audio.play();
        } catch {
          // ignore autoplay error
        }
        return;
      }
      const startIdx = Math.max(0, streamCurrentIdxRef.current);
      if (streamTurnsRef.current.has(startIdx)) {
        await playStreamTurn(startIdx);
      } else if (streamTurnsRef.current.has(0)) {
        await playStreamTurn(0);
      }
      return;
    }

    clearStreamPauseTimer();

    // Toggle pause if already playing this episode and no explicit seek requested
    if (playingId === episode.id && seekToSec === undefined && !audio.paused) {
      audio.pause();
      return;
    }

    const url = await ensureAudioUrl(episode);
    if (!url) return;

    if (playingId !== episode.id || audio.src !== url) {
      setPlayingId(episode.id);
      setCurrentTime(seekToSec ?? 0);
      setAudioDuration(episode.duration_sec ?? 0);
      pendingSeekRef.current = seekToSec ?? null;
      audio.src = url;
      audio.defaultPlaybackRate = playbackRate;
      audio.load();
      audio.playbackRate = playbackRate;
    } else if (seekToSec !== undefined) {
      audio.currentTime = Math.max(
        0,
        Math.min(seekToSec, audio.duration || seekToSec),
      );
      setCurrentTime(audio.currentTime);
    }

    try {
      await audio.play();
    } catch {
      // Browser autoplay restriction or interrupted play
    }
  }

  function skipBy(deltaSec: number) {
    const audio = audioRef.current;
    if (!audio || !activeEpisode || playingId !== activeEpisode.id) return;
    if (isViewingStreaming) {
      const nextIdx = Math.max(
        0,
        streamCurrentIdxRef.current + (deltaSec >= 0 ? 1 : -1),
      );
      if (streamTurnsRef.current.has(nextIdx)) {
        void playStreamTurn(nextIdx);
      }
      return;
    }
    const maxDur = audio.duration || activeDuration || 0;
    const next = Math.max(0, Math.min(audio.currentTime + deltaSec, maxDur));
    audio.currentTime = next;
    setCurrentTime(next);
  }

  function seekTo(sec: number) {
    if (!activeEpisode) return;
    if (isViewingStreaming) {
      for (const seg of streamTurnsRef.current.values()) {
        if (
          sec >= seg.startOffsetSec &&
          sec <= seg.startOffsetSec + seg.durationSec + 0.5
        ) {
          void playStreamTurn(seg.index);
          return;
        }
      }
      return;
    }
    const audio = audioRef.current;
    if (!audio || playingId !== activeEpisode.id) {
      void playEpisode(activeEpisode, sec);
      return;
    }
    audio.currentTime = sec;
    setCurrentTime(sec);
  }

  async function handleDownloadEpisode(episode: PodcastRecord) {
    const url = await ensureAudioUrl(episode);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = episode.filename;
    a.click();
  }

  async function commitRename(id: string) {
    const trimmed = renameDraft.trim();
    setRenamingTarget(null);
    if (!trimmed) return;
    const current = podcasts.find((p) => p.id === id);
    if (!current || cleanEpisodeTitle(current.title) === trimmed) return;
    setError(null);
    try {
      const api = await client.mediaProxyCommands();
      const updated = await api.renamePodcast(id, trimmed);
      setPodcasts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, title: updated.title } : p)),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : zh
            ? "重命名播客失败"
            : "Failed to rename episode",
      );
    }
  }

  function openFineTuneForEpisode(episode: PodcastRecord) {
    studioAgent.resetConversation();
    setDraftTx((cur) =>
      updateCommittedDraft(
        cur,
        {
          title: cleanEpisodeTitle(episode.title),
          content: formatTurnsToScript(episode.turns),
          sessionId: null,
          noteContext: null,
        },
        { clearUndo: true, cancelPending: true },
      ),
    );
    setStageMode("studio");
  }

  function openFreshComposer() {
    if (drafting || generating) {
      setVoicesDrawerOpen(false);
      setStageMode("studio");
      return;
    }
    studioAgent.resetConversation();
    writeScopedStudioDraft(draftScope, null);
    setDraftTx(createStudioDraftState(emptyStudioDraftSnapshot()));
    setRefinePrompt("");
    setError(null);
    setStageMode("studio");
  }

  async function toggleCloneRecord() {
    if (recordingClone) {
      cloneRecorderRef.current?.stop();
      return;
    }
    setError(null);
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        zh
          ? "浏览器麦克风不可用，请直接上传 5–15 秒音频文件。"
          : "Browser microphone recording is unavailable; upload a 5–15s audio clip instead.",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      cloneStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      cloneChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) cloneChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        cloneStreamRef.current = null;
        cloneRecorderRef.current = null;
        const type = recorder.mimeType || "audio/webm";
        const blob = new Blob(cloneChunksRef.current, { type });
        cloneChunksRef.current = [];
        setRecordingClone(false);
        if (blob.size > 0) {
          setCloneClip({
            blob,
            filename: `clone-sample-${Date.now()}.webm`,
          });
        }
      };
      cloneRecorderRef.current = recorder;
      setRecordingClone(true);
      recorder.start();
    } catch {
      setRecordingClone(false);
      setError(
        zh
          ? "麦克风权限被拒绝，请检查浏览器权限或直接上传音频。"
          : "Microphone access denied. Check permissions or upload an audio clip.",
      );
    }
  }

  async function submitVoiceClone() {
    if (!cloneClip || !cloneName.trim()) return;
    setCloneBusy(true);
    setError(null);
    try {
      const api = await client.mediaProxyCommands();
      const registered = await api.registerVoice({
        audio: cloneClip.blob,
        filename: cloneClip.filename,
        name: cloneName.trim(),
        lang: cloneLang,
      });
      const refreshed = await api.listVoices();
      setVoices(refreshed);
      setHostAVoice(registered.id);
      setCloneName("");
      setCloneClip(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : zh
            ? "克隆音色注册失败"
            : "Voice cloning failed",
      );
    } finally {
      setCloneBusy(false);
    }
  }

  async function handleDeleteVoice(id: string) {
    setError(null);
    setConfirmDeleteVoiceId(null);
    try {
      const api = await client.mediaProxyCommands();
      await api.deleteVoice(id);
      const refreshed = await api.listVoices();
      setVoices(refreshed);
      applyDefaultHosts(refreshed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : zh
            ? "删除音色失败"
            : "Failed to delete voice",
      );
    }
  }

  async function handleFineTuneSubmit(
    instructionText: string,
    shortLabel?: string,
  ) {
    const trimmed = instructionText.trim();
    if (!trimmed || drafting || generating) return;
    const hostALabel = voices.find((v) => v.id === hostAVoice)?.name;
    const hostBLabel = voices.find((v) => v.id === hostBVoice)?.name;
    const hasScript = Boolean(script.trim());
    const autoTitle = !title.trim() ? trimmed.slice(0, 36) : undefined;
    const result = await runLlmDraft({
      ...(noteContext?.notes.length ? { sourceNotes: noteContext.notes } : {}),
      ...(hasScript ? { currentScript: script } : {}),
      ...(autoTitle ? { stagedTitle: autoTitle } : {}),
      instruction: trimmed,
      epTitle:
        title.trim() ||
        noteContext?.title ||
        (zh ? "定制播客" : "Custom Podcast"),
      targetLang: speechLang,
      ...(hostALabel ? { hostALabel } : {}),
      ...(hostBLabel ? { hostBLabel } : {}),
      clearBefore: false,
      statusLabel: hasScript
        ? zh
          ? "Octos 正在按你的指令微调播客脚本…"
          : "Octos is fine-tuning the podcast script…"
        : zh
          ? "Octos 正在按你的主题创作播客脚本…"
          : "Octos is drafting your podcast script…",
      logEntry: shortLabel || trimmed,
    });
    if (result) {
      setRefinePrompt("");
    }
  }

  async function handleGenerate(override?: {
    title?: string;
    script?: string;
  }) {
    const rawScript = override?.script ?? script;
    const rawTitle = override?.title ?? title;
    const turns = parseDialogueScript(
      rawScript,
      hostAVoice,
      hostBVoice,
      speechLang,
    );
    if (turns.length === 0 || generating) return;
    setGenerating(true);
    setError(null);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const labelFor = (id: string) =>
      voices.find((v) => v.id === id)?.name ?? id;
    const episodeTitle =
      cleanEpisodeTitle(rawTitle) || (zh ? "双人播客节目" : "Two-Host Podcast");
    const hostALabel = labelFor(hostAVoice);
    const hostBLabel = labelFor(hostBVoice);
    const createdAt = Math.floor(Date.now() / 1000);
    revokeStreamTurns();
    streamMetaRef.current = {
      pauseMs,
      totalTurns: turns.length,
    };
    setGeneratingJob({
      title: episodeTitle,
      turnCount: turns.length,
      readyTurns: 0,
      hostALabel,
      hostBLabel,
      format: responseFormat,
    });
    setStreamEpisode({
      id: STREAMING_EPISODE_ID,
      title: episodeTitle,
      hostALabel,
      hostBLabel,
      pauseMs,
      turns,
      totalTurns: turns.length,
      readyCount: 0,
      readyDurationSec: 0,
      currentTurnIdx: -1,
      waitingForTurn: false,
      createdAt,
    });

    try {
      const api = await client.mediaProxyCommands();
      const result = await api.streamPodcast({
        turns,
        pause_ms: pauseMs,
        response_format: responseFormat,
        title: episodeTitle,
        host_a_label: hostALabel,
        host_b_label: hostBLabel,
        signal: controller.signal,
        onTurn: (turn) => {
          if (controller.signal.aborted) return;
          const turnUrl = URL.createObjectURL(turn.blob);
          let offset = 0;
          const pauseSec = pauseMs / 1000;
          for (let i = 0; i < turn.index; i += 1) {
            const prev = streamTurnsRef.current.get(i);
            if (prev) offset += prev.durationSec + pauseSec;
          }
          streamTurnsRef.current.set(turn.index, {
            index: turn.index,
            url: turnUrl,
            durationSec: turn.duration_sec,
            startOffsetSec: offset,
          });
          const readyCount = streamTurnsRef.current.size;
          const readyDurationSec = offset + turn.duration_sec;
          setGeneratingJob((cur) =>
            cur ? { ...cur, readyTurns: readyCount } : cur,
          );
          setStreamEpisode((cur) =>
            cur
              ? {
                  ...cur,
                  readyCount,
                  readyDurationSec,
                }
              : cur,
          );

          // Start streaming playback the moment Turn 1 arrives!
          if (turn.index === 0) {
            setStageMode("listen");
            void playStreamTurn(0);
          } else if (
            streamWaitingRef.current &&
            playingIdRef.current === STREAMING_EPISODE_ID &&
            streamCurrentIdxRef.current + 1 === turn.index
          ) {
            void playStreamTurn(turn.index);
          }
        },
      });
      const blob = await api.fetchMediaBlob(result.handle, controller.signal);
      const url = URL.createObjectURL(blob);
      const record: PodcastRecord = result.podcast ?? {
        id: result.id ?? `pod_${Date.now()}`,
        title: episodeTitle,
        handle: result.handle,
        filename: result.filename,
        mime_type: result.mime_type,
        size_bytes: result.size_bytes ?? blob.size,
        duration_sec: result.duration_sec ?? 0,
        turn_count: result.turn_count,
        host_a_label: labelFor(hostAVoice),
        host_b_label: labelFor(hostBVoice),
        turns,
        created_at: createdAt,
      };
      urlsRef.current[record.id] = url;
      setAudioUrls((prev) => ({ ...prev, [record.id]: url }));
      setPodcasts((prev) => [
        record,
        ...prev.filter((item) => item.id !== record.id),
      ]);

      const audio = audioRef.current;
      const activelyStreamingNow =
        playingIdRef.current === STREAMING_EPISODE_ID &&
        audio !== null &&
        !audio.paused &&
        !audio.ended;

      if (streamMetaRef.current) {
        streamMetaRef.current.completedRecord = record;
        streamMetaRef.current.completedUrl = url;
      }

      if (activelyStreamingNow) {
        // Defer swap until the natural pause at the end of the current turn
        // so playback never glitches mid-sentence.
        setStreamEpisode((cur) =>
          cur ? { ...cur, completedRecord: record } : cur,
        );
      } else {
        finalizeStreamingHandoff(false, 0);
        setSelectedId(record.id);
        setStageMode("listen");
      }
    } catch (err) {
      if (controller.signal.aborted) {
        if (playingIdRef.current === STREAMING_EPISODE_ID && audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute("src");
          setPlayingId(null);
          setIsPlaying(false);
        }
        revokeStreamTurns();
        setStreamEpisode(null);
        setSelectedId((cur) =>
          cur === STREAMING_EPISODE_ID ? (podcasts[0]?.id ?? null) : cur,
        );
      } else {
        revokeStreamTurns();
        setStreamEpisode(null);
        setError(
          err instanceof Error
            ? err.message
            : zh
              ? "播客合成失败"
              : "Podcast synthesis failed",
        );
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setGenerating(false);
      setGeneratingJob(null);
    }
  }

  async function handleDeleteEpisode(id: string) {
    setError(null);
    setConfirmDeleteEpId(null);
    try {
      const api = await client.mediaProxyCommands();
      await api.deletePodcast(id);
      if (playingId === id && audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
        setPlayingId(null);
        setIsPlaying(false);
      }
      const url = urlsRef.current[id];
      if (url) {
        URL.revokeObjectURL(url);
        delete urlsRef.current[id];
      }
      setAudioUrls((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setPodcasts((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (selectedId === id) setSelectedId(next[0]?.id ?? null);
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : zh
            ? "删除播客失败"
            : "Failed to delete episode",
      );
    }
  }

  useEffect(() => {
    const pending = pendingAutoGenRef.current;
    if (!pending || !hostAVoice || !hostBVoice || generating) return;
    pendingAutoGenRef.current = null;
    void handleGenerate({ title: pending.title, script: pending.script });
  }, [hostAVoice, hostBVoice, generating, initialSeed?.nonce]);

  const parsedTurns = parseDialogueScript(
    script,
    hostAVoice,
    hostBVoice,
    speechLang,
  );
  const runningTool = studioAgent.activeTools.find((tl) => !tl.done);
  const livePodcastItem: PodcastLiveStatus | null = useMemo(() => {
    if (!drafting && !generating) return null;
    if (generating) {
      const liveTitle =
        cleanEpisodeTitle(generatingJob?.title || title) ||
        (zh ? "双人播客节目" : "Two-Host Podcast");
      const turnsCount = generatingJob?.turnCount ?? parsedTurns.length;
      const readyTurns = generatingJob?.readyTurns ?? 0;
      const hostA =
        generatingJob?.hostALabel ||
        voices.find((v) => v.id === hostAVoice)?.name ||
        "Host A";
      const hostB =
        generatingJob?.hostBLabel ||
        voices.find((v) => v.id === hostBVoice)?.name ||
        "Host B";
      const fmt = (generatingJob?.format ?? responseFormat).toUpperCase();
      return {
        phase: "synthesizing",
        title: liveTitle,
        elapsedSec,
        detail:
          readyTurns > 0
            ? zh
              ? `流式边合边播 ${readyTurns}/${turnsCount} 轮 · ${hostA} & ${hostB}`
              : `Streaming ${readyTurns}/${turnsCount} turns · ${hostA} & ${hostB}`
            : `${turnsCount} ${zh ? "轮对话" : "turns"} · ${hostA} & ${hostB} · ${fmt}`,
      };
    }
    const liveTitle =
      cleanEpisodeTitle(title || noteContext?.title || "") ||
      (zh ? "正在创作新播客…" : "Drafting new episode…");
    let detail: string;
    if (runningTool) {
      const progress = runningTool.progress ? ` · ${runningTool.progress}` : "";
      detail = zh
        ? `正在执行 ${runningTool.name}${progress}`
        : `Running ${runningTool.name}${progress}`;
    } else if (studioAgent.reasoningActive) {
      detail = zh
        ? "Octos 正在深度思考脚本结构…"
        : "Octos is thinking through the episode…";
    } else {
      detail =
        draftLabel ||
        (zh
          ? "Octos 正在流式撰写双人播客脚本…"
          : "Octos is streaming the two-host script…");
    }
    return {
      phase: "drafting",
      title: liveTitle,
      elapsedSec: draftElapsedSec,
      detail,
    };
  }, [
    draftElapsedSec,
    draftLabel,
    drafting,
    elapsedSec,
    generating,
    generatingJob,
    hostAVoice,
    hostBVoice,
    noteContext?.title,
    parsedTurns.length,
    responseFormat,
    runningTool,
    studioAgent.reasoningActive,
    title,
    voices,
    zh,
  ]);

  useEffect(() => {
    onLiveStatusChange?.(livePodcastItem);
  }, [livePodcastItem, onLiveStatusChange]);
  const customVoices = voices.filter((v) => !v.builtin);
  const totalDurationSec = podcasts.reduce(
    (sum, ep) => sum + (ep.duration_sec ?? 0),
    0,
  );

  function handleLanguageChange(next: PodcastSpeechLanguage) {
    setSpeechLang(next);
    writeStoredPodcastLanguage(next);
    if ((noteContext || script.trim()) && !drafting && !generating) {
      const hostALabel = voices.find((v) => v.id === hostAVoice)?.name;
      const hostBLabel = voices.find((v) => v.id === hostBVoice)?.name;
      void runLlmDraft({
        ...(noteContext?.notes.length
          ? { sourceNotes: noteContext.notes }
          : {}),
        ...(script.trim() && !noteContext ? { currentScript: script } : {}),
        epTitle: title.trim() || noteContext?.title || "Podcast",
        targetLang: next,
        ...(hostALabel ? { hostALabel } : {}),
        ...(hostBLabel ? { hostBLabel } : {}),
        clearBefore: false,
        statusLabel: zh
          ? "Octos 正在按所选语种重写播客脚本…"
          : "Octos is rewriting the script in the selected language…",
        logEntry: zh ? `切换语种：${next}` : `Language: ${next}`,
      });
    }
  }

  const activeEpNumber = activeEpisode
    ? (episodeNumberMap.get(activeEpisode.id) ?? 1)
    : 1;

  return (
    <div className={styles.root} data-podcast-studio="root">
      {/* Bound HTML5 audio element (controlled by custom podcast player bar; zero eager fetches) */}
      <audio
        ref={audioRef}
        className={styles.hiddenAudio}
        preload="metadata"
        onPlay={(e) => {
          e.currentTarget.playbackRate = playbackRate;
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          if (playingIdRef.current === STREAMING_EPISODE_ID) {
            handleStreamTurnEnded();
          } else {
            setIsPlaying(false);
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          el.defaultPlaybackRate = playbackRate;
          el.playbackRate = playbackRate;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setAudioDuration(el.duration);
          }
          if (pendingSeekRef.current !== null) {
            el.currentTime = Math.min(
              pendingSeekRef.current,
              el.duration || pendingSeekRef.current,
            );
            setCurrentTime(el.currentTime);
            pendingSeekRef.current = null;
          }
        }}
      />

      {/* Podcast Show Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          {voicesDrawerOpen || (stageMode === "studio" && activeEpisode) ? (
            <button
              type="button"
              className={styles.backBtn}
              data-podcast-back-btn="true"
              onClick={() => {
                if (voicesDrawerOpen) {
                  setVoicesDrawerOpen(false);
                } else if (stageMode === "studio" && activeEpisode) {
                  setStageMode("listen");
                }
              }}
              aria-label={
                voicesDrawerOpen
                  ? zh
                    ? "关闭音色库"
                    : "Close Voices"
                  : zh
                    ? "返回收听"
                    : "Back to Listen"
              }
            >
              <ArrowLeftIcon size={14} />
              <span>
                {voicesDrawerOpen
                  ? zh
                    ? "返回"
                    : "Back"
                  : zh
                    ? "返回收听"
                    : "Episodes"}
              </span>
            </button>
          ) : null}
          <span className={styles.brandMark}>
            <PodcastGlyph />
          </span>
          <div className={styles.headingGroup}>
            <h1 className={styles.title}>{zh ? "播客" : "Podcasts"}</h1>
            <p className={styles.subtitle}>
              {podcasts.length > 0
                ? zh
                  ? `共 ${podcasts.length} 期节目 · 总时长 ${formatDuration(totalDurationSec)} · Qwen3-TTS`
                  : `${podcasts.length} episodes · ${formatDuration(totalDurationSec)} total · Qwen3-TTS`
                : zh
                  ? "双人播客制作与节目库 · Qwen3-TTS"
                  : "Two-Host Podcast Library & Script Studio · Qwen3-TTS"}
            </p>
          </div>
        </div>
        <div className={styles.headerRight}>
          <button
            type="button"
            className={
              voicesDrawerOpen
                ? `${styles.headerBtn} ${styles.headerBtnActive}`
                : styles.headerBtn
            }
            data-podcast-voices-toggle="true"
            onClick={() => setVoicesDrawerOpen((v) => !v)}
          >
            {zh
              ? `音色库 (${customVoices.length})`
              : `Voices (${customVoices.length})`}
          </button>
          <button
            type="button"
            className={styles.newEpBtn}
            data-podcast-new-episode="true"
            onClick={openFreshComposer}
          >
            <PlusIcon size={14} />
            <span>{zh ? "新建单集" : "New Episode"}</span>
          </button>
        </div>
      </header>

      {/* Collapsible Cloned Voice Library & Cloning Manager (kept cleanly off main composer!) */}
      {voicesDrawerOpen ? (
        <section
          className={styles.voicesDrawer}
          data-podcast-voices-drawer="open"
          aria-label={zh ? "音色库与声音克隆" : "Voice Library & Cloning"}
        >
          <div className={styles.voicesDrawerHead}>
            <div>
              <strong>
                {zh ? "音色库与声音克隆" : "Voice Library & Cloning"}
              </strong>
              <p className={styles.voicesDrawerHint}>
                {zh
                  ? "管理已克隆的自定义主持人音色，或录制/上传 5–15 秒干净人声新增音色。"
                  : "Manage cloned host voices or record/upload a clean 5–15s reference clip."}
              </p>
            </div>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={() => setVoicesDrawerOpen(false)}
            >
              {zh ? "收起" : "Close"}
            </button>
          </div>

          <div className={styles.voicesDrawerGrid}>
            <div className={styles.voicesListPane}>
              <span className={styles.drawerSubLabel}>
                {zh
                  ? `已克隆音色 (${customVoices.length})`
                  : `Cloned voices (${customVoices.length})`}
              </span>
              {customVoices.length === 0 ? (
                <p className={styles.mutedLine}>
                  {zh ? "暂无克隆音色" : "No cloned voices yet."}
                </p>
              ) : (
                <ul className={styles.voiceManagerList}>
                  {customVoices.map((v) => (
                    <li key={v.id} className={styles.voiceManagerItem}>
                      <div className={styles.voiceManagerInfo}>
                        <span className={styles.voiceAvatar}>
                          {hostInitial(v.name, "V")}
                        </span>
                        <div>
                          <div className={styles.voiceManagerName}>
                            ★ {v.name}
                          </div>
                          <div className={styles.voiceManagerMeta}>
                            {v.lang}
                            {v.duration_sec
                              ? zh
                                ? ` · 参考样本 ${v.duration_sec}s`
                                : ` · ${v.duration_sec}s reference sample`
                              : ""}
                          </div>
                        </div>
                      </div>
                      {canCloneVoice ? (
                        confirmDeleteVoiceId === v.id ? (
                          <div className={styles.inlineConfirm}>
                            <button
                              type="button"
                              className={styles.dangerMiniBtn}
                              onClick={() => void handleDeleteVoice(v.id)}
                            >
                              {zh ? "确认删除" : "Delete"}
                            </button>
                            <button
                              type="button"
                              className={styles.ghostBtn}
                              onClick={() => setConfirmDeleteVoiceId(null)}
                            >
                              {zh ? "取消" : "Cancel"}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={styles.iconBtn}
                            aria-label={
                              zh
                                ? `删除音色 ${v.name}`
                                : `Delete voice ${v.name}`
                            }
                            onClick={() => setConfirmDeleteVoiceId(v.id)}
                          >
                            <TrashIcon size={13} />
                          </button>
                        )
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {canCloneVoice ? (
              <div className={styles.cloneFormPane}>
                <span className={styles.drawerSubLabel}>
                  {zh ? "新增声音克隆" : "Clone a new voice"}
                </span>
                <div className={styles.cloneFields}>
                  <input
                    id={cloneNameId}
                    type="text"
                    className={styles.input}
                    placeholder={zh ? "音色名称（例如：窦文涛）" : "Voice name"}
                    value={cloneName}
                    onChange={(e) => setCloneName(e.target.value)}
                  />
                  <select
                    id={cloneLangId}
                    className={styles.select}
                    aria-label={zh ? "音色语言" : "Voice language"}
                    value={cloneLang}
                    onChange={(e) =>
                      setCloneLang(
                        e.target.value === "English" ? "English" : "Chinese",
                      )
                    }
                  >
                    <option value="Chinese">{zh ? "中文" : "Chinese"}</option>
                    <option value="English">{zh ? "英文" : "English"}</option>
                  </select>
                </div>
                <div className={styles.cloneActions}>
                  <button
                    type="button"
                    className={
                      recordingClone
                        ? `${styles.secondaryBtn} ${styles.recordingBtn}`
                        : styles.secondaryBtn
                    }
                    disabled={cloneBusy}
                    onClick={() => void toggleCloneRecord()}
                  >
                    {recordingClone
                      ? zh
                        ? "停止录音"
                        : "Stop"
                      : zh
                        ? "录制 5–15 秒"
                        : "Record 5–15s"}
                  </button>
                  <input
                    ref={cloneFileRef}
                    type="file"
                    accept="audio/*"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setCloneClip({ blob: file, filename: file.name });
                      }
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={cloneBusy}
                    onClick={() => cloneFileRef.current?.click()}
                  >
                    <UploadIcon size={12} />
                    {zh ? "上传音频" : "Upload audio"}
                  </button>
                  <button
                    type="button"
                    className={styles.primaryMiniBtn}
                    disabled={cloneBusy || !cloneClip || !cloneName.trim()}
                    onClick={() => void submitVoiceClone()}
                  >
                    {cloneBusy
                      ? zh
                        ? "注册中…"
                        : "Saving…"
                      : zh
                        ? "保存音色"
                        : "Save voice"}
                  </button>
                </div>
                {cloneClip ? (
                  <p className={styles.mutedLine}>
                    {zh ? "已就绪：" : "Ready: "} {cloneClip.filename} (
                    {formatBytes(cloneClip.blob.size)})
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {error || studioAgent.error ? (
        <div className={styles.errorBanner} role="alert">
          <span>{error || studioAgent.error}</span>
          <button
            type="button"
            className={styles.ghostBtn}
            onClick={() => {
              setError(null);
              studioAgent.clearError();
            }}
          >
            {zh ? "关闭" : "Dismiss"}
          </button>
        </div>
      ) : null}

      <div className={styles.workspace}>
        {/* LEFT RAIL: Authentic Podcast Episodes Feed & Content Management */}
        <aside
          className={styles.libraryRail}
          aria-label={zh ? "播客节目列表" : "Podcast episodes"}
        >
          <div className={styles.libraryControls}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder={
                zh
                  ? "搜索节目标题、主播或内容…"
                  : "Search episodes, hosts, transcript…"
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <div className={styles.filterRow}>
              <div className={styles.filterPills} role="group">
                {(
                  [
                    ["all", zh ? "全部" : "All"],
                    ["zh", "中文"],
                    ["en", "EN"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={
                      langFilter === key
                        ? `${styles.filterPill} ${styles.filterPillActive}`
                        : styles.filterPill
                    }
                    onClick={() => setLangFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <select
                className={styles.sortSelect}
                aria-label={zh ? "排序方式" : "Sort episodes"}
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value === "longest" ? "longest" : "newest")
                }
              >
                <option value="newest">{zh ? "最新" : "Newest"}</option>
                <option value="longest">{zh ? "时长" : "Longest"}</option>
              </select>
            </div>
          </div>

          <div className={styles.episodeFeed}>
            {livePodcastItem ? (
              <article
                data-podcast-live-item="true"
                data-podcast-live-phase={livePodcastItem.phase}
                className={`${styles.liveEpisodeRow} ${stageMode === "studio" ? styles.liveEpisodeRowActive : ""}`}
                onClick={() => {
                  setVoicesDrawerOpen(false);
                  if (streamEpisode && streamEpisode.readyCount > 0) {
                    setSelectedId(STREAMING_EPISODE_ID);
                    setStageMode("listen");
                  } else {
                    setStageMode("studio");
                  }
                }}
              >
                <div className={styles.liveArtwork} aria-hidden="true">
                  <span className={styles.liveArtSpinner} />
                  <span className={styles.liveArtLabel}>
                    {livePodcastItem.phase === "synthesizing" ? "TTS" : "AI"}
                  </span>
                </div>

                <div className={styles.episodeBody}>
                  <div className={styles.episodeMetaLine}>
                    <span className={styles.liveBadge}>
                      <span
                        className={styles.liveBadgeDot}
                        aria-hidden="true"
                      />
                      {livePodcastItem.phase === "synthesizing"
                        ? zh
                          ? "语音合成中"
                          : "Synthesizing"
                        : zh
                          ? "AI 撰写脚本中"
                          : "Drafting"}
                    </span>
                    <span className={styles.liveTimer}>
                      {livePodcastItem.elapsedSec}s
                    </span>
                  </div>

                  <h3 className={styles.episodeRowTitle}>
                    {livePodcastItem.title}
                  </h3>

                  {livePodcastItem.detail ? (
                    <p className={styles.liveDetail}>
                      {livePodcastItem.detail}
                    </p>
                  ) : null}

                  <div className={styles.episodeRowFoot}>
                    <span className={styles.liveOpenHint}>
                      {stageMode === "studio"
                        ? zh
                          ? "正在右侧工作室实时生成"
                          : "Live in Studio"
                        : zh
                          ? "点击切回实时生成视图"
                          : "Click to open live studio"}
                    </span>
                    <div
                      className={styles.liveRowActions}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {stageMode !== "studio" ? (
                        <button
                          type="button"
                          className={styles.liveJumpBtn}
                          data-podcast-live-jump="true"
                          onClick={() => {
                            setVoicesDrawerOpen(false);
                            setStageMode("studio");
                          }}
                        >
                          {zh ? "查看" : "Open"}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={styles.liveStopBtn}
                        data-podcast-live-stop="true"
                        disabled={!generating && studioAgent.interrupting}
                        onClick={() => {
                          if (generating) {
                            abortRef.current?.abort();
                          } else {
                            studioAgent.stop();
                          }
                        }}
                      >
                        {!generating && studioAgent.interrupting
                          ? zh
                            ? "停止中"
                            : "Stopping"
                          : zh
                            ? "停止"
                            : "Stop"}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ) : null}

            {loadingLibrary ? (
              <p className={styles.feedEmpty}>
                {zh ? "正在加载节目库…" : "Loading episodes…"}
              </p>
            ) : filteredPodcasts.length === 0 ? (
              livePodcastItem && podcasts.length === 0 ? null : (
                <div className={styles.feedEmpty}>
                  <p>
                    {podcasts.length === 0
                      ? zh
                        ? "还没有单集节目。点击右上角「新建单集」，或在笔记下直接点 Podcast。"
                        : "No episodes yet. Click New Episode or launch Podcast from any Note."
                      : zh
                        ? "没有匹配的节目。"
                        : "No episodes match your filter."}
                  </p>
                  {podcasts.length > 0 ? (
                    <button
                      type="button"
                      className={styles.ghostBtn}
                      onClick={() => {
                        setSearchQuery("");
                        setLangFilter("all");
                      }}
                    >
                      {zh ? "清空筛选" : "Reset filters"}
                    </button>
                  ) : null}
                </div>
              )
            ) : (
              filteredPodcasts.map((ep) => {
                const epNum = episodeNumberMap.get(ep.id) ?? 1;
                const cleanTitle = cleanEpisodeTitle(ep.title);
                const selected = activeEpisode?.id === ep.id;
                const thisPlaying = playingId === ep.id && isPlaying;
                const thisLoading = loadingAudioId === ep.id;
                const langTag = episodeLanguageTag(ep);
                const preview = ep.turns
                  .map((turn) => turn.text)
                  .join(" ")
                  .slice(0, 140);

                return (
                  <article
                    key={ep.id}
                    data-episode-row={ep.id}
                    className={`${styles.episodeRow} ${selected && stageMode === "listen" ? styles.episodeRowActive : ""}`}
                    onClick={() => {
                      setSelectedId(ep.id);
                      setStageMode("listen");
                    }}
                  >
                    <button
                      type="button"
                      className={styles.artPlayBtn}
                      aria-label={
                        thisPlaying
                          ? zh
                            ? `暂停 ${cleanTitle}`
                            : `Pause ${cleanTitle}`
                          : zh
                            ? `播放 ${cleanTitle}`
                            : `Play ${cleanTitle}`
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        setStageMode("listen");
                        void playEpisode(ep);
                      }}
                    >
                      <EpisodeArtwork
                        id={ep.id}
                        epNumber={epNum}
                        size="sm"
                        playing={thisPlaying}
                      />
                      <span className={styles.artHoverPlay}>
                        {thisLoading ? (
                          <span className={styles.miniSpinner} />
                        ) : thisPlaying ? (
                          <PauseGlyph size={16} />
                        ) : (
                          <PlayGlyph size={16} />
                        )}
                      </span>
                    </button>

                    <div className={styles.episodeBody}>
                      <div className={styles.episodeMetaLine}>
                        <span className={styles.epBadge}>
                          EP {String(epNum).padStart(2, "0")}
                        </span>
                        <span>{formatEpisodeDate(ep.created_at, zh)}</span>
                        <span>·</span>
                        <span>{formatDuration(ep.duration_sec)}</span>
                        <span className={styles.langTag}>
                          {langTag === "zh" ? "中" : "EN"}
                        </span>
                      </div>

                      {renamingTarget?.id === ep.id &&
                      renamingTarget.surface === "list" ? (
                        <input
                          type="text"
                          className={styles.inlineRenameInput}
                          value={renameDraft}
                          autoFocus
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => void commitRename(ep.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void commitRename(ep.id);
                            } else if (e.key === "Escape") {
                              setRenamingTarget(null);
                            }
                          }}
                        />
                      ) : (
                        <h3 className={styles.episodeRowTitle}>{cleanTitle}</h3>
                      )}

                      {preview ? (
                        <p className={styles.episodeRowExcerpt}>{preview}</p>
                      ) : null}

                      <div className={styles.episodeRowFoot}>
                        <span className={styles.episodeHosts}>
                          {ep.host_a_label} · {ep.host_b_label}
                        </span>
                        <div
                          className={styles.rowActions}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {confirmDeleteEpId === ep.id ? (
                            <div className={styles.inlineConfirm}>
                              <button
                                type="button"
                                className={styles.dangerMiniBtn}
                                onClick={() => void handleDeleteEpisode(ep.id)}
                              >
                                {zh ? "删除" : "Delete"}
                              </button>
                              <button
                                type="button"
                                className={styles.ghostBtn}
                                onClick={() => setConfirmDeleteEpId(null)}
                              >
                                {zh ? "取消" : "Cancel"}
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                className={styles.rowIconBtn}
                                title={zh ? "重命名单集" : "Rename episode"}
                                aria-label={
                                  zh
                                    ? `重命名 ${cleanTitle}`
                                    : `Rename ${cleanTitle}`
                                }
                                onClick={() => {
                                  setRenamingTarget({
                                    id: ep.id,
                                    surface: "list",
                                  });
                                  setRenameDraft(cleanTitle);
                                }}
                              >
                                <PencilIcon size={12} />
                              </button>
                              <button
                                type="button"
                                className={styles.rowIconBtn}
                                title={
                                  zh
                                    ? "在脚本工作室中精调再创作"
                                    : "Fine-tune script in Studio"
                                }
                                aria-label={
                                  zh
                                    ? `精调 ${cleanTitle}`
                                    : `Fine-tune ${cleanTitle}`
                                }
                                onClick={() => openFineTuneForEpisode(ep)}
                              >
                                <SparkIcon size={12} />
                              </button>
                              <button
                                type="button"
                                className={styles.rowIconBtn}
                                title={zh ? "删除单集" : "Delete episode"}
                                aria-label={
                                  zh
                                    ? `删除 ${cleanTitle}`
                                    : `Delete ${cleanTitle}`
                                }
                                onClick={() => setConfirmDeleteEpId(ep.id)}
                              >
                                <TrashIcon size={12} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT STAGE: Clean Switch between "Listen" (Now Playing + Synced Transcript) and "Script & Fine-Tune Studio" */}
        <main className={styles.mainStage}>
          <div className={styles.stageModeBar} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={stageMode === "listen"}
              className={
                stageMode === "listen"
                  ? `${styles.modeTab} ${styles.modeTabActive}`
                  : styles.modeTab
              }
              data-podcast-tab="listen"
              disabled={!activeEpisode}
              onClick={() => setStageMode("listen")}
            >
              {zh ? "收听与逐字稿" : "Listen & Transcript"}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stageMode === "studio"}
              className={
                stageMode === "studio"
                  ? `${styles.modeTab} ${styles.modeTabActive}`
                  : styles.modeTab
              }
              data-podcast-tab="studio"
              onClick={() => setStageMode("studio")}
            >
              <SparkIcon size={12} />
              {zh ? "脚本创作与精调" : "Script & Fine-Tune"}
              {livePodcastItem ? (
                <span
                  className={styles.tabLiveStatus}
                  data-podcast-tab-live="true"
                >
                  <span className={styles.tabLiveDot} aria-hidden="true" />
                  <span className={styles.tabLiveTimer}>
                    {livePodcastItem.elapsedSec}s
                  </span>
                </span>
              ) : null}
            </button>
          </div>

          {stageMode === "listen" && activeEpisode ? (
            <div
              className={styles.listenView}
              data-podcast-listen="root"
              tabIndex={-1}
              onKeyDown={(e) => {
                const tag = (e.target as HTMLElement | null)?.tagName;
                if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
                  return;
                }
                if (e.key === " " && tag !== "BUTTON") {
                  e.preventDefault();
                  void playEpisode(activeEpisode);
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  skipBy(-15);
                } else if (e.key === "ArrowRight") {
                  e.preventDefault();
                  skipBy(15);
                }
              }}
            >
              <section className={styles.nowPlayingHero}>
                <button
                  type="button"
                  className={styles.heroArtBtn}
                  aria-label={
                    playingId === activeEpisode.id && isPlaying
                      ? zh
                        ? "暂停当前单集"
                        : "Pause episode"
                      : zh
                        ? "播放当前单集"
                        : "Play episode"
                  }
                  onClick={() => void playEpisode(activeEpisode)}
                >
                  <EpisodeArtwork
                    id={activeEpisode.id}
                    epNumber={activeEpNumber}
                    size="lg"
                    playing={playingId === activeEpisode.id && isPlaying}
                  />
                  <span className={styles.artHoverPlay}>
                    {loadingAudioId === activeEpisode.id ? (
                      <span className={styles.playSpinner} />
                    ) : playingId === activeEpisode.id && isPlaying ? (
                      <PauseGlyph size={24} />
                    ) : (
                      <PlayGlyph size={24} />
                    )}
                  </span>
                </button>
                <div className={styles.heroContent}>
                  <div className={styles.heroEyebrow}>
                    {isViewingStreaming && streamEpisode ? (
                      <>
                        <span
                          className={styles.liveBadge}
                          data-podcast-streaming-badge="true"
                        >
                          <span
                            className={styles.liveBadgeDot}
                            aria-hidden="true"
                          />
                          {streamEpisode.completedRecord
                            ? zh
                              ? "已全部合成 · 播放结束无缝切换完整版"
                              : "All turns ready · Switching seamlessly"
                            : zh
                              ? `流式边合边播 · 已就绪 ${streamEpisode.readyCount}/${streamEpisode.totalTurns} 轮`
                              : `Streaming live · ${streamEpisode.readyCount}/${streamEpisode.totalTurns} turns ready`}
                        </span>
                        <span>·</span>
                        <span>
                          {activeEpisode.host_a_label} &amp;{" "}
                          {activeEpisode.host_b_label}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>
                          EP {String(activeEpNumber).padStart(2, "0")}
                        </span>
                        <span>·</span>
                        <span>
                          {formatEpisodeDate(activeEpisode.created_at, zh)}
                        </span>
                        <span>·</span>
                        <span>
                          {activeEpisode.host_a_label} &amp;{" "}
                          {activeEpisode.host_b_label}
                        </span>
                        <span>·</span>
                        <span>{formatBytes(activeEpisode.size_bytes)}</span>
                      </>
                    )}
                  </div>

                  {renamingTarget?.id === activeEpisode.id &&
                  renamingTarget.surface === "hero" ? (
                    <input
                      type="text"
                      className={styles.heroRenameInput}
                      value={renameDraft}
                      autoFocus
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={() => void commitRename(activeEpisode.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void commitRename(activeEpisode.id);
                        } else if (e.key === "Escape") {
                          setRenamingTarget(null);
                        }
                      }}
                    />
                  ) : (
                    <div className={styles.heroTitleRow}>
                      <h2 className={styles.heroTitle}>
                        {cleanEpisodeTitle(activeEpisode.title)}
                      </h2>
                      {!isViewingStreaming ? (
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={zh ? "重命名当前单集" : "Rename episode"}
                          onClick={() => {
                            setRenamingTarget({
                              id: activeEpisode.id,
                              surface: "hero",
                            });
                            setRenameDraft(
                              cleanEpisodeTitle(activeEpisode.title),
                            );
                          }}
                        >
                          <PencilIcon size={13} />
                        </button>
                      ) : null}
                    </div>
                  )}

                  <div className={styles.heroActions}>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => openFineTuneForEpisode(activeEpisode)}
                    >
                      <SparkIcon size={12} />
                      {zh ? "精调脚本再创作" : "Fine-tune script"}
                    </button>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => {
                        const text = activeEpisode.turns
                          .map((turn, idx) => {
                            const who =
                              (turn.speaker ?? "")
                                .toLowerCase()
                                .includes("b") || idx % 2 === 1
                                ? activeEpisode.host_b_label
                                : activeEpisode.host_a_label;
                            return `${who}: ${turn.text}`;
                          })
                          .join("\n");
                        void navigator.clipboard?.writeText(text).then(() => {
                          setCopied(true);
                          window.setTimeout(() => setCopied(false), 1600);
                        });
                      }}
                    >
                      <CopyIcon size={12} />
                      {copied
                        ? zh
                          ? "已复制逐字稿"
                          : "Copied"
                        : zh
                          ? "复制逐字稿"
                          : "Copy transcript"}
                    </button>
                    {!isViewingStreaming ? (
                      <button
                        type="button"
                        className={styles.actionBtn}
                        onClick={() =>
                          void handleDownloadEpisode(activeEpisode)
                        }
                      >
                        <DownloadIcon size={12} />
                        {activeEpisode.mime_type.includes("wav")
                          ? "WAV"
                          : "MP3"}
                      </button>
                    ) : generating ? (
                      <button
                        type="button"
                        className={styles.liveStopBtn}
                        data-podcast-streaming-stop="true"
                        onClick={() => abortRef.current?.abort()}
                      >
                        {zh ? "停止合成" : "Stop streaming"}
                      </button>
                    ) : null}
                  </div>
                </div>
              </section>

              {/* Custom Studio Podcast Player Bar */}
              <section
                className={styles.playerBar}
                data-podcast-player="controls"
                aria-label={zh ? "播客播放器" : "Podcast player"}
              >
                <div className={styles.transportBtns}>
                  <button
                    type="button"
                    className={styles.skipBtn}
                    title={zh ? "后退 15 秒" : "Back 15s"}
                    aria-label={zh ? "后退 15 秒" : "Skip back 15 seconds"}
                    onClick={() => skipBy(-15)}
                  >
                    <SkipBack15Glyph />
                  </button>
                  <button
                    type="button"
                    className={styles.mainPlayBtn}
                    data-podcast-play-btn="true"
                    aria-label={
                      playingId === activeEpisode.id && isPlaying
                        ? zh
                          ? "暂停"
                          : "Pause"
                        : zh
                          ? "播放"
                          : "Play"
                    }
                    onClick={() => void playEpisode(activeEpisode)}
                  >
                    {loadingAudioId === activeEpisode.id ? (
                      <span className={styles.playSpinner} />
                    ) : playingId === activeEpisode.id && isPlaying ? (
                      <PauseGlyph size={18} />
                    ) : (
                      <PlayGlyph size={18} />
                    )}
                  </button>
                  <button
                    type="button"
                    className={styles.skipBtn}
                    title={zh ? "快进 15 秒" : "Forward 15s"}
                    aria-label={zh ? "快进 15 秒" : "Skip forward 15 seconds"}
                    onClick={() => skipBy(15)}
                  >
                    <SkipFwd15Glyph />
                  </button>
                </div>

                <div className={styles.scrubberWrap}>
                  <span className={styles.timeCode}>
                    {formatDuration(activeTime)}
                  </span>
                  <input
                    type="range"
                    className={styles.scrubber}
                    min={0}
                    max={Math.max(activeDuration, 1)}
                    step={0.1}
                    value={Math.min(activeTime, Math.max(activeDuration, 1))}
                    aria-label={zh ? "播放进度" : "Playback progress"}
                    onChange={(e) => seekTo(Number(e.target.value))}
                  />
                  <span className={styles.timeCode}>
                    {formatDuration(activeDuration)}
                  </span>
                </div>

                <button
                  type="button"
                  className={styles.speedBtn}
                  title={zh ? "切换倍速" : "Playback speed"}
                  onClick={() => {
                    const idx = SPEED_OPTIONS.indexOf(
                      playbackRate as (typeof SPEED_OPTIONS)[number],
                    );
                    const next =
                      SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]!;
                    setPlaybackRate(next);
                  }}
                >
                  {playbackRate}×
                </button>
              </section>

              {/* Synced Interactive Transcript */}
              <section className={styles.transcriptStage}>
                <div className={styles.transcriptStageHead}>
                  <span className={styles.transcriptHeading}>
                    {zh
                      ? `节目逐字稿 · ${activeEpisode.turns.length} 轮对话`
                      : `Transcript · ${activeEpisode.turns.length} turns`}
                  </span>
                  <span className={styles.transcriptHint}>
                    {isViewingStreaming && streamEpisode
                      ? zh
                        ? `第 1 轮到达即已开播 · 已就绪 ${streamEpisode.readyCount}/${streamEpisode.totalTurns} 轮`
                        : `Playing live from Turn 1 · ${streamEpisode.readyCount}/${streamEpisode.totalTurns} turns ready`
                      : activeUrl
                        ? zh
                          ? "点击任意一句跳转播放"
                          : "Click any line to seek"
                        : zh
                          ? "按需加载音频 · 点击播放或任意一句开始收听"
                          : "On-demand audio · Click Play or any line to listen"}
                  </span>
                </div>

                <ol className={styles.transcriptList}>
                  {timedTurns.map((item, idx) => {
                    const isB =
                      (item.turn.speaker ?? "").toLowerCase().includes("b") ||
                      idx % 2 === 1;
                    const speakerLabel = isB
                      ? activeEpisode.host_b_label
                      : activeEpisode.host_a_label;
                    const isCurrent = idx === activeTurnIndex;
                    const streamTurnReady =
                      !isViewingStreaming || streamTurnsRef.current.has(idx);
                    return (
                      <li key={idx}>
                        <button
                          type="button"
                          disabled={!streamTurnReady}
                          className={`${styles.turnCard} ${isCurrent ? styles.turnCardActive : ""}`}
                          onClick={() => {
                            if (isViewingStreaming) {
                              void playStreamTurn(idx);
                            } else {
                              void playEpisode(activeEpisode, item.startSec);
                            }
                          }}
                        >
                          <span
                            className={
                              isB ? styles.turnAvatarB : styles.turnAvatarA
                            }
                          >
                            {hostInitial(speakerLabel, isB ? "B" : "A")}
                          </span>
                          <div className={styles.turnBody}>
                            <div className={styles.turnMeta}>
                              <span
                                className={
                                  isB
                                    ? styles.turnSpeakerB
                                    : styles.turnSpeakerA
                                }
                              >
                                {speakerLabel}
                              </span>
                              <span className={styles.turnStamp}>
                                {streamTurnReady
                                  ? formatDuration(item.startSec)
                                  : zh
                                    ? "合成中…"
                                    : "Synthesizing…"}
                              </span>
                            </div>
                            <p className={styles.turnText}>{item.turn.text}</p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>
          ) : (
            /* STUDIO TAB: Script Editor + Interactive Octos Fine-Tune Composer + Pinned Generate Bar */
            <div className={styles.studioView} data-podcast-composer="root">
              <div className={styles.studioScroll}>
                {/* Compact Cast & Language Strip (NO cluttered 9s/15s voice chips!) */}
                <div className={styles.castStrip}>
                  <label className={styles.compactField} htmlFor={hostAId}>
                    <span className={styles.compactLabel}>
                      {zh ? "主持人 A" : "Host A"}
                    </span>
                    <select
                      id={hostAId}
                      className={styles.select}
                      value={hostAVoice}
                      disabled={generating}
                      onChange={(e) => setHostAVoice(e.target.value)}
                    >
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} {!v.builtin ? "★" : ""}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    className={styles.swapBtn}
                    disabled={generating}
                    title={zh ? "互换主持人" : "Swap hosts"}
                    onClick={() => {
                      const prevA = hostAVoice;
                      setHostAVoice(hostBVoice);
                      setHostBVoice(prevA);
                    }}
                  >
                    ⇄
                  </button>

                  <label className={styles.compactField} htmlFor={hostBId}>
                    <span className={styles.compactLabel}>
                      {zh ? "主持人 B" : "Host B"}
                    </span>
                    <select
                      id={hostBId}
                      className={styles.select}
                      value={hostBVoice}
                      disabled={generating}
                      onChange={(e) => setHostBVoice(e.target.value)}
                    >
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} {!v.builtin ? "★" : ""}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className={styles.compactField} htmlFor={langId}>
                    <span className={styles.compactLabel}>
                      {zh ? "语种" : "Language"}
                    </span>
                    <select
                      id={langId}
                      className={styles.select}
                      data-podcast-lang-select="studio"
                      value={speechLang}
                      disabled={generating}
                      onChange={(e) =>
                        handleLanguageChange(
                          e.target.value as PodcastSpeechLanguage,
                        )
                      }
                    >
                      {PODCAST_LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {zh ? opt.labelZh : opt.labelEn}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    className={
                      audioSettingsOpen
                        ? `${styles.ghostBtn} ${styles.ghostBtnActive}`
                        : styles.ghostBtn
                    }
                    onClick={() => setAudioSettingsOpen((v) => !v)}
                  >
                    {zh ? "音频参数" : "Audio"} ▾
                  </button>
                </div>

                {audioSettingsOpen ? (
                  <div className={styles.audioSettingsBar}>
                    <label className={styles.inlineSetting} htmlFor={pauseId}>
                      <span>{zh ? "换人停顿" : "Turn pause"}</span>
                      <select
                        id={pauseId}
                        className={styles.select}
                        value={String(pauseMs)}
                        disabled={generating}
                        onChange={(e) => setPauseMs(Number(e.target.value))}
                      >
                        <option value="200">
                          {zh ? "200ms · 紧凑" : "200ms · Tight"}
                        </option>
                        <option value="320">
                          {zh ? "320ms · 自然" : "320ms · Natural"}
                        </option>
                        <option value="500">
                          {zh ? "500ms · 从容" : "500ms · Relaxed"}
                        </option>
                      </select>
                    </label>
                    <label className={styles.inlineSetting} htmlFor={formatId}>
                      <span>{zh ? "输出格式" : "Format"}</span>
                      <select
                        id={formatId}
                        className={styles.select}
                        value={responseFormat}
                        disabled={generating}
                        onChange={(e) =>
                          setResponseFormat(
                            e.target.value === "wav" ? "wav" : "mp3",
                          )
                        }
                      >
                        <option value="mp3">MP3 (160 kbps)</option>
                        <option value="wav">WAV (Lossless)</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className={styles.ghostBtn}
                      onClick={() => setVoicesDrawerOpen(true)}
                    >
                      {zh ? "管理克隆音色…" : "Manage cloned voices…"}
                    </button>
                  </div>
                ) : null}

                {/* Episode Title */}
                <div className={styles.field}>
                  <label htmlFor={titleId} className={styles.label}>
                    {zh ? "单集标题" : "Episode title"}
                  </label>
                  <input
                    id={titleId}
                    type="text"
                    className={styles.input}
                    placeholder={
                      zh
                        ? "输入单集标题（留空则自动使用主题命名）"
                        : "Enter episode title (optional)"
                    }
                    value={title}
                    disabled={generating}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                {/* Dialogue Script Editor */}
                <div className={styles.field}>
                  <div className={styles.fieldHead}>
                    <label htmlFor={scriptId} className={styles.label}>
                      {zh
                        ? "双人对话脚本（可直接编辑，或用下方 Octos 对话框精调）"
                        : "Dialogue script (edit directly or fine-tune with Octos below)"}
                    </label>
                    <div className={styles.scriptMetaRight}>
                      {scriptHistory.length > 0 ? (
                        <button
                          type="button"
                          className={styles.undoBtn}
                          data-podcast-undo-btn="true"
                          disabled={drafting || generating}
                          onClick={() =>
                            setDraftTx((cur) => undoCommittedDraft(cur))
                          }
                        >
                          {zh
                            ? `撤销上版 (${scriptHistory.length})`
                            : `Undo (${scriptHistory.length})`}
                        </button>
                      ) : null}
                      <span className={styles.metaHint}>
                        {noteContext
                          ? zh
                            ? `基于 ${noteContext.count} 条笔记 · ${parsedTurns.length} 轮`
                            : `${noteContext.count} note(s) · ${parsedTurns.length} turns`
                          : zh
                            ? `${parsedTurns.length} 轮对话`
                            : `${parsedTurns.length} turns`}
                      </span>
                    </div>
                  </div>

                  {drafting ? (
                    <div
                      className={styles.draftingBanner}
                      role="status"
                      aria-live="polite"
                    >
                      <span className={styles.draftingDot} aria-hidden="true" />
                      <span className={styles.draftingText}>
                        {(() => {
                          const runningTool = studioAgent.activeTools.find(
                            (tl) => !tl.done,
                          );
                          if (runningTool) {
                            const detail = runningTool.progress
                              ? ` · ${runningTool.progress}`
                              : "";
                            return zh
                              ? `Octos 正在执行 ${runningTool.name}${detail}… ${draftElapsedSec}s`
                              : `Octos running ${runningTool.name}${detail}… ${draftElapsedSec}s`;
                          }
                          if (studioAgent.reasoningActive) {
                            return zh
                              ? `Octos 正在深度思考… ${draftElapsedSec}s`
                              : `Octos is thinking… ${draftElapsedSec}s`;
                          }
                          return `${
                            draftLabel ||
                            (zh
                              ? "Octos 正在流式生成播客脚本…"
                              : "Octos is streaming the podcast script…")
                          } ${draftElapsedSec}s`;
                        })()}
                      </span>
                      <button
                        type="button"
                        className={styles.stopMiniBtn}
                        data-podcast-stop-btn="true"
                        disabled={studioAgent.interrupting}
                        onClick={studioAgent.stop}
                      >
                        {studioAgent.interrupting
                          ? zh
                            ? "正在停止…"
                            : "Stopping…"
                          : zh
                            ? "停止"
                            : "Stop"}
                      </button>
                    </div>
                  ) : null}

                  {studioAgent.reconnecting ? (
                    <div
                      className={styles.draftingBanner}
                      role="status"
                      aria-live="polite"
                    >
                      <span className={styles.draftingDot} aria-hidden="true" />
                      <span className={styles.draftingText}>
                        {zh
                          ? "连接中断，正在通过主会话通道自动重连并恢复当前草稿…"
                          : "Connection dropped — reconnecting and restoring Studio session state…"}
                      </span>
                    </div>
                  ) : null}

                  {studioAgent.turnRecovery ? (
                    <div className={styles.approvalBar} role="alert">
                      <span>
                        {studioAgent.turnRecovery.phase === "checking"
                          ? zh
                            ? "正在向服务端确认上一轮脚本任务状态…"
                            : "Checking server status of the interrupted Studio turn…"
                          : studioAgent.turnRecovery.message ||
                            (zh
                              ? "重连后未能确认上一轮脚本任务结果。"
                              : "Could not confirm the previous Studio turn outcome after reconnect.")}
                      </span>
                      <div className={styles.inlineConfirm}>
                        <button
                          type="button"
                          className={styles.primaryMiniBtn}
                          disabled={
                            studioAgent.turnRecovery.phase === "checking"
                          }
                          onClick={studioAgent.retryTurnRecovery}
                        >
                          {zh ? "重新检查" : "Retry check"}
                        </button>
                        <button
                          type="button"
                          className={styles.ghostBtn}
                          onClick={studioAgent.continueWithoutTurn}
                        >
                          {zh ? "放弃并继续" : "Continue"}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <textarea
                    id={scriptId}
                    className={styles.scriptTextarea}
                    rows={6}
                    placeholder={
                      drafting
                        ? zh
                          ? "正在根据所选笔记与语种生成双人对话脚本…"
                          : "Drafting spoken two-host dialogue…"
                        : zh
                          ? "Host A: 开场抛出话题...\nHost B: 接话追问与延展...\n\n也可以留空，直接在下方「AI 脚本精调框」输入你想聊的主题一键生成。"
                          : "Host A: Opening thought...\nHost B: Follow-up perspective...\n\nOr leave empty and describe a topic in the AI Fine-Tune Composer below."
                    }
                    value={script}
                    disabled={generating || drafting}
                    onChange={(e) => setScript(e.target.value)}
                  />

                  {!script.trim() && !drafting ? (
                    <div className={styles.starterRow}>
                      <span className={styles.starterHint}>
                        {zh ? "或试试示例：" : "Or start from a sample:"}
                      </span>
                      {STARTER_SAMPLES.map((sample) => (
                        <button
                          key={sample.id}
                          type="button"
                          className={styles.starterLink}
                          onClick={() => {
                            setDraftTx((cur) =>
                              updateCommittedDraft(
                                cur,
                                {
                                  title: useZhSamples
                                    ? sample.titleZh
                                    : sample.titleEn,
                                  content: useZhSamples
                                    ? sample.scriptZh
                                    : sample.scriptEn,
                                  noteContext: null,
                                },
                                { cancelPending: true },
                              ),
                            );
                          }}
                        >
                          {useZhSamples ? sample.labelZh : sample.labelEn}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                {/* Interactive Octos Script Fine-Tune Composer (real OUP session + OASP + tools + memory!) */}
                <section
                  className={styles.finetuneCard}
                  data-podcast-finetune-composer="root"
                  aria-label={
                    zh
                      ? "Octos 脚本精调对话框"
                      : "Octos Script Fine-Tune Composer"
                  }
                >
                  <div className={styles.finetuneHead}>
                    <span className={styles.finetuneTitle}>
                      <SparkIcon size={13} />
                      {zh
                        ? "Octos 脚本精调对话框（OASP · 工具与上下文全打通）"
                        : "Octos Script Composer (OASP · Tools & Workspace)"}
                    </span>
                    <div className={styles.agentToolbar}>
                      {studioAgent.messages.length > 0 ? (
                        <button
                          type="button"
                          className={styles.ghostBtn}
                          disabled={drafting}
                          onClick={() => {
                            studioAgent.resetConversation();
                          }}
                        >
                          {zh ? "新对话" : "New chat"}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {studioAgent.messages.length > 0 ||
                  studioAgent.activeTools.length > 0 ? (
                    <div
                      ref={agentThreadRef}
                      className={styles.agentThread}
                      data-podcast-agent-thread="true"
                    >
                      {studioAgent.messages.slice(-4).map((msg) => (
                        <div
                          key={msg.id}
                          className={
                            msg.role === "user"
                              ? styles.agentMsgUser
                              : styles.agentMsgAssistant
                          }
                        >
                          <span className={styles.agentMsgRole}>
                            {msg.role === "user"
                              ? zh
                                ? "你"
                                : "You"
                              : "Octos"}
                          </span>
                          <div className={styles.agentMsgBody}>
                            {msg.tools && msg.tools.length > 0 ? (
                              <div className={styles.toolPills}>
                                {msg.tools.map((tl) => (
                                  <span key={tl.id} className={styles.toolPill}>
                                    {tl.ok ? "✓" : "!"} {tl.name}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                            {msg.appliedSummary ? (
                              <span className={styles.refineTag}>
                                ✓ {msg.appliedSummary}
                              </span>
                            ) : (
                              <p className={styles.agentMsgText}>{msg.text}</p>
                            )}
                          </div>
                        </div>
                      ))}
                      {drafting && studioAgent.activeTools.length > 0 ? (
                        <div className={styles.toolPills}>
                          {studioAgent.activeTools.map((tl) => (
                            <span key={tl.id} className={styles.toolPill}>
                              {tl.done ? (tl.ok ? "✓" : "!") : "⋯"} {tl.name}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {studioAgent.pendingApproval ? (
                    <div className={styles.approvalBar} role="alert">
                      <span>
                        {zh
                          ? `Octos 请求执行工具：${studioAgent.pendingApproval.toolName}`
                          : `Octos requests tool approval: ${studioAgent.pendingApproval.toolName}`}
                      </span>
                      <div className={styles.inlineConfirm}>
                        <button
                          type="button"
                          className={styles.primaryMiniBtn}
                          onClick={() =>
                            void studioAgent.respondApproval(
                              "approve",
                              "session",
                            )
                          }
                        >
                          {zh ? "允许本次会话" : "Allow session"}
                        </button>
                        <button
                          type="button"
                          className={styles.ghostBtn}
                          onClick={() =>
                            void studioAgent.respondApproval("deny")
                          }
                        >
                          {zh ? "拒绝" : "Deny"}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className={styles.finetuneChips}>
                    {REFINE_CHIPS.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        className={styles.finetuneChip}
                        data-podcast-refine-chip={chip.id}
                        disabled={
                          drafting ||
                          generating ||
                          (!script.trim() && !noteContext)
                        }
                        onClick={() =>
                          void handleFineTuneSubmit(
                            zh ? chip.promptZh : chip.promptEn,
                            zh ? chip.labelZh : chip.labelEn,
                          )
                        }
                      >
                        {zh ? chip.labelZh : chip.labelEn}
                      </button>
                    ))}
                  </div>

                  <div className={styles.finetuneComposerRow}>
                    <textarea
                      id={refineId}
                      className={styles.finetuneInput}
                      data-podcast-finetune-input="true"
                      rows={2}
                      placeholder={
                        script.trim()
                          ? zh
                            ? "直接对 Octos 下达精调指令（支持读工作区报告/联网查证，例如：“结合 report.md 第 3 章把窦文涛的话改犀利点，扩成 6 轮”）· Enter 发送"
                            : 'Ask Octos to refine (can read workspace files & search web, e.g. "Pull metrics from report.md and sharpen Host B") · Enter to send'
                          : zh
                            ? "直接告诉 Octos 想聊什么主题或引用哪个文件，一键流式生成双人播客脚本 · Enter 发送"
                            : "Tell Octos what topic or workspace file to turn into a two-host podcast · Enter to send"
                      }
                      value={refinePrompt}
                      disabled={drafting || generating}
                      onChange={(e) => setRefinePrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !e.shiftKey &&
                          !e.nativeEvent.isComposing
                        ) {
                          e.preventDefault();
                          void handleFineTuneSubmit(refinePrompt);
                        }
                      }}
                    />
                    {drafting ? (
                      <button
                        type="button"
                        className={styles.finetuneStopBtn}
                        data-podcast-finetune-stop="true"
                        disabled={studioAgent.interrupting}
                        onClick={studioAgent.stop}
                      >
                        {studioAgent.interrupting
                          ? zh
                            ? "正在停止…"
                            : "Stopping…"
                          : zh
                            ? `停止 (${draftElapsedSec}s)`
                            : `Stop (${draftElapsedSec}s)`}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={styles.finetuneSendBtn}
                        data-podcast-finetune-send="true"
                        disabled={generating || !refinePrompt.trim()}
                        onClick={() => void handleFineTuneSubmit(refinePrompt)}
                      >
                        <SparkIcon size={13} />
                        <span>
                          {script.trim()
                            ? zh
                              ? "微调脚本"
                              : "Refine"
                            : zh
                              ? "AI 起草"
                              : "Draft"}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Notebook-identical Composer Settings Row: Model · Effort · Permission/Network · Web Search */}
                  <StudioComposerToolbar
                    language={language}
                    composerConfig={composerConfig}
                    effort={studioAgent.effort}
                    onEffortChange={studioAgent.setEffort}
                    permission={studioAgent.permission}
                    permissionBusy={studioAgent.permissionBusy}
                    permissionError={studioAgent.permissionError}
                    onPermissionSelect={(next) =>
                      void studioAgent.selectPermission(next)
                    }
                    deepResearch={studioAgent.deepResearch}
                    onDeepResearchChange={studioAgent.setDeepResearch}
                    disabled={drafting || generating}
                  />
                </section>
              </div>

              {/* Pinned Bottom Synthesis Action Bar (always visible in viewport) */}
              <div
                className={styles.studioFooter}
                data-podcast-studio-footer="true"
              >
                <span className={styles.footerSummary}>
                  {generating ? (
                    <span className={styles.footerLiveStatus}>
                      <span className={styles.draftingDot} aria-hidden="true" />
                      {zh
                        ? `正在通过 Qwen3-TTS 合成双人音频（${parsedTurns.length} 轮）· ${elapsedSec}s`
                        : `Synthesizing on Qwen3-TTS (${parsedTurns.length} turns) · ${elapsedSec}s`}
                    </span>
                  ) : (
                    <>
                      {voices.find((v) => v.id === hostAVoice)?.name ||
                        "Host A"}{" "}
                      &amp;{" "}
                      {voices.find((v) => v.id === hostBVoice)?.name ||
                        "Host B"}{" "}
                      · {parsedTurns.length} {zh ? "轮" : "turns"} ·{" "}
                      {responseFormat.toUpperCase()}
                    </>
                  )}
                </span>
                <div className={styles.footerActions}>
                  {generating ? (
                    <button
                      type="button"
                      className={styles.finetuneStopBtn}
                      onClick={() => abortRef.current?.abort()}
                    >
                      {zh ? "取消合成" : "Cancel"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={styles.generateBtn}
                    data-podcast-generate-btn="true"
                    disabled={
                      generating || drafting || parsedTurns.length === 0
                    }
                    onClick={() => void handleGenerate()}
                  >
                    <SparkIcon size={14} />
                    {drafting
                      ? zh
                        ? `AI 处理脚本中… ${draftElapsedSec}s`
                        : `Updating script… ${draftElapsedSec}s`
                      : generating
                        ? zh
                          ? `正在合成播客 (${parsedTurns.length} 轮)… ${elapsedSec}s`
                          : `Synthesizing (${parsedTurns.length} turns)… ${elapsedSec}s`
                        : zh
                          ? "生成双人播客"
                          : "Generate Podcast"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

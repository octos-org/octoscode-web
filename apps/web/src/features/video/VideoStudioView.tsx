import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type {
  OctosUiClient,
  TurnMedia,
} from "@octos-org/octospace-client/protocol";
import type {
  MagiResolution,
  VideoJobRecord,
  VideoJobsSubscription,
  VideoModel,
  VideoRecord,
  VideoSrMode,
  VideoTier,
} from "@octos-org/octospace-client/media-proxy";
import {
  BookOpenIcon,
  CopyIcon,
  DownloadIcon,
  SparkIcon,
  TrashIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { DEEP_RESEARCH_PRESET } from "../notebook/studio-presets.ts";
import { type NoteContextInput } from "../notebook/note-context.ts";
import {
  buildH3DirectorPrompt,
  type H3AudioMode,
  type H3DirectorInteractionMode,
  type H3PromptTemplate,
  type H3ShotPacing,
} from "./h3-director.ts";
import type { MediaStudioSeed } from "../notebook/notebook-generation.ts";
import type { ManagedBackgroundSessionHost } from "../session/use-octos-session.ts";
import { setDraftSkill } from "../skills/draft.ts";
import {
  extractVideoPromptUpdate,
  extractVideoScenePrompt,
  useStudioAgent,
  type StudioComposerConfig,
} from "../podcast/use-studio-agent.ts";
import {
  beginDraftTransaction,
  commitDraftTransaction,
  createStudioDraftState,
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
} from "../podcast/studio-draft-store.ts";
import { StudioComposerToolbar } from "../podcast/StudioComposerToolbar.tsx";
import styles from "./VideoStudioView.module.css";

const H3PromptLibraryModal = lazy(() =>
  import("./H3PromptLibraryModal.tsx").then((m) => ({
    default: m.H3PromptLibraryModal,
  })),
);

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

export interface VideoStudioViewProps {
  client: OctosUiClient;
  sessionHost: ManagedBackgroundSessionHost;
  workspaceRoot?: string | undefined;
  language: "en" | "zh";
  active?: boolean;
  composerConfig?: StudioComposerConfig | undefined;
  initialSeed?: MediaStudioSeed | null;
  onBusyChange?: (busy: boolean) => void;
  onBack?: () => void;
}

const VIDEO_MODELS: readonly {
  id: VideoModel;
  label: string;
  badgeZh: string;
  badgeEn: string;
  metaZh: string;
  metaEn: string;
}[] = [
  {
    id: "minimax-h3",
    label: "MiniMax-H3",
    badgeZh: "常驻极速",
    badgeEn: "Always warm",
    metaZh: "音画同步 · 2 步快渲 · 32kHz 立体声",
    metaEn: "Audio+Video · 2-step fast · 32kHz stereo",
  },
  {
    id: "magi-2",
    label: "Magi-2",
    badgeZh: "OASP 按需",
    badgeEn: "OASP on-demand",
    metaZh: "540p/720p · ANE 超分 + 2x 插帧",
    metaEn: "540p/720p · ANE upscale + 2x FPS",
  },
];

const MAGI_PRESETS: readonly {
  id: string;
  resolution: MagiResolution;
  upscaleAne: boolean;
  labelZh: string;
  labelEn: string;
  metaZh: string;
  metaEn: string;
}[] = [
  {
    id: "540p_ane",
    resolution: "540p",
    upscaleAne: true,
    labelZh: "540p + ANE 超分",
    labelEn: "540p + ANE SR",
    metaZh: "默认推荐 · 清晰流畅",
    metaEn: "Recommended · Sharp & fast",
  },
  {
    id: "540p_native",
    resolution: "540p",
    upscaleAne: false,
    labelZh: "540p 原生",
    labelEn: "540p Native",
    metaZh: "无超分 · 最快出片",
    metaEn: "No SR · Fastest",
  },
  {
    id: "720p_ane",
    resolution: "720p",
    upscaleAne: true,
    labelZh: "720p + ANE 超分",
    labelEn: "720p + ANE SR",
    metaZh: "高细节 · 影院清晰度",
    metaEn: "High detail · Cinema crisp",
  },
  {
    id: "720p_native",
    resolution: "720p",
    upscaleAne: false,
    labelZh: "720p 原生",
    labelEn: "720p Native",
    metaZh: "原生高清 · 细节均衡",
    metaEn: "Native HD · Balanced",
  },
];

function isLiveJob(job: VideoJobRecord): boolean {
  return (
    job.status === "queued" ||
    job.status === "running" ||
    job.status === "downloading"
  );
}

const VIDEO_MODEL_STORAGE_KEY = "octoscode-web.video-model";

function readStoredVideoModel(): VideoModel {
  try {
    const raw = window.localStorage.getItem(VIDEO_MODEL_STORAGE_KEY);
    return raw === "magi-2" ? "magi-2" : "minimax-h3";
  } catch {
    return "minimax-h3";
  }
}

function writeStoredVideoModel(model: VideoModel): void {
  try {
    window.localStorage.setItem(VIDEO_MODEL_STORAGE_KEY, model);
  } catch {
    // ignore storage errors
  }
}

const TIER_OPTIONS: readonly {
  id: VideoTier;
  shortLabel: string;
  shortLabelZh: string;
  label: string;
  resolution: string;
  detail: string;
  meta: string;
  labelZh: string;
  detailZh: string;
  metaZh: string;
}[] = [
  {
    id: "realtime_hd",
    shortLabel: "Fast HD",
    shortLabelZh: "实时高清",
    label: "Realtime HD",
    resolution: "768×448 → 1536×896",
    detail: "Fastest · ~16s",
    meta: "768×448 → 1536×896 · Fastest (~16s)",
    labelZh: "实时高清",
    detailZh: "极速出片 · 约 16 秒",
    metaZh: "768×448 → 1536×896 · 约 16 秒",
  },
  {
    id: "hd_1080p",
    shortLabel: "1080p",
    shortLabelZh: "1080p",
    label: "HD 1080p",
    resolution: "896×512 → 1792×1024",
    detail: "Dual-ANE 2x SR",
    meta: "896×512 → 1792×1024 · ANE 2x SR",
    labelZh: "1080p 高清",
    detailZh: "双 ANE 神经超分",
    metaZh: "896×512 → 1792×1024 · 双 ANE 超分",
  },
  {
    id: "cinema_768p",
    shortLabel: "768p",
    shortLabelZh: "电影 768p",
    label: "Cinema 768p",
    resolution: "1344×768",
    detail: "Native · Dense detail",
    meta: "Native 1344×768 · Dense detail",
    labelZh: "电影原生 768p",
    detailZh: "原生高细节",
    metaZh: "原生 1344×768 · 高细节",
  },
  {
    id: "uhd_2k",
    shortLabel: "2K UHD",
    shortLabelZh: "2K 超清",
    label: "UHD 2K",
    resolution: "1344×768 → 2688×1536",
    detail: "Maximum fidelity",
    meta: "1344×768 → 2688×1536 · Maximum",
    labelZh: "2K 超清",
    detailZh: "最高画质 · 双 ANE 超分",
    metaZh: "1344×768 → 2688×1536 · 最高画质",
  },
];

const DIAL_CX = 140;
const DIAL_CY = 122;
const DIAL_R = 86;
const DIAL_START_DEG = -102;
const DIAL_END_DEG = 102;

function dialPolar(
  degFromTop: number,
  radius: number,
): { x: number; y: number } {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return {
    x: DIAL_CX + radius * Math.cos(rad),
    y: DIAL_CY + radius * Math.sin(rad),
  };
}

function dialArcPath(startDeg: number, endDeg: number, radius: number): string {
  const start = dialPolar(startDeg, radius);
  const end = dialPolar(endDeg, radius);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function DialGlyph() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.2 11.8a5.8 5.8 0 1 1 9.6 0" />
      <circle cx="8" cy="8.5" r="1.4" />
      <path d="m9 7.5 2.4-2.4" />
    </svg>
  );
}

const DURATIONS = [5, 8, 10, 15] as const;

const SHOT_PACING_OPTIONS: readonly {
  id: H3ShotPacing;
  labelZh: string;
  labelEn: string;
  tipZh: string;
  tipEn: string;
}[] = [
  {
    id: "auto",
    labelZh: "自动分镜",
    labelEn: "Auto shots",
    tipZh: "按时长自动拆分多镜头时间轴与切镜（H3 官方推荐）",
    tipEn: "Timestamped multi-shot storyboard matched to selected duration",
  },
  {
    id: "single_take",
    labelZh: "一镜到底",
    labelEn: "Single take",
    tipZh: "连续长镜头无切镜，适合沉浸推镜与空间穿越",
    tipEn: "Continuous uninterrupted camera move with no cuts",
  },
  {
    id: "fast_cuts",
    labelZh: "卡点快切",
    labelEn: "Fast cuts",
    tipZh: "高频硬切与强节奏景别切换，适合广告/MV/动态图形",
    tipEn:
      "Rhythmic hard cuts and bold framing shifts for promos & motion graphics",
  },
];

const AUDIO_MODE_OPTIONS: readonly {
  id: H3AudioMode;
  labelZh: string;
  labelEn: string;
  tipZh: string;
  tipEn: string;
}[] = [
  {
    id: "ambient_only",
    labelZh: "纯环境音",
    labelEn: "Ambient only",
    tipZh: "只生成物理环境声与音效，自动追加「非叙事性音乐：N/A」屏蔽配乐",
    tipEn: "Diegetic Foley & ambient SFX only (adds non_diegetic_music: N/A)",
  },
  {
    id: "cinematic_score",
    labelZh: "配乐+音效",
    labelEn: "Score + SFX",
    tipZh: "环境音效搭配匹配情绪与切镜节奏的电影配乐",
    tipEn: "Layered ambient SFX paired with rhythmic cinematic score",
  },
  {
    id: "dialogue",
    labelZh: "含对白",
    labelEn: "Dialogue",
    tipZh: "生成精确引号台词并严格匹配镜头秒数，支持 J-cut/L-cut 口型对齐",
    tipEn:
      "Exact quoted spoken dialogue sized to shot duration for natural lip-sync",
  },
];

const COMPOSER_PCT_STORAGE_KEY = "octoscode-web.video-composer-pct";
const DEFAULT_COMPOSER_PCT = 48;
const MIN_COMPOSER_PCT = 30;
const MAX_COMPOSER_PCT = 74;
const MIN_COMPOSER_PX = 320;
const MIN_STAGE_PX = 260;
const SPLIT_HANDLE_PX = 10;

const LAYOUT_PRESETS = [
  {
    id: "editor",
    pct: 68,
    labelZh: "宽创作",
    labelEn: "Wide editor",
    tipZh: "放大左侧分镜创作区，右侧小窗预览视频",
    tipEn: "Wider prompt composer, compact video preview",
  },
  {
    id: "balanced",
    pct: DEFAULT_COMPOSER_PCT,
    labelZh: "均衡",
    labelEn: "Balanced",
    tipZh: "左右均衡分布（48% / 52%）",
    tipEn: "Balanced split view (48% / 52%)",
  },
  {
    id: "stage",
    pct: 34,
    labelZh: "宽看片",
    labelEn: "Wide stage",
    tipZh: "放大右侧视频播放器与成片画廊",
    tipEn: "Larger video viewport and gallery",
  },
] as const;

function clampComposerPct(pct: number): number {
  if (!Number.isFinite(pct)) return DEFAULT_COMPOSER_PCT;
  return Math.round(
    Math.min(MAX_COMPOSER_PCT, Math.max(MIN_COMPOSER_PCT, pct)),
  );
}

function readStoredComposerPct(): number {
  try {
    const raw = window.localStorage.getItem(COMPOSER_PCT_STORAGE_KEY);
    if (!raw) return DEFAULT_COMPOSER_PCT;
    return clampComposerPct(Number(raw));
  } catch {
    return DEFAULT_COMPOSER_PCT;
  }
}

function writeStoredComposerPct(pct: number): void {
  try {
    window.localStorage.setItem(
      COMPOSER_PCT_STORAGE_KEY,
      String(clampComposerPct(pct)),
    );
  } catch {
    // ignore storage quota errors
  }
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function FilmGlyph() {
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
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M7 3v18M17 3v18M3 7.5h4M3 12h18M3 16.5h4M17 7.5h4M17 16.5h4" />
    </svg>
  );
}

/**
 * Full-canvas Video Generation Studio powered by OASP MiniMax-H3 & Magi-2 (MLX
 * video + 32 kHz stereo audio + Dual-ANE SPAN-2x Super-Resolution).
 */
export function VideoStudioView({
  client,
  sessionHost,
  workspaceRoot,
  language,
  active = true,
  composerConfig,
  initialSeed,
  onBusyChange,
}: VideoStudioViewProps) {
  const t = useUiText();
  const zh = language === "zh";
  const titleId = useId();
  const promptId = useId();
  const stepsId = useId();
  const srId = useId();
  const seedId = useId();

  const scopeIdentity = sessionHost.scopeIdentity();
  const draftScope: StudioDraftScope = useMemo(
    () => ({
      endpoint: scopeIdentity.endpoint,
      profileId: scopeIdentity.profileId,
      workspaceRoot: workspaceRoot ?? "",
      kind: "video",
    }),
    [scopeIdentity.endpoint, scopeIdentity.profileId, workspaceRoot],
  );
  const initialSavedDraftRef = useRef(
    initialSeed?.sourceNotes?.length ||
      initialSeed?.sourceMarkdown ||
      initialSeed?.prompt
      ? null
      : readScopedStudioDraft(draftScope),
  );
  const [draftTx, setDraftTx] = useState<StudioDraftTransactionState>(() =>
    createStudioDraftState(
      initialSeed?.sourceNotes?.length || initialSeed?.sourceMarkdown
        ? { title: initialSeed.title ?? "", content: "" }
        : initialSeed?.prompt
          ? { title: initialSeed.title ?? "", content: initialSeed.prompt }
          : initialSavedDraftRef.current,
    ),
  );
  const visibleDraft = visibleStudioDraft(draftTx);
  const title = visibleDraft.title;
  const prompt = visibleDraft.content;
  const noteContext = visibleDraft.noteContext;
  const promptHistory = draftTx.undoStack;
  const setTitle = useCallback(
    (next: string) =>
      setDraftTx((cur) => updateCommittedDraft(cur, { title: next })),
    [],
  );
  const setPrompt = useCallback(
    (next: string) =>
      setDraftTx((cur) => updateCommittedDraft(cur, { content: next })),
    [],
  );
  const [videoModel, setVideoModel] =
    useState<VideoModel>(readStoredVideoModel);
  const [availableModels, setAvailableModels] = useState<string[]>([
    "minimax-h3",
    "magi-2",
  ]);
  const [magiResolution, setMagiResolution] = useState<MagiResolution>("540p");
  const [magiUpscaleAne, setMagiUpscaleAne] = useState<boolean>(true);
  const [magiInterpFps, setMagiInterpFps] = useState<number>(2);
  const [tier, setTier] = useState<VideoTier>("realtime_hd");
  const [seconds, setSeconds] = useState<number>(5);
  const [shotPacing, setShotPacing] = useState<H3ShotPacing>("auto");
  const [audioMode, setAudioMode] = useState<H3AudioMode>("ambient_only");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [stagePromptExpanded, setStagePromptExpanded] = useState(false);
  const [steps, setSteps] = useState<number>(2);
  const [srMode, setSrMode] = useState<VideoSrMode>("ane");
  const [seed, setSeed] = useState<number>(
    () => Math.floor(Math.random() * 900_000) + 1000,
  );
  const [advancedParamsOpen, setAdvancedParamsOpen] = useState(false);
  const [settingsDialOpen, setSettingsDialOpen] = useState(false);
  const [composerPct, setComposerPct] = useState<number>(readStoredComposerPct);
  const [resizingSplit, setResizingSplit] = useState(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const composerScrollRef = useRef<HTMLDivElement | null>(null);
  const advancedPanelRef = useRef<HTMLDivElement | null>(null);
  const dialPopoverRef = useRef<HTMLDivElement | null>(null);
  const dialTriggerRef = useRef<HTMLButtonElement | null>(null);
  const headerModelPillRef = useRef<HTMLButtonElement | null>(null);
  const splitDragRef = useRef<{
    pointerId: number;
    left: number;
    width: number;
  } | null>(null);

  const updateComposerPct = useCallback((nextPct: number) => {
    const clamped = clampComposerPct(nextPct);
    setComposerPct(clamped);
    writeStoredComposerPct(clamped);
  }, []);

  const handleSplitPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const ws = workspaceRef.current;
      if (!ws) return;
      const rect = ws.getBoundingClientRect();
      if (rect.width <= MIN_COMPOSER_PX + MIN_STAGE_PX + SPLIT_HANDLE_PX) {
        return;
      }
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      splitDragRef.current = {
        pointerId: e.pointerId,
        left: rect.left,
        width: rect.width,
      };
      setResizingSplit(true);
    },
    [],
  );

  const handleSplitPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = splitDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const rawPx = e.clientX - drag.left;
      const maxPx = Math.max(
        MIN_COMPOSER_PX,
        drag.width - MIN_STAGE_PX - SPLIT_HANDLE_PX,
      );
      const boundedPx = Math.min(maxPx, Math.max(MIN_COMPOSER_PX, rawPx));
      const pct = clampComposerPct((boundedPx / drag.width) * 100);
      setComposerPct(pct);
    },
    [],
  );

  const finishSplitDrag = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = splitDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      splitDragRef.current = null;
      setResizingSplit(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const rawPx = e.clientX - drag.left;
      const maxPx = Math.max(
        MIN_COMPOSER_PX,
        drag.width - MIN_STAGE_PX - SPLIT_HANDLE_PX,
      );
      const boundedPx = Math.min(maxPx, Math.max(MIN_COMPOSER_PX, rawPx));
      updateComposerPct((boundedPx / drag.width) * 100);
    },
    [updateComposerPct],
  );

  const handleSplitKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        updateComposerPct(composerPct - 4);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        updateComposerPct(composerPct + 4);
      } else if (e.key === "Home") {
        e.preventDefault();
        updateComposerPct(MIN_COMPOSER_PCT);
      } else if (e.key === "End") {
        e.preventDefault();
        updateComposerPct(MAX_COMPOSER_PCT);
      } else if (e.key === "Enter" || e.key === "0") {
        e.preventDefault();
        updateComposerPct(DEFAULT_COMPOSER_PCT);
      }
    },
    [composerPct, updateComposerPct],
  );

  const selectVideoModel = useCallback((next: VideoModel) => {
    setVideoModel(next);
    writeStoredVideoModel(next);
    if (next === "magi-2") {
      setSeconds((cur) => (cur > 10 ? 10 : cur));
    }
  }, []);

  const activeLayoutPreset =
    composerPct >= 60 ? "editor" : composerPct <= 40 ? "stage" : "balanced";
  const isMagi = videoModel === "magi-2";
  const srSummaryLabel = isMagi
    ? `${magiResolution}${magiUpscaleAne ? "+ANE" : ""} · ${magiInterpFps}x FPS`
    : srMode === "ane"
      ? "ANE 2x"
      : srMode === "metal"
        ? "Metal SR"
        : zh
          ? "原生"
          : "Native";

  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});
  const [loadingBlobId, setLoadingBlobId] = useState<string | null>(null);

  const studioAgent = useStudioAgent({
    client,
    sessionHost,
    kind: "video",
    workspaceRoot,
    language,
    initialPermission: composerConfig?.initialPermission,
    permissionEditable: composerConfig?.permissionEditable,
  });
  const drafting = studioAgent.running;
  const draftElapsedSec = studioAgent.elapsedSec;

  // Pushes describe every visible job. Only a submission or an explicit
  // selection in this tab can choose which job its Cancel button controls.
  const [jobs, setJobs] = useState<VideoJobRecord[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const selectionKey = `${studioDraftStorageKey(draftScope)}:selected-video-job`;
  const [trackedId, setTrackedId] = useState<string | null>(null);
  useEffect(() => {
    try {
      setTrackedId(window.sessionStorage.getItem(selectionKey));
    } catch {
      setTrackedId(null);
    }
  }, [selectionKey]);
  const trackJob = useCallback(
    (id: string | null) => {
      setTrackedId(id);
      try {
        if (id) window.sessionStorage.setItem(selectionKey, id);
        else window.sessionStorage.removeItem(selectionKey);
      } catch {
        // In-memory selection still works with storage disabled.
      }
    },
    [selectionKey],
  );

  const liveJobs = jobs?.filter(isLiveJob) ?? [];
  const activeJob = liveJobs.find((job) => job.id === trackedId);
  const activeModelLabel =
    (activeJob?.model ?? videoModel) === "magi-2" ? "Magi-2" : "MiniMax-H3";
  const generating = submitting || Boolean(activeJob);

  useEffect(() => {
    onBusyChange?.(drafting || generating);
  }, [drafting, generating, onBusyChange]);

  useEffect(() => {
    return () => {
      onBusyChange?.(false);
    };
  }, [onBusyChange]);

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

  useEffect(() => {
    if (loadedScopeKeyRef.current === activeScopeKey) return;
    if (studioAgent.running || draftTx.pending) return;
    const prevWorkspace = loadedWorkspaceRef.current;
    loadedScopeKeyRef.current = activeScopeKey;
    loadedWorkspaceRef.current = draftScope.workspaceRoot;
    const scoped = readScopedStudioDraft(draftScope);
    if (
      !prevWorkspace &&
      draftScope.workspaceRoot &&
      !scoped &&
      (draftTx.committed.content.trim() ||
        draftTx.committed.title.trim() ||
        studioAgent.sessionId)
    ) {
      // Keep the user's uncommitted title/prompt, but detach any sessionId
      // opened before workspaceRoot resolved so it cannot collide with the
      // new workspace root.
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
  const [refineInput, setRefineInput] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copilotHistoryOpen, setCopilotHistoryOpen] = useState(true);
  const [copilotAttachments, setCopilotAttachments] = useState<
    Array<{
      id: string;
      name: string;
      size: number;
      status: "uploading" | "ready" | "error";
      media?: TurnMedia;
      error?: string;
    }>
  >([]);
  const copilotFileInputRef = useRef<HTMLInputElement | null>(null);
  const copilotThreadRef = useRef<HTMLDivElement | null>(null);
  const txCounterRef = useRef(0);

  const abortRef = useRef<AbortController | null>(null);
  const urlsRef = useRef<Record<string, string>>({});

  // Auto-scroll Octos Copilot conversation history as messages or tools arrive
  useEffect(() => {
    const el = copilotThreadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [
    studioAgent.messages.length,
    studioAgent.streamingText,
    studioAgent.activeTools.length,
    copilotHistoryOpen,
  ]);

  const handleAddCopilotFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      for (const file of files) {
        const id = `vid_att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        setCopilotAttachments((prev) => [
          ...prev,
          { id, name: file.name, size: file.size, status: "uploading" },
        ]);
        try {
          const uploaded = await studioAgent.uploadMedia(file);
          setCopilotAttachments((prev) =>
            prev.map((item) =>
              item.id === id
                ? { ...item, status: "ready", media: uploaded }
                : item,
            ),
          );
        } catch (err) {
          setCopilotAttachments((prev) =>
            prev.map((item) =>
              item.id === id
                ? {
                    ...item,
                    status: "error",
                    error:
                      err instanceof Error
                        ? err.message
                        : zh
                          ? "上传失败"
                          : "Upload failed",
                  }
                : item,
            ),
          );
        }
      }
    },
    [studioAgent, zh],
  );

  const applyAssistantTextToPrompt = useCallback((rawText: string) => {
    const update = extractVideoPromptUpdate(rawText);
    const nextContent = update?.prompt ?? extractVideoScenePrompt(rawText);
    if (!nextContent) return;
    setDraftTx((cur) =>
      updateCommittedDraft(
        cur,
        { content: nextContent },
        { cancelPending: true },
      ),
    );
  }, []);

  const runVideoPromptDraft = useCallback(
    async (
      sourceNotes: readonly NoteContextInput[],
      vidTitle: string,
      targetLang: "chinese" | "english" | "auto",
      refineOpts?: {
        currentScript?: string;
        instruction?: string;
        stagedTitle?: string;
        stagedNoteContext?: StudioNoteContextSnapshot | null;
        secondsOverride?: number;
        pacingOverride?: H3ShotPacing;
        audioModeOverride?: H3AudioMode;
        styleBlueprint?: { title: string; prompt: string };
        userTypedInstruction?: boolean;
        interactionMode?: H3DirectorInteractionMode;
        media?: readonly TurnMedia[];
        displayLabel?: string;
      },
    ) => {
      const mode: H3DirectorInteractionMode =
        refineOpts?.interactionMode ??
        (refineOpts?.userTypedInstruction ? "copilot" : "storyboard");
      const txId = `vid_tx_${++txCounterRef.current}`;
      setError(null);
      studioAgent.clearError();
      setDraftTx((cur) =>
        beginDraftTransaction(cur, {
          txId,
          ...(refineOpts?.stagedTitle !== undefined
            ? { nextTitle: refineOpts.stagedTitle }
            : {}),
          ...(refineOpts?.stagedNoteContext !== undefined
            ? { nextNoteContext: refineOpts.stagedNoteContext }
            : {}),
          clearBefore: mode === "storyboard" && !refineOpts?.currentScript,
        }),
      );
      const prev = refineOpts?.currentScript?.trim() || "";
      const sampleTextForLang =
        (refineOpts?.userTypedInstruction ? refineOpts.instruction : "") ||
        prev ||
        vidTitle ||
        sourceNotes.map((n) => n.markdown).join("\n") ||
        refineOpts?.instruction ||
        "";
      const resolvedLang: "chinese" | "english" =
        targetLang !== "auto"
          ? targetLang
          : /[\u4e00-\u9fff]/.test(sampleTextForLang)
            ? "chinese"
            : zh
              ? "chinese"
              : "english";
      const useDeepResearch =
        studioAgent.deepResearch && studioAgent.permission.network === "allow";
      const networkPolicyInstruction =
        studioAgent.permission.network === "deny"
          ? "Network access is BLOCKED by the user's permission mode. Do NOT call workflow_run, web_search, web_fetch, or external network tools; work strictly from the provided notes, prompt, and local workspace files."
          : useDeepResearch
            ? 'Deep Research mode is ENABLED: follow the `deep-research` skill and make `workflow_run` (`driver: "web-tools"`, `workflow: "deep_research"`, `next: "continue"`) your FIRST web action to verify real-world visual/technical facts before responding or writing the storyboard.'
            : "You have full Octos tools (web_search, web_fetch, workflow_run deep-research, workspace read_file, memory). Whenever the user asks about real-world events, news, dates/years (e.g. what happened in 2026), factual details, or workspace files, PROACTIVELY call web_search / web_fetch / read_file first to ground your answer in real facts instead of guessing. Only skip tools for pure creative wording or camera adjustments that need no lookup.";
      const rawPrompt = buildH3DirectorPrompt({
        targetLang: resolvedLang,
        seconds: refineOpts?.secondsOverride ?? seconds,
        pacing: refineOpts?.pacingOverride ?? shotPacing,
        audioMode: refineOpts?.audioModeOverride ?? audioMode,
        networkPolicyInstruction,
        interactionMode: mode,
        title: vidTitle,
        ...(prev ? { currentPrompt: prev } : {}),
        ...(sourceNotes.length > 0 ? { sourceNotes } : {}),
        ...(refineOpts?.instruction?.trim()
          ? { instruction: refineOpts.instruction.trim() }
          : {}),
        ...(refineOpts?.styleBlueprint
          ? { styleBlueprint: refineOpts.styleBlueprint }
          : {}),
      });
      const finalPromptText = useDeepResearch
        ? setDraftSkill(
            rawPrompt,
            DEEP_RESEARCH_PRESET.skillName,
            language,
            true,
          )
        : rawPrompt;
      const outcome = await studioAgent.sendTurn({
        displayLabel:
          refineOpts?.displayLabel ||
          refineOpts?.instruction?.trim() ||
          (refineOpts?.styleBlueprint
            ? zh
              ? `套用「${refineOpts.styleBlueprint.title}」风格改写分镜`
              : `Adapt style "${refineOpts.styleBlueprint.title}"`
            : zh
              ? `生成「${vidTitle}」H3 分镜提示词`
              : `Draft H3 storyboard for "${vidTitle}"`),
        promptText: finalPromptText,
        ...(refineOpts?.media && refineOpts.media.length > 0
          ? { media: refineOpts.media }
          : {}),
        onStreamDelta: (accumulated) => {
          if (mode === "copilot") {
            const partial = extractVideoPromptUpdate(accumulated, {
              allowPartial: true,
            });
            if (partial?.prompt) {
              setDraftTx((cur) =>
                updateDraftTransactionPreview(cur, txId, partial.prompt),
              );
            }
          } else {
            const live = extractVideoScenePrompt(accumulated);
            if (live) {
              setDraftTx((cur) =>
                updateDraftTransactionPreview(cur, txId, live),
              );
            }
          }
        },
        onResultSummary: (finalText) => {
          const updated =
            mode === "copilot"
              ? (extractVideoPromptUpdate(finalText)?.prompt ?? null)
              : extractVideoScenePrompt(finalText);
          if (updated) {
            return zh
              ? `已更新分镜提示词（${updated.length} 字）`
              : `Updated scene prompt (${updated.length} chars)`;
          }
          return undefined;
        },
      });
      if (outcome.status !== "completed" || !outcome.text) {
        setDraftTx((cur) => rollbackDraftTransaction(cur, txId));
        return;
      }
      if (mode === "copilot") {
        const parsed = extractVideoPromptUpdate(outcome.text);
        if (parsed?.prompt) {
          setDraftTx((cur) =>
            commitDraftTransaction(cur, txId, {
              content: parsed.prompt,
              ...(refineOpts?.stagedTitle !== undefined
                ? { title: refineOpts.stagedTitle }
                : {}),
            }),
          );
        } else {
          // Pure conversational reply / research answer — keep the scene prompt box intact
          setDraftTx((cur) => rollbackDraftTransaction(cur, txId));
        }
        return;
      }
      const cleaned = extractVideoScenePrompt(outcome.text);
      if (cleaned) {
        setDraftTx((cur) =>
          commitDraftTransaction(cur, txId, {
            content: cleaned,
            ...(refineOpts?.stagedTitle !== undefined
              ? { title: refineOpts.stagedTitle }
              : {}),
          }),
        );
      } else {
        setDraftTx((cur) => rollbackDraftTransaction(cur, txId));
      }
    },
    [audioMode, language, seconds, shotPacing, studioAgent, zh],
  );

  const handleSubmitCopilot = useCallback(() => {
    const text = refineInput.trim();
    const readyMedia = copilotAttachments
      .filter((a) => a.status === "ready" && a.media)
      .map((a) => a.media!);
    const stillUploading = copilotAttachments.some(
      (a) => a.status === "uploading",
    );
    if (generating || drafting || stillUploading) return;
    if (!text && readyMedia.length === 0) return;

    const attachmentNames = copilotAttachments
      .filter((a) => a.status === "ready")
      .map((a) => a.name);
    const instructionText =
      text ||
      (zh
        ? `请结合附带文件（${attachmentNames.join("、")}）分析并帮我设计分镜思路。`
        : `Analyze the attached file(s) (${attachmentNames.join(", ")}) and help design a storyboard.`);
    const displayLabel =
      attachmentNames.length > 0
        ? `${instructionText} [${attachmentNames.join(", ")}]`
        : instructionText;

    setRefineInput("");
    setCopilotAttachments([]);
    setCopilotHistoryOpen(true);

    void runVideoPromptDraft(
      noteContext?.notes ?? [],
      title.trim() || (zh ? "定制视频" : "Custom Video"),
      "auto",
      {
        ...(prompt.trim() ? { currentScript: prompt } : {}),
        instruction: instructionText,
        displayLabel,
        userTypedInstruction: true,
        interactionMode: "copilot",
        ...(readyMedia.length > 0 ? { media: readyMedia } : {}),
      },
    );
  }, [
    copilotAttachments,
    drafting,
    generating,
    noteContext?.notes,
    prompt,
    refineInput,
    runVideoPromptDraft,
    title,
    zh,
  ]);

  const handleApplyLibraryDirect = useCallback(
    (template: H3PromptTemplate) => {
      setLibraryOpen(false);
      setSeconds(template.seconds);
      setShotPacing(template.pacing);
      setAudioMode(template.audioMode);
      setDraftTx((cur) =>
        updateCommittedDraft(
          cur,
          {
            title: zh ? template.titleZh : template.titleEn,
            content: zh ? template.promptZh : template.promptEn,
            noteContext: null,
          },
          { cancelPending: true },
        ),
      );
    },
    [zh],
  );

  const handleAdaptLibraryStyle = useCallback(
    (template: H3PromptTemplate) => {
      setLibraryOpen(false);
      setSeconds(template.seconds);
      setShotPacing(template.pacing);
      setAudioMode(template.audioMode);
      const blueprintTitle = zh ? template.titleZh : template.titleEn;
      const blueprintPrompt = zh ? template.promptZh : template.promptEn;
      const hasTopic = Boolean(
        prompt.trim() || title.trim() || noteContext?.notes.length,
      );
      const instruction = hasTopic
        ? zh
          ? `保留参考风格蓝图「${blueprintTitle}」的镜头语言、剪辑节奏、光影材质与声画语法，将画面主体与情节改写为当前主题/提示词的内容，输出完整可直出 MiniMax-H3 的 ${template.seconds} 秒分镜提示词。`
          : `Preserve the cinematography, pacing, lighting texture, and audio craft of the "${blueprintTitle}" blueprint while replacing the subject and story with the current prompt/notes for a ${template.seconds}s MiniMax-H3 render.`
        : zh
          ? `参考风格蓝图「${blueprintTitle}」的镜头语言与声画结构，原创一条全新的 ${template.seconds} 秒 MiniMax-H3 高质感分镜提示词。`
          : `Using the "${blueprintTitle}" blueprint's cinematography and audio grammar, compose a fresh ${template.seconds}s MiniMax-H3 storyboard prompt.`;
      void runVideoPromptDraft(
        noteContext?.notes ?? [],
        title.trim() || noteContext?.title || blueprintTitle,
        "auto",
        {
          ...(prompt.trim() ? { currentScript: prompt } : {}),
          instruction,
          secondsOverride: template.seconds,
          pacingOverride: template.pacing,
          audioModeOverride: template.audioMode,
          styleBlueprint: {
            title: blueprintTitle,
            prompt: blueprintPrompt,
          },
        },
      );
    },
    [noteContext, prompt, runVideoPromptDraft, title, zh],
  );

  useEffect(() => {
    if (!initialSeed) return;
    studioAgent.resetConversation();
    const ctxTitle = initialSeed.title || (zh ? "笔记视觉短片" : "Notes Video");
    const notes = seedNotesFrom(initialSeed, ctxTitle);
    if (notes.length > 0) {
      const nextNoteContext: StudioNoteContextSnapshot = {
        title: ctxTitle,
        notes,
        count: initialSeed.sourceCount ?? notes.length,
      };
      void runVideoPromptDraft(notes, ctxTitle, zh ? "chinese" : "english", {
        stagedTitle: ctxTitle,
        stagedNoteContext: nextNoteContext,
      });
      return;
    }
    if (initialSeed.prompt) {
      setDraftTx((cur) =>
        updateCommittedDraft(
          cur,
          {
            title: initialSeed.title ?? "",
            content: initialSeed.prompt ?? "",
            noteContext: null,
          },
          { clearUndo: true, cancelPending: true },
        ),
      );
    }
  }, [initialSeed?.nonce]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      for (const url of Object.values(urlsRef.current)) {
        URL.revokeObjectURL(url);
      }
      urlsRef.current = {};
    };
  }, []);

  const activeJobCreatedAt = activeJob?.created_at;
  useEffect(() => {
    if (!generating) {
      setElapsedSec(0);
      return;
    }
    const started = activeJobCreatedAt ? activeJobCreatedAt * 1000 : Date.now();
    const update = () =>
      setElapsedSec(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [generating, activeJobCreatedAt]);

  const loadGallery = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingGallery(true);
      try {
        const api = await client.mediaProxyCommands();
        const list = await api.listVideos();
        setVideos(list);
        setSelectedId((cur) =>
          cur && list.some((v) => v.id === cur) ? cur : (list[0]?.id ?? null),
        );
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error
              ? err.message
              : t("Failed to load video gallery"),
          );
        }
      } finally {
        if (!silent) setLoadingGallery(false);
      }
    },
    [client, t],
  );

  const [wsConnected, setWsConnected] = useState(false);

  const handleVideoJobUpdate = useCallback((job: VideoJobRecord) => {
    setJobs((current) => {
      const list = current ?? [];
      if (!list.some((item) => item.id === job.id)) return [job, ...list];
      return list.map((item) => (item.id === job.id ? job : item));
    });
    const video = job.video;
    if (job.status === "completed" && video) {
      setVideos((list) => [
        video,
        ...list.filter((item) => item.id !== video.id),
      ]);
    }
  }, []);

  useEffect(() => {
    if (!jobs || !trackedId) return;
    const job = jobs.find((item) => item.id === trackedId);
    if (job && isLiveJob(job)) return;
    if (job?.status === "completed" && job.video) {
      setSelectedId(job.video.id);
    } else if (job?.status === "failed") {
      setError(job.error || t("Video generation failed"));
    }
    trackJob(null);
  }, [jobs, trackedId, trackJob, t]);

  useEffect(() => {
    void loadGallery(false);
  }, [loadGallery]);

  useEffect(() => {
    let cancelled = false;
    let sub: VideoJobsSubscription | undefined;
    let receivedSnapshot = false;
    void client
      .mediaProxyCommands()
      .then((api) => {
        if (cancelled) return;
        sub = api.subscribeVideoJobs({
          onSnapshot: (snapshot) => {
            setJobs(snapshot);
            // A job may have finished while the socket was disconnected.
            if (receivedSnapshot) void loadGallery(true);
            receivedSnapshot = true;
          },
          onUpdate: handleVideoJobUpdate,
          onStateChange: (connected) => {
            if (!cancelled) setWsConnected(connected);
          },
        });
      })
      .catch(() => {
        // Ignore if client transport is not connected yet.
      });
    return () => {
      cancelled = true;
      sub?.close();
      setWsConnected(false);
    };
  }, [client, handleVideoJobUpdate, loadGallery]);

  // Anti-jitter safety net: if WS temporarily drops mid-render, gently poll
  // the tracked job and swallow transient network blips until WS reconnects.
  useEffect(() => {
    if (!generating || wsConnected || !trackedId) return;
    let cancelled = false;
    const poll = async () => {
      if (cancelled) return;
      try {
        const api = await client.mediaProxyCommands();
        const latest = await api.getVideoJob(trackedId);
        if (!cancelled) {
          handleVideoJobUpdate(latest);
        }
      } catch {
        // Swallow transient HTTP/proxy jitter and retry on the next tick.
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [client, generating, wsConnected, trackedId, handleVideoJobUpdate]);

  useEffect(() => {
    let activeCap = true;
    void client
      .mediaProxyCommands()
      .then((api) => api.capabilities())
      .then((caps) => {
        if (
          activeCap &&
          Array.isArray(caps.video_models) &&
          caps.video_models.length > 0
        ) {
          setAvailableModels(caps.video_models);
        }
      })
      .catch(() => {
        // Keep default known models if capability probe fails
      });
    return () => {
      activeCap = false;
    };
  }, [client]);

  const wasActiveRef = useRef(active);
  useEffect(() => {
    if (active && !wasActiveRef.current) {
      void loadGallery(true);
    }
    wasActiveRef.current = active;
  }, [active, loadGallery]);

  useEffect(() => {
    if (!active) return;
    const onFocus = () => {
      void loadGallery(true);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [active, loadGallery]);

  const activeVideo =
    videos.find((v) => v.id === selectedId) ?? videos[0] ?? null;

  useEffect(() => {
    if (!activeVideo || urlsRef.current[activeVideo.id]) return;
    let cancelled = false;
    const controller = new AbortController();
    setLoadingBlobId(activeVideo.id);
    void client
      .mediaProxyCommands()
      .then((api) => api.fetchMediaBlob(activeVideo.handle, controller.signal))
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        urlsRef.current[activeVideo.id] = url;
        setVideoUrls((prev) => ({ ...prev, [activeVideo.id]: url }));
      })
      .catch((err) => {
        if (!cancelled && !controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : t("Failed to load video file"),
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingBlobId((cur) => (cur === activeVideo.id ? null : cur));
        }
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeVideo, client, t]);

  async function runGenerate(overrideSeed?: number) {
    const trimmed = prompt.trim();
    if (!trimmed || generating) return;
    const usedSeed = overrideSeed ?? seed;
    setSubmitting(true);
    setError(null);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const api = await client.mediaProxyCommands();
      const job = await api.startVideoJob({
        model: videoModel,
        prompt: trimmed,
        ...(title.trim() ? { title: title.trim() } : {}),
        seconds,
        seed: usedSeed,
        ...(videoModel === "magi-2"
          ? {
              resolution: magiResolution,
              upscale_ane: magiUpscaleAne,
              interp_fps: magiInterpFps,
            }
          : {
              tier,
              steps,
              sr_mode: srMode,
            }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      // A WS update (including completion) can beat the POST response.
      setJobs((current) =>
        current?.some((item) => item.id === job.id)
          ? current
          : [job, ...(current ?? [])],
      );
      trackJob(job.id);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          err instanceof Error ? err.message : t("Video generation failed"),
        );
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setSubmitting(false);
      }
    }
  }

  async function cancelActiveGenerate(jobId: string) {
    setCancelling(true);
    try {
      const api = await client.mediaProxyCommands();
      handleVideoJobUpdate(await api.cancelVideoJob(jobId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Video generation failed"),
      );
    } finally {
      setCancelling(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      const api = await client.mediaProxyCommands();
      await api.deleteVideo(id);
      const url = urlsRef.current[id];
      if (url) {
        URL.revokeObjectURL(url);
        delete urlsRef.current[id];
      }
      setVideoUrls((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setVideos((prev) => {
        const next = prev.filter((v) => v.id !== id);
        if (selectedId === id) setSelectedId(next[0]?.id ?? null);
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Failed to delete video"),
      );
    }
  }

  const activeUrl = activeVideo ? videoUrls[activeVideo.id] : undefined;

  useEffect(() => {
    setStagePromptExpanded(false);
  }, [activeVideo?.id]);

  useEffect(() => {
    if (!advancedParamsOpen) return;
    const raf = window.requestAnimationFrame(() => {
      const panel = advancedPanelRef.current;
      if (panel) {
        panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [advancedParamsOpen]);

  useEffect(() => {
    if (!settingsDialOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        dialPopoverRef.current?.contains(target) ||
        dialTriggerRef.current?.contains(target) ||
        headerModelPillRef.current?.contains(target)
      ) {
        return;
      }
      setSettingsDialOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setSettingsDialOpen(false);
        dialTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [settingsDialOpen]);

  const dialItems = useMemo(
    () =>
      isMagi
        ? MAGI_PRESETS.map((opt) => ({
            id: opt.id,
            shortLabel: zh ? opt.labelZh : opt.labelEn,
            title: zh ? opt.labelZh : opt.labelEn,
            resolution: opt.upscaleAne
              ? `${opt.resolution} → ANE 2x`
              : `${opt.resolution} Native`,
            detail: zh ? opt.metaZh : opt.metaEn,
            active:
              magiResolution === opt.resolution &&
              magiUpscaleAne === opt.upscaleAne,
            onSelect: () => {
              setMagiResolution(opt.resolution);
              setMagiUpscaleAne(opt.upscaleAne);
            },
          }))
        : TIER_OPTIONS.map((opt) => ({
            id: opt.id,
            shortLabel: zh ? opt.shortLabelZh : opt.shortLabel,
            title: zh ? opt.labelZh : opt.label,
            resolution: opt.resolution,
            detail: zh ? opt.detailZh : opt.detail,
            active: tier === opt.id,
            onSelect: () => setTier(opt.id),
          })),
    [isMagi, magiResolution, magiUpscaleAne, tier, zh],
  );
  const activeDialIndex = Math.max(
    0,
    dialItems.findIndex((item) => item.active),
  );
  const activeDialItem = dialItems[activeDialIndex] ?? dialItems[0]!;
  const activeDialAngle =
    DIAL_START_DEG +
    (activeDialIndex / Math.max(1, dialItems.length - 1)) *
      (DIAL_END_DEG - DIAL_START_DEG);
  const dialTickAngles = useMemo(
    () =>
      Array.from({ length: 19 }, (_, idx) => {
        const ratio = idx / 18;
        return DIAL_START_DEG + ratio * (DIAL_END_DEG - DIAL_START_DEG);
      }),
    [],
  );
  const dialSummaryBadge = `${activeDialItem.shortLabel} · ${seconds}s`;

  return (
    <div className={styles.root} data-video-studio="root">
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.brandMark}>
            <FilmGlyph />
          </span>
          <div className={styles.headingGroup}>
            <h1 className={styles.title}>
              {zh ? "视频生成工作室" : t("Video Studio")}
            </h1>
            <p className={styles.subtitle}>
              {isMagi
                ? zh
                  ? "统一 OASP 网关 · Magi-2 电影级视频 + ANE 超分与 2x 插帧"
                  : "Unified OASP Gateway · Magi-2 Cinematic Video + ANE SR & 2x FPS"
                : zh
                  ? "统一 OASP 网关 · MiniMax-H3 音画同步 MP4 + 双 ANE 实时超分"
                  : "Unified OASP Gateway · MiniMax-H3 Video + 32 kHz Stereo Audio"}
            </p>
          </div>
        </div>
        <div className={styles.headerRight}>
          <div
            className={styles.layoutPresets}
            role="group"
            aria-label={zh ? "布局比例预设" : "Workspace split presets"}
          >
            {LAYOUT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`${styles.layoutPresetBtn} ${activeLayoutPreset === preset.id ? styles.layoutPresetBtnActive : ""}`}
                aria-pressed={activeLayoutPreset === preset.id}
                data-video-layout-preset={preset.id}
                data-tip={zh ? preset.tipZh : preset.tipEn}
                data-tip-side="bottom"
                onClick={() => updateComposerPct(preset.pct)}
              >
                {zh ? preset.labelZh : preset.labelEn}
              </button>
            ))}
          </div>
          <button
            ref={headerModelPillRef}
            type="button"
            className={styles.modelPill}
            data-video-active-model={videoModel}
            data-tip={
              zh
                ? "点击调整视频引擎、画质拨盘与时长"
                : "Click to adjust engine, quality dial & duration"
            }
            data-tip-side="bottom"
            onClick={() => setSettingsDialOpen((open) => !open)}
          >
            <span className={styles.liveDot} aria-hidden="true" />
            {isMagi ? "Magi-2" : "MiniMax-H3"} · {dialSummaryBadge}
          </button>
        </div>
      </header>

      <div
        ref={workspaceRef}
        className={styles.workspace}
        data-resizing={resizingSplit ? "true" : undefined}
        style={
          {
            "--video-composer-pct": `${composerPct}%`,
          } as CSSProperties
        }
      >
        <aside
          className={styles.composer}
          aria-label={zh ? "视频参数设置" : "Video generator controls"}
        >
          <div ref={composerScrollRef} className={styles.composerScroll}>
            <div className={styles.titleRow}>
              <input
                id={titleId}
                type="text"
                aria-label={zh ? "标题（可选）" : "Title (optional)"}
                className={styles.titleInput}
                placeholder={
                  zh
                    ? "视频标题（可选，例如：黎明星舰发射）"
                    : "Video title (optional, e.g. Starship Launch at Dawn)"
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={generating}
              />
            </div>

            <div className={`${styles.field} ${styles.promptField}`}>
              <div className={styles.fieldHead}>
                <div className={styles.promptHeadLeft}>
                  <label htmlFor={promptId} className={styles.label}>
                    {zh ? "画面与声音描述" : "Scene & audio prompt"}
                  </label>
                  <button
                    type="button"
                    className={styles.libraryChip}
                    data-h3-library-open="true"
                    data-tip={
                      zh
                        ? "浏览 34 条精选风格与分镜模板，支持一键填入或套用风格改写"
                        : "Browse 34 curated style & storyboard templates — insert or adapt with Octos"
                    }
                    data-tip-side="top"
                    disabled={generating || drafting}
                    onClick={() => setLibraryOpen(true)}
                  >
                    <BookOpenIcon size={11} />
                    {zh ? "灵感库 (34)" : "Library (34)"}
                  </button>
                  {prompt.trim() ? (
                    <button
                      type="button"
                      className={styles.directorExpandChip}
                      data-video-h3-expand="true"
                      data-tip={
                        zh
                          ? "按 MiniMax-H3 官方三段式（核心创意+分镜时间轴+声画约束）由 Octos 扩写当前提示词"
                          : "Expand current prompt into an official MiniMax-H3 timestamped storyboard"
                      }
                      data-tip-side="top"
                      disabled={generating || drafting}
                      onClick={() =>
                        void runVideoPromptDraft(
                          noteContext?.notes ?? [],
                          title.trim() ||
                            (zh ? "H3 分镜短片" : "H3 Storyboard"),
                          "auto",
                          {
                            currentScript: prompt,
                            instruction: zh
                              ? `请严格按 MiniMax-H3 官方分镜规范，将这段创意扩写为可直接生成的 ${seconds} 秒完整音画分镜提示词。`
                              : `Expand this concept into a production-ready ${seconds}s MiniMax-H3 storyboard prompt following the official H3 spec.`,
                          },
                        )
                      }
                    >
                      <SparkIcon size={11} />
                      {zh ? "按 H3 规范扩写" : "H3 Rewrite"}
                    </button>
                  ) : null}
                </div>
                <span className={styles.charCount}>
                  {promptHistory.length > 0 ? (
                    <button
                      type="button"
                      className={styles.undoLink}
                      data-video-undo-btn="true"
                      disabled={drafting || generating}
                      onClick={() =>
                        setDraftTx((cur) => undoCommittedDraft(cur))
                      }
                    >
                      {zh
                        ? `撤销 (${promptHistory.length})`
                        : `Undo (${promptHistory.length})`}
                    </button>
                  ) : null}
                  {drafting
                    ? zh
                      ? "Octos 正在流式处理分镜提示词…"
                      : "Octos is streaming scene prompt…"
                    : noteContext
                      ? zh
                        ? `基于 ${noteContext.count} 条笔记 · ${prompt.length} 字`
                        : `${noteContext.count} note(s) · ${prompt.length} chars`
                      : zh
                        ? `${prompt.length} 字`
                        : `${prompt.length} chars`}
                </span>
              </div>
              {drafting ? (
                <div
                  className={styles.draftingBanner}
                  role="status"
                  aria-live="polite"
                >
                  <span className={styles.draftingDot} aria-hidden="true" />
                  <span>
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
                          ? `Octos 正在思考分镜… ${draftElapsedSec}s`
                          : `Octos is thinking… ${draftElapsedSec}s`;
                      }
                      return zh
                        ? `Octos（OASP）正在流式生成 MiniMax-H3 音画分镜提示词… ${draftElapsedSec}s`
                        : `Octos (OASP) is streaming a MiniMax-H3 scene prompt… ${draftElapsedSec}s`;
                    })()}
                  </span>
                </div>
              ) : null}
              {studioAgent.activeTools.length > 0 ? (
                <div className={styles.toolPills}>
                  {studioAgent.activeTools.map((tl) => (
                    <span key={tl.id} className={styles.toolPill}>
                      {tl.done ? (tl.ok ? "✓" : "!") : "⋯"} {tl.name}
                    </span>
                  ))}
                </div>
              ) : null}
              {studioAgent.reconnecting ? (
                <div
                  className={styles.draftingBanner}
                  role="status"
                  aria-live="polite"
                >
                  <span className={styles.draftingDot} aria-hidden="true" />
                  <span>
                    {zh
                      ? "连接中断，正在通过主会话通道自动重连并恢复分镜会话…"
                      : "Connection dropped — reconnecting and restoring Video Studio session…"}
                  </span>
                </div>
              ) : null}
              {studioAgent.turnRecovery ? (
                <div className={styles.approvalBar} role="alert">
                  <span>
                    {studioAgent.turnRecovery.phase === "checking"
                      ? zh
                        ? "正在确认上一轮分镜提示词任务状态…"
                        : "Checking server status of the interrupted Studio turn…"
                      : studioAgent.turnRecovery.message ||
                        (zh
                          ? "重连后未能确认上一轮分镜任务结果。"
                          : "Could not confirm the previous Studio turn outcome after reconnect.")}
                  </span>
                  <div className={styles.confirmGroup}>
                    <button
                      type="button"
                      className={styles.refineBtn}
                      disabled={studioAgent.turnRecovery.phase === "checking"}
                      onClick={studioAgent.retryTurnRecovery}
                    >
                      {zh ? "重新检查" : "Retry check"}
                    </button>
                    <button
                      type="button"
                      className={styles.cancelMiniBtn}
                      onClick={studioAgent.continueWithoutTurn}
                    >
                      {zh ? "继续" : "Continue"}
                    </button>
                  </div>
                </div>
              ) : null}
              {studioAgent.pendingApproval ? (
                <div className={styles.approvalBar} role="alert">
                  <span>
                    {zh
                      ? `Octos 请求执行工具：${studioAgent.pendingApproval.toolName}`
                      : `Octos requests tool approval: ${studioAgent.pendingApproval.toolName}`}
                  </span>
                  <div className={styles.confirmGroup}>
                    <button
                      type="button"
                      className={styles.refineBtn}
                      onClick={() =>
                        void studioAgent.respondApproval("approve", "session")
                      }
                    >
                      {zh ? "允许本次会话" : "Allow session"}
                    </button>
                    <button
                      type="button"
                      className={styles.cancelMiniBtn}
                      onClick={() => void studioAgent.respondApproval("deny")}
                    >
                      {zh ? "拒绝" : "Deny"}
                    </button>
                  </div>
                </div>
              ) : null}
              <textarea
                id={promptId}
                className={styles.textarea}
                rows={6}
                placeholder={
                  drafting
                    ? zh
                      ? "正在根据所选笔记生成 MiniMax-H3 音画分镜提示词…"
                      : "Drafting MiniMax-H3 visual & audio prompt from selected notes…"
                    : zh
                      ? "描述镜头运动、光影氛围、主体动作以及环境音效（支持中英文）…"
                      : "Describe camera motion, lighting, subject action, and ambient audio…"
                }
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                disabled={generating || drafting}
              />
              {noteContext ? (
                <div className={styles.presetRow}>
                  <button
                    type="button"
                    className={styles.presetChip}
                    disabled={generating || drafting}
                    onClick={() =>
                      void runVideoPromptDraft(
                        noteContext.notes,
                        title.trim() || noteContext.title,
                        "chinese",
                      )
                    }
                  >
                    <SparkIcon size={11} />
                    {zh ? "中文分镜提示" : "Draft in Chinese"}
                  </button>
                  <button
                    type="button"
                    className={styles.presetChip}
                    disabled={generating || drafting}
                    onClick={() =>
                      void runVideoPromptDraft(
                        noteContext.notes,
                        title.trim() || noteContext.title,
                        "english",
                      )
                    }
                  >
                    <SparkIcon size={11} />
                    {zh ? "英文分镜提示" : "Draft in English"}
                  </button>
                </div>
              ) : null}
              <div
                className={styles.directorStrip}
                data-video-director-controls="true"
              >
                <div className={styles.directorGroup}>
                  <span className={styles.directorLabel}>
                    {zh ? "分镜" : "Shots"}
                  </span>
                  <div className={styles.directorPills} role="radiogroup">
                    {SHOT_PACING_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={shotPacing === opt.id}
                        data-video-pacing={opt.id}
                        data-tip={zh ? opt.tipZh : opt.tipEn}
                        data-tip-side="top"
                        className={`${styles.directorPill} ${shotPacing === opt.id ? styles.directorPillActive : ""}`}
                        disabled={generating || drafting}
                        onClick={() => setShotPacing(opt.id)}
                      >
                        {zh ? opt.labelZh : opt.labelEn}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={styles.directorGroup}>
                  <span className={styles.directorLabel}>
                    {zh ? "声音" : "Audio"}
                  </span>
                  <div className={styles.directorPills} role="radiogroup">
                    {AUDIO_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={audioMode === opt.id}
                        data-video-audio-mode={opt.id}
                        data-tip={zh ? opt.tipZh : opt.tipEn}
                        data-tip-side="top"
                        className={`${styles.directorPill} ${audioMode === opt.id ? styles.directorPillActive : ""}`}
                        disabled={generating || drafting}
                        onClick={() => setAudioMode(opt.id)}
                      >
                        {zh ? opt.labelZh : opt.labelEn}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {/* Full Octos Video Copilot Composer with Conversation History, Tool Calls & File Attachments */}
              <section
                className={styles.copilotCard}
                data-video-finetune="root"
                aria-label={
                  zh ? "Octos 视频导演助手对话" : "Octos Video Director Copilot"
                }
              >
                <div className={styles.copilotHead}>
                  <span className={styles.copilotTitle}>
                    <SparkIcon size={12} />
                    <span>
                      {zh
                        ? "Octos 导演助手（多轮对话 · 联网与工具）"
                        : "Octos Director Copilot (Chat · Web & Tools)"}
                    </span>
                    {studioAgent.messages.length > 0 ? (
                      <span className={styles.copilotCount}>
                        {studioAgent.messages.length}
                      </span>
                    ) : null}
                  </span>
                  <div className={styles.copilotHeadActions}>
                    {studioAgent.messages.length > 0 ? (
                      <>
                        <button
                          type="button"
                          className={styles.copilotGhostBtn}
                          onClick={() => setCopilotHistoryOpen((v) => !v)}
                        >
                          {copilotHistoryOpen
                            ? zh
                              ? "收起历史"
                              : "Hide history"
                            : zh
                              ? `展开历史 (${studioAgent.messages.length})`
                              : `Show history (${studioAgent.messages.length})`}
                        </button>
                        <button
                          type="button"
                          className={styles.copilotGhostBtn}
                          disabled={drafting}
                          onClick={() => {
                            studioAgent.resetConversation();
                            setCopilotAttachments([]);
                          }}
                        >
                          {zh ? "新对话" : "New chat"}
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                {copilotHistoryOpen &&
                (studioAgent.messages.length > 0 ||
                  drafting ||
                  studioAgent.activeTools.length > 0) ? (
                  <div
                    ref={copilotThreadRef}
                    className={styles.agentThread}
                    data-video-agent-thread="true"
                  >
                    {studioAgent.messages.map((msg) => {
                      const parsed =
                        msg.role === "assistant"
                          ? extractVideoPromptUpdate(msg.text)
                          : null;
                      return (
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
                            {msg.role === "assistant" && parsed ? (
                              <>
                                {parsed.commentary ? (
                                  <p className={styles.agentMsgText}>
                                    {parsed.commentary}
                                  </p>
                                ) : null}
                                <div className={styles.agentMsgActionRow}>
                                  <span className={styles.appliedTag}>
                                    ✓{" "}
                                    {msg.appliedSummary ||
                                      (zh
                                        ? "已生成分镜提示词"
                                        : "Storyboard prompt ready")}
                                  </span>
                                  <button
                                    type="button"
                                    className={styles.agentMiniAction}
                                    disabled={generating || drafting}
                                    onClick={() =>
                                      applyAssistantTextToPrompt(msg.text)
                                    }
                                  >
                                    {zh ? "填入分镜框" : "Apply to prompt"}
                                  </button>
                                </div>
                              </>
                            ) : (
                              <>
                                <p className={styles.agentMsgText}>
                                  {msg.text}
                                </p>
                                {msg.role === "assistant" ? (
                                  <div className={styles.agentMsgActionRow}>
                                    <button
                                      type="button"
                                      className={styles.agentMiniAction}
                                      disabled={generating || drafting}
                                      onClick={() =>
                                        void runVideoPromptDraft(
                                          noteContext?.notes ?? [],
                                          title.trim() ||
                                            (zh ? "定制视频" : "Custom Video"),
                                          "auto",
                                          {
                                            ...(prompt.trim()
                                              ? { currentScript: prompt }
                                              : {}),
                                            instruction: zh
                                              ? `请结合你刚才的回答与事实要点，直接写出完整的 ${seconds} 秒 MiniMax-H3 音画分镜提示词。`
                                              : `Using your previous answer and verified facts, write the complete ${seconds}s MiniMax-H3 storyboard prompt.`,
                                            interactionMode: "storyboard",
                                          },
                                        )
                                      }
                                    >
                                      <SparkIcon size={10} />
                                      {zh
                                        ? "按此重写分镜"
                                        : "Turn into storyboard"}
                                    </button>
                                    <button
                                      type="button"
                                      className={styles.agentMiniAction}
                                      disabled={generating || drafting}
                                      onClick={() =>
                                        applyAssistantTextToPrompt(msg.text)
                                      }
                                    >
                                      {zh ? "直接填入" : "Use directly"}
                                    </button>
                                  </div>
                                ) : null}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {drafting ? (
                      <div className={styles.agentMsgAssistant}>
                        <span className={styles.agentMsgRole}>Octos</span>
                        <div className={styles.agentMsgBody}>
                          {studioAgent.activeTools.length > 0 ? (
                            <div className={styles.toolPills}>
                              {studioAgent.activeTools.map((tl) => (
                                <span key={tl.id} className={styles.toolPill}>
                                  {tl.done ? (tl.ok ? "✓" : "!") : "⋯"}{" "}
                                  {tl.name}
                                  {tl.progress ? ` · ${tl.progress}` : ""}
                                </span>
                              ))}
                            </div>
                          ) : null}
                          {studioAgent.streamingText ? (
                            <p className={styles.agentMsgText}>
                              {studioAgent.streamingText}
                            </p>
                          ) : (
                            <span className={styles.copilotLiveHint}>
                              {studioAgent.reasoningActive
                                ? zh
                                  ? `正在思考… ${draftElapsedSec}s`
                                  : `Thinking… ${draftElapsedSec}s`
                                : zh
                                  ? `正在处理… ${draftElapsedSec}s`
                                  : `Working… ${draftElapsedSec}s`}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {copilotAttachments.length > 0 ? (
                  <div className={styles.attachmentRow}>
                    {copilotAttachments.map((att) => (
                      <span
                        key={att.id}
                        className={`${styles.attachmentChip} ${
                          att.status === "error" ? styles.attachmentChipErr : ""
                        }`}
                        title={att.error || att.name}
                      >
                        <span className={styles.attachmentName}>
                          {att.status === "uploading"
                            ? "⋯ "
                            : att.status === "error"
                              ? "! "
                              : ""}
                          {att.name}
                        </span>
                        <button
                          type="button"
                          className={styles.attachmentRemove}
                          aria-label={
                            zh ? `移除附件 ${att.name}` : `Remove ${att.name}`
                          }
                          onClick={() =>
                            setCopilotAttachments((prev) =>
                              prev.filter((item) => item.id !== att.id),
                            )
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}

                <div className={styles.copilotInputWrap}>
                  <textarea
                    className={styles.copilotTextarea}
                    data-video-finetune-input="true"
                    rows={2}
                    placeholder={
                      zh
                        ? "向 Octos 提问查资料、聊创意，或下达分镜修改指令（支持粘贴图片/附带文档 · Enter 发送，Shift+Enter 换行）"
                        : "Ask Octos to research facts, brainstorm ideas, or refine shots (paste images or attach files · Enter to send)"
                    }
                    value={refineInput}
                    disabled={generating || drafting}
                    onChange={(e) => setRefineInput(e.target.value)}
                    onPaste={(e) => {
                      const items = e.clipboardData?.files;
                      if (items && items.length > 0) {
                        e.preventDefault();
                        void handleAddCopilotFiles(items);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        handleSubmitCopilot();
                      }
                    }}
                  />
                  <div className={styles.copilotBottomRow}>
                    <div className={styles.copilotToolbarWrap}>
                      <StudioComposerToolbar
                        compact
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
                        disabled={generating || drafting}
                      />
                    </div>
                    <div className={styles.copilotSendGroup}>
                      <input
                        ref={copilotFileInputRef}
                        type="file"
                        multiple
                        accept="image/*,.pdf,.md,.txt,.csv,.tsv,.json,.yaml,.yml,.html,.xml"
                        className={styles.hiddenFileInput}
                        onChange={(e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            void handleAddCopilotFiles(e.target.files);
                            e.target.value = "";
                          }
                        }}
                      />
                      <button
                        type="button"
                        className={styles.attachBtn}
                        data-video-attach-btn="true"
                        disabled={generating || drafting}
                        aria-label={
                          zh
                            ? "添加参考图片或文档"
                            : "Attach images or documents"
                        }
                        data-tip={
                          zh
                            ? "添加参考图、PDF 或 Markdown 文档给 Octos 分析"
                            : "Attach reference images, PDF, or Markdown files"
                        }
                        data-tip-side="top"
                        onClick={() => copilotFileInputRef.current?.click()}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 16 16"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        >
                          <path d="M8 3.2v9.6M3.2 8h9.6" />
                        </svg>
                      </button>
                      {drafting ? (
                        <button
                          type="button"
                          className={styles.copilotStopBtn}
                          disabled={studioAgent.interrupting}
                          onClick={studioAgent.stop}
                        >
                          {studioAgent.interrupting
                            ? zh
                              ? "停止中…"
                              : "Stopping…"
                            : zh
                              ? `停止 (${draftElapsedSec}s)`
                              : `Stop (${draftElapsedSec}s)`}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.refineBtn}
                          data-video-finetune-send="true"
                          disabled={
                            generating ||
                            copilotAttachments.some(
                              (a) => a.status === "uploading",
                            ) ||
                            (!refineInput.trim() &&
                              !copilotAttachments.some(
                                (a) => a.status === "ready",
                              ))
                          }
                          onClick={handleSubmitCopilot}
                        >
                          <SparkIcon size={11} />
                          {zh ? "发送给 Octos" : "Send"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <div
            className={styles.composerFooter}
            data-video-studio-footer="true"
          >
            {settingsDialOpen ? (
              <div
                ref={dialPopoverRef}
                className={styles.dialPopover}
                role="dialog"
                aria-label={
                  zh
                    ? "画质、分辨率与时长拨盘"
                    : "Quality, resolution & duration dial"
                }
                data-video-dial-popover="open"
              >
                <div className={styles.dialPopoverHeader}>
                  <div
                    className={styles.engineSegment}
                    role="radiogroup"
                    aria-label={zh ? "视频模型" : "Video engine"}
                    data-video-model-selector="true"
                  >
                    {VIDEO_MODELS.map((m) => {
                      const online = availableModels.includes(m.id);
                      const activeModel = videoModel === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="radio"
                          aria-checked={activeModel}
                          data-video-model-option={m.id}
                          className={`${styles.engineSegBtn} ${activeModel ? styles.engineSegBtnActive : ""}`}
                          disabled={generating}
                          onClick={() => selectVideoModel(m.id)}
                        >
                          <span
                            className={`${styles.engineDot} ${online ? styles.engineDotOnline : ""}`}
                            aria-hidden="true"
                          />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className={styles.dialCloseBtn}
                    aria-label={zh ? "关闭参数拨盘" : "Close settings dial"}
                    onClick={() => setSettingsDialOpen(false)}
                  >
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    >
                      <path d="m4 4 8 8M12 4l-8 8" />
                    </svg>
                  </button>
                </div>

                {/* Precision Rotary Quality & Resolution Dial */}
                <div
                  className={styles.dialStage}
                  role="radiogroup"
                  aria-label={
                    isMagi
                      ? zh
                        ? "Magi-2 画质与超分拨盘"
                        : "Magi-2 quality dial"
                      : zh
                        ? "画质与分辨率拨盘"
                        : "Resolution & quality dial"
                  }
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (generating) return;
                    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                      e.preventDefault();
                      const next =
                        dialItems[(activeDialIndex + 1) % dialItems.length];
                      next?.onSelect();
                    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                      e.preventDefault();
                      const prev =
                        dialItems[
                          (activeDialIndex - 1 + dialItems.length) %
                            dialItems.length
                        ];
                      prev?.onSelect();
                    }
                  }}
                  onWheel={(e) => {
                    if (generating) return;
                    if (Math.abs(e.deltaY) < 4 && Math.abs(e.deltaX) < 4)
                      return;
                    e.preventDefault();
                    const dir = e.deltaY + e.deltaX > 0 ? 1 : -1;
                    const nextIdx = Math.min(
                      dialItems.length - 1,
                      Math.max(0, activeDialIndex + dir),
                    );
                    dialItems[nextIdx]?.onSelect();
                  }}
                >
                  <svg
                    className={styles.dialSvg}
                    viewBox="0 0 280 156"
                    aria-hidden="true"
                  >
                    {/* Outer calibrated ticks */}
                    {dialTickAngles.map((ang, idx) => {
                      const isMajor = idx % 6 === 0;
                      const p1 = dialPolar(ang, DIAL_R + (isMajor ? 10 : 7));
                      const p2 = dialPolar(ang, DIAL_R + 14);
                      const isLit = ang <= activeDialAngle + 0.5;
                      return (
                        <line
                          key={ang}
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          className={`${styles.dialTick} ${isMajor ? styles.dialTickMajor : ""} ${isLit ? styles.dialTickLit : ""}`}
                        />
                      );
                    })}

                    {/* Base track arc */}
                    <path
                      d={dialArcPath(DIAL_START_DEG, DIAL_END_DEG, DIAL_R)}
                      className={styles.dialTrack}
                    />

                    {/* Active illuminated arc */}
                    {activeDialIndex > 0 ? (
                      <path
                        d={dialArcPath(DIAL_START_DEG, activeDialAngle, DIAL_R)}
                        className={styles.dialProgress}
                      />
                    ) : null}

                    {/* Detent markers & indicator needle */}
                    {dialItems.map((item, idx) => {
                      const angle =
                        DIAL_START_DEG +
                        (idx / Math.max(1, dialItems.length - 1)) *
                          (DIAL_END_DEG - DIAL_START_DEG);
                      const pt = dialPolar(angle, DIAL_R);
                      const isSel = idx === activeDialIndex;
                      return (
                        <g
                          key={item.id}
                          className={styles.dialNodeGroup}
                          onClick={() => !generating && item.onSelect()}
                        >
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={16}
                            fill="transparent"
                          />
                          {isSel ? (
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={10}
                              className={styles.dialKnobHalo}
                            />
                          ) : null}
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isSel ? 5.5 : 3.5}
                            className={
                              isSel ? styles.dialKnob : styles.dialDetent
                            }
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {/* Center HUD readout */}
                  <div className={styles.dialReadout}>
                    <span className={styles.dialTitle}>
                      {activeDialItem.title}
                    </span>
                    <span className={styles.dialRes}>
                      {activeDialItem.resolution}
                    </span>
                    <span className={styles.dialDetail}>
                      {activeDialItem.detail}
                    </span>
                  </div>

                  {/* Clickable detent pills aligned cleanly below arc */}
                  <div className={styles.dialDetentRow}>
                    {dialItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={item.active}
                        data-magi-preset={isMagi ? item.id : undefined}
                        data-video-tier-option={!isMagi ? item.id : undefined}
                        className={`${styles.dialDetentBtn} ${item.active ? styles.dialDetentBtnActive : ""}`}
                        disabled={generating}
                        onClick={item.onSelect}
                      >
                        {item.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Duration tactile ruler */}
                <div className={styles.dialDurationBlock}>
                  <div className={styles.dialSubHead}>
                    <span>{zh ? "视频时长" : "Duration"}</span>
                    <span className={styles.dialDurationVal}>{seconds}s</span>
                  </div>
                  <div
                    className={styles.durationRuler}
                    role="radiogroup"
                    aria-label={zh ? "视频时长" : "Duration"}
                  >
                    {(isMagi ? ([5, 8, 10] as const) : DURATIONS).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        role="radio"
                        aria-checked={seconds === sec}
                        className={`${styles.rulerBtn} ${seconds === sec ? styles.rulerBtnActive : ""}`}
                        disabled={generating}
                        onClick={() => setSeconds(sec)}
                      >
                        <span className={styles.rulerTick} aria-hidden="true" />
                        <span>{sec}s</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Compact collapsible advanced parameters inside popover */}
                <div className={styles.advancedSection}>
                  <button
                    type="button"
                    className={`${styles.advancedToggle} ${advancedParamsOpen ? styles.advancedToggleOpen : ""}`}
                    data-video-advanced-toggle="true"
                    aria-expanded={advancedParamsOpen}
                    onClick={() => setAdvancedParamsOpen((open) => !open)}
                  >
                    <span className={styles.advancedSummary}>
                      {isMagi
                        ? zh
                          ? `高级参数 · ${srSummaryLabel} · #${seed}`
                          : `Advanced · ${srSummaryLabel} · #${seed}`
                        : zh
                          ? `高级参数 · ${steps} 步 · ${srSummaryLabel} · #${seed}`
                          : `Advanced · ${steps} steps · ${srSummaryLabel} · #${seed}`}
                    </span>
                    <span
                      className={`${styles.advancedChevron} ${advancedParamsOpen ? styles.advancedChevronOpen : ""}`}
                      aria-hidden="true"
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 6l4 4 4-4" />
                      </svg>
                    </span>
                  </button>

                  {advancedParamsOpen ? (
                    <div
                      ref={advancedPanelRef}
                      className={styles.advancedBody}
                      data-video-advanced-panel="open"
                    >
                      {isMagi ? (
                        <div className={styles.paramGrid}>
                          <div className={styles.field}>
                            <label htmlFor={stepsId} className={styles.label}>
                              {zh
                                ? "插帧倍率 (interp_fps)"
                                : "Frame Interpolation"}
                            </label>
                            <select
                              id={stepsId}
                              className={styles.select}
                              value={magiInterpFps}
                              disabled={generating}
                              onChange={(e) =>
                                setMagiInterpFps(Number(e.target.value))
                              }
                            >
                              <option value={2}>
                                {zh
                                  ? "2x 流畅插帧 (推荐)"
                                  : "2x Smooth (Recommended)"}
                              </option>
                              <option value={1}>
                                {zh ? "1x 原生帧率" : "1x Native FPS"}
                              </option>
                            </select>
                          </div>
                          <div className={styles.field}>
                            <label htmlFor={srId} className={styles.label}>
                              {zh ? "ANE 神经超分" : "ANE Upscale"}
                            </label>
                            <select
                              id={srId}
                              className={styles.select}
                              value={magiUpscaleAne ? "on" : "off"}
                              disabled={generating}
                              onChange={(e) =>
                                setMagiUpscaleAne(e.target.value === "on")
                              }
                            >
                              <option value="on">
                                {zh ? "开启 ANE 超分" : "Enabled"}
                              </option>
                              <option value="off">
                                {zh ? "关闭（原生分辨率）" : "Off (Native)"}
                              </option>
                            </select>
                          </div>
                        </div>
                      ) : (
                        <div className={styles.paramGrid}>
                          <div className={styles.field}>
                            <label htmlFor={stepsId} className={styles.label}>
                              {zh ? "采样步数" : "Steps"}
                            </label>
                            <select
                              id={stepsId}
                              className={styles.select}
                              value={steps}
                              disabled={generating}
                              onChange={(e) => setSteps(Number(e.target.value))}
                            >
                              <option value={2}>
                                {zh ? "2 步 · 极速推荐" : "2 · Fastest"}
                              </option>
                              <option value={4}>
                                {zh ? "4 步 · 精细纹理" : "4 · Crisp detail"}
                              </option>
                              <option value={8}>
                                {zh ? "8 步 · 影院品质" : "8 · Cinema"}
                              </option>
                            </select>
                          </div>
                          <div className={styles.field}>
                            <label htmlFor={srId} className={styles.label}>
                              {zh ? "超分模式" : "Super-Resolution"}
                            </label>
                            <select
                              id={srId}
                              className={styles.select}
                              value={srMode}
                              disabled={generating}
                              onChange={(e) =>
                                setSrMode(e.target.value as VideoSrMode)
                              }
                            >
                              <option value="ane">
                                {zh ? "ANE 2x 神经超分" : "Dual-ANE 2x SR"}
                              </option>
                              <option value="metal">
                                {zh ? "Metal 锐化超分" : "Metal Lanczos+CAS"}
                              </option>
                              <option value="none">
                                {zh ? "关闭（原生输出）" : "Off (Native)"}
                              </option>
                            </select>
                          </div>
                        </div>
                      )}

                      <div className={styles.field}>
                        <label htmlFor={seedId} className={styles.label}>
                          {zh ? "随机种子" : "Seed"}
                        </label>
                        <div className={styles.seedRow}>
                          <input
                            id={seedId}
                            type="number"
                            className={styles.input}
                            value={seed}
                            disabled={generating}
                            onChange={(e) =>
                              setSeed(Math.max(0, Number(e.target.value)))
                            }
                          />
                          <button
                            type="button"
                            className={styles.seedBtn}
                            disabled={generating}
                            onClick={() =>
                              setSeed(
                                Math.floor(Math.random() * 900_000) + 1000,
                              )
                            }
                          >
                            {zh ? "随机" : "Random"}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className={styles.submitRow}>
              <button
                ref={dialTriggerRef}
                type="button"
                className={`${styles.dialTriggerBtn} ${settingsDialOpen ? styles.dialTriggerBtnOpen : ""}`}
                data-video-dial-trigger="true"
                aria-expanded={settingsDialOpen}
                aria-haspopup="dialog"
                aria-label={
                  zh
                    ? `视频画质与时长设置（当前：${dialSummaryBadge}）`
                    : `Video quality & duration settings (${dialSummaryBadge})`
                }
                data-tip={
                  zh
                    ? "点击展开画质分辨率拨盘、时长与模型设置"
                    : "Open resolution dial, duration & model settings"
                }
                data-tip-side="top"
                onClick={() => setSettingsDialOpen((open) => !open)}
              >
                <DialGlyph />
                <span className={styles.dialTriggerText}>
                  {dialSummaryBadge}
                </span>
              </button>
              <button
                type="button"
                className={styles.generateBtn}
                data-video-generate-btn="true"
                disabled={generating || drafting || !prompt.trim()}
                onClick={() => void runGenerate()}
              >
                <SparkIcon size={15} />
                {drafting
                  ? zh
                    ? `AI 生成提示词中… ${draftElapsedSec}s`
                    : `Drafting prompt… ${draftElapsedSec}s`
                  : generating
                    ? zh
                      ? `${activeModelLabel} 渲染中… ${elapsedSec}s`
                      : `Rendering on ${activeModelLabel}… ${elapsedSec}s`
                    : zh
                      ? `用 ${isMagi ? "Magi-2" : "MiniMax-H3"} 生成视频`
                      : `Generate with ${isMagi ? "Magi-2" : "MiniMax-H3"}`}
              </button>
              {activeJob ? (
                <button
                  type="button"
                  className={styles.cancelBtn}
                  disabled={cancelling}
                  aria-label={
                    zh
                      ? `取消视频任务 ${activeJob.title || activeJob.id}`
                      : `Cancel video job ${activeJob.title || activeJob.id}`
                  }
                  onClick={() => void cancelActiveGenerate(activeJob.id)}
                >
                  {zh ? "取消" : "Cancel"}
                </button>
              ) : null}
            </div>

            {error || studioAgent.error ? (
              <p className={styles.errorBox} role="alert">
                {error || studioAgent.error}
              </p>
            ) : null}
          </div>
        </aside>

        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={
            zh
              ? "拖动调整创作区与视频预览区宽度"
              : "Drag to resize composer and video preview"
          }
          aria-valuemin={MIN_COMPOSER_PCT}
          aria-valuemax={MAX_COMPOSER_PCT}
          aria-valuenow={composerPct}
          data-video-split-handle="true"
          data-tip={
            zh
              ? "左右拖动缩放视频预览区 · 双击恢复均衡"
              : "Drag to resize video pane · Double-click to reset"
          }
          data-tip-side="top"
          className={`${styles.splitHandle} ${resizingSplit ? styles.splitHandleActive : ""}`}
          onPointerDown={handleSplitPointerDown}
          onPointerMove={handleSplitPointerMove}
          onPointerUp={finishSplitDrag}
          onPointerCancel={finishSplitDrag}
          onDoubleClick={() => updateComposerPct(DEFAULT_COMPOSER_PCT)}
          onKeyDown={handleSplitKeyDown}
        >
          <span className={styles.splitHandleGrip} aria-hidden="true" />
        </div>

        <section className={styles.stageCol} data-video-stage="col">
          <div className={styles.stageShell}>
            {liveJobs.length > 0 ? (
              <select
                className={styles.select}
                aria-label={zh ? "正在生成的视频" : "Active video jobs"}
                disabled={submitting || cancelling}
                value={activeJob?.id ?? ""}
                onChange={(event) =>
                  trackJob(event.currentTarget.value || null)
                }
              >
                <option value="">
                  {zh ? "选择要查看的视频任务" : "Select a video job"}
                </option>
                {liveJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title || job.prompt.slice(0, 50)} · {job.model} ·{" "}
                    {job.id.slice(-6)}
                  </option>
                ))}
              </select>
            ) : null}
            <div
              className={styles.viewport}
              data-generating={generating ? "true" : undefined}
            >
              {generating ? (
                <div
                  className={styles.renderingOverlay}
                  data-video-rendering-stage="true"
                  role="status"
                >
                  <div className={styles.spinner} aria-hidden="true" />
                  <strong>
                    {(() => {
                      const stageLabel =
                        activeJob?.status === "downloading"
                          ? zh
                            ? "下载成片中"
                            : "Downloading MP4"
                          : activeJob?.status === "queued"
                            ? zh
                              ? "OASP 排队中"
                              : "Queued on OASP"
                            : zh
                              ? "生成视频中"
                              : "Rendering";
                      const pct =
                        typeof activeJob?.progress === "number" &&
                        activeJob.progress > 0 &&
                        activeJob.progress <= 1
                          ? ` ${Math.round(activeJob.progress * 100)}%`
                          : "";
                      const stageDetail =
                        activeJob?.stage &&
                        activeJob.stage !== "downloading" &&
                        activeJob.stage !== "completed"
                          ? ` · ${activeJob.stage}`
                          : "";
                      return zh
                        ? `正在通过 OASP WS 由 ${activeModelLabel} ${stageLabel}${pct}${stageDetail}… (${elapsedSec}s)`
                        : `${stageLabel} with ${activeModelLabel} via OASP WS${pct}${stageDetail}… (${elapsedSec}s)`;
                    })()}
                  </strong>
                  <span className={styles.renderingMeta}>
                    {activeJob
                      ? `${activeJob.model} · ${activeJob.tier} · ${activeJob.seconds}s`
                      : isMagi
                        ? `magi-2 · ${magiResolution}${magiUpscaleAne ? " + ANE" : ""} · ${seconds}s · ${magiInterpFps}x FPS`
                        : `minimax-h3 · ${tier} · ${seconds}s · ${steps} steps · seed #${seed}`}
                  </span>
                </div>
              ) : activeUrl ? (
                <video
                  key={activeVideo?.id}
                  className={styles.videoEl}
                  src={activeUrl}
                  controls
                  playsInline
                  loop
                />
              ) : (
                <div className={styles.emptyStage}>
                  <FilmGlyph />
                  <strong>
                    {loadingBlobId
                      ? zh
                        ? "正在加载视频流…"
                        : "Loading video…"
                      : zh
                        ? "输入提示词，通过 OASP 统一网关实时生成音画视频"
                        : "Enter a scene prompt to render synchronized video + audio via OASP"}
                  </strong>
                  <p>
                    {zh
                      ? "MiniMax-H3 原生同时生成 24fps 视频与 32kHz 立体声，5 秒实时高清仅需约 16 秒。"
                      : "MiniMax-H3 renders 24fps video with 32 kHz stereo audio natively (~16s for 5s Realtime HD)."}
                  </p>
                </div>
              )}
            </div>

            {activeVideo ? (
              <>
                <div className={styles.stageMetaRow}>
                  <div className={styles.stageHeadLine}>
                    <span className={styles.stageTitle}>
                      {activeVideo.title}
                    </span>
                    <div className={styles.stageActions}>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        disabled={generating}
                        onClick={() => {
                          const nextSeed =
                            Math.floor(Math.random() * 900_000) + 1000;
                          setTitle(activeVideo.title);
                          setPrompt(activeVideo.prompt);
                          setSeed(nextSeed);
                          void runGenerate(nextSeed);
                        }}
                      >
                        <SparkIcon size={12} />
                        {zh ? "换种子重绘" : "Re-roll"}
                      </button>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        onClick={() => {
                          void navigator.clipboard
                            ?.writeText(activeVideo.prompt)
                            .then(() => {
                              setCopied(true);
                              window.setTimeout(() => setCopied(false), 1600);
                            });
                        }}
                      >
                        <CopyIcon size={12} />
                        {copied
                          ? zh
                            ? "已复制"
                            : "Copied"
                          : zh
                            ? "复制提示词"
                            : "Copy prompt"}
                      </button>
                      {activeUrl ? (
                        <a
                          className={styles.downloadBtn}
                          href={activeUrl}
                          download={activeVideo.filename}
                        >
                          <DownloadIcon size={12} />
                          MP4
                        </a>
                      ) : null}
                    </div>
                  </div>
                  <div className={styles.stagePromptWrap}>
                    <p
                      className={`${styles.stagePrompt} ${stagePromptExpanded ? styles.stagePromptExpanded : ""}`}
                    >
                      {activeVideo.prompt}
                    </p>
                    {activeVideo.prompt.length > 180 ? (
                      <button
                        type="button"
                        className={styles.stagePromptToggle}
                        onClick={() => setStagePromptExpanded((v) => !v)}
                      >
                        {stagePromptExpanded
                          ? zh
                            ? "收起提示词"
                            : "Show less"
                          : zh
                            ? "展开完整提示词"
                            : "Show full prompt"}
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className={styles.telemetryRow}>
                  <span className={styles.metricPill}>{activeVideo.model}</span>
                  <span className={styles.metricPill}>
                    {activeVideo.out_res}
                  </span>
                  <span className={styles.metricPill}>
                    {activeVideo.clip_s.toFixed(1)}s · {activeVideo.frames}f
                  </span>
                  <span className={styles.metricPill}>
                    {zh ? "耗时" : "render"} {activeVideo.total_s.toFixed(1)}s
                  </span>
                  {activeVideo.dit_s != null ? (
                    <span
                      className={`${styles.metricPill} ${styles.metricPillSecondary}`}
                    >
                      DiT {activeVideo.dit_s.toFixed(1)}s
                    </span>
                  ) : null}
                  {activeVideo.vdec_s != null ? (
                    <span
                      className={`${styles.metricPill} ${styles.metricPillSecondary}`}
                    >
                      VAE {activeVideo.vdec_s.toFixed(1)}s
                    </span>
                  ) : null}
                  {activeVideo.avae_s != null ? (
                    <span
                      className={`${styles.metricPill} ${styles.metricPillSecondary}`}
                    >
                      Audio {activeVideo.avae_s.toFixed(2)}s
                    </span>
                  ) : null}
                  <span
                    className={`${styles.metricPill} ${styles.metricPillSecondary}`}
                  >
                    seed #{activeVideo.seed}
                  </span>
                  <span
                    className={`${styles.metricPill} ${styles.metricPillSecondary}`}
                  >
                    {formatBytes(activeVideo.size_bytes)}
                  </span>
                </div>
              </>
            ) : null}
          </div>

          <div className={styles.gallerySection}>
            <div className={styles.galleryHead}>
              <strong>
                {zh
                  ? `已生成视频 (${videos.length})`
                  : `Generated videos (${videos.length})`}
              </strong>
              {loadingGallery ? (
                <span>{zh ? "加载中…" : "Loading…"}</span>
              ) : null}
            </div>
            {videos.length > 0 ? (
              <div className={styles.galleryGrid}>
                {videos.map((vid) => (
                  <div
                    key={vid.id}
                    role="button"
                    tabIndex={0}
                    className={`${styles.galleryCard} ${activeVideo?.id === vid.id ? styles.galleryCardActive : ""}`}
                    onClick={() => setSelectedId(vid.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedId(vid.id);
                      }
                    }}
                  >
                    <div className={styles.galleryCardTop}>
                      <span className={styles.galleryTitle}>{vid.title}</span>
                      {confirmDeleteId === vid.id ? (
                        <div
                          className={styles.confirmGroup}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className={styles.dangerMiniBtn}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void handleDelete(vid.id);
                            }}
                          >
                            {zh ? "删除" : "Delete"}
                          </button>
                          <button
                            type="button"
                            className={styles.cancelMiniBtn}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            {zh ? "取消" : "Cancel"}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={zh ? "删除视频" : "Delete video"}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(vid.id);
                          }}
                        >
                          <TrashIcon size={12} />
                        </button>
                      )}
                    </div>
                    <p className={styles.galleryPrompt}>{vid.prompt}</p>
                    <div className={styles.galleryFoot}>
                      <span>
                        {vid.model} · {vid.out_res} · {vid.clip_s.toFixed(1)}s
                      </span>
                      <span>{vid.total_s.toFixed(1)}s</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : !loadingGallery ? (
              <p className={styles.subtitle}>
                {zh
                  ? "暂无已保存的视频，点击左侧「生成视频」开始创作。"
                  : "No saved clips yet. Click Generate Video on the left to create your first clip."}
              </p>
            ) : null}
          </div>
        </section>
      </div>

      {libraryOpen ? (
        <Suspense fallback={null}>
          <H3PromptLibraryModal
            language={language}
            hasSubjectContext={Boolean(
              prompt.trim() || title.trim() || noteContext?.notes.length,
            )}
            onClose={() => setLibraryOpen(false)}
            onApplyDirect={handleApplyLibraryDirect}
            onAdaptStyle={handleAdaptLibraryStyle}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

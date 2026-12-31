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
import type { OctosUiClient } from "@octos-org/octospace-client/protocol";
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
  type H3PromptTemplate,
  type H3ShotPacing,
} from "./h3-director.ts";
import type { MediaStudioSeed } from "../notebook/notebook-generation.ts";
import type { ManagedBackgroundSessionHost } from "../session/use-octos-session.ts";
import { setDraftSkill } from "../skills/draft.ts";
import {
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
  label: string;
  meta: string;
  labelZh: string;
  metaZh: string;
}[] = [
  {
    id: "realtime_hd",
    label: "Realtime HD",
    meta: "768×448 → 1536×896 · Fastest (~16s)",
    labelZh: "实时高清",
    metaZh: "768×448 → 1536×896 · 约 16 秒",
  },
  {
    id: "hd_1080p",
    label: "HD 1080p",
    meta: "896×512 → 1792×1024 · ANE 2x SR",
    labelZh: "1080p 高清",
    metaZh: "896×512 → 1792×1024 · 双 ANE 超分",
  },
  {
    id: "cinema_768p",
    label: "Cinema 768p",
    meta: "Native 1344×768 · Dense detail",
    labelZh: "电影原生 768p",
    metaZh: "原生 1344×768 · 高细节",
  },
  {
    id: "uhd_2k",
    label: "UHD 2K",
    meta: "1344×768 → 2688×1536 · Maximum",
    labelZh: "2K 超清",
    metaZh: "1344×768 → 2688×1536 · 最高画质",
  },
];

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

const PROMPT_PRESETS = [
  {
    labelEn: "Starship Launch",
    labelZh: "星舰发射",
    promptEn:
      "A giant stainless-steel Starship rocket ignites 33 Raptor engines on a coastal launchpad at dawn, billowing orange flames and glowing steam clouds rising into a deep blue sky, thunderous low-frequency rocket roar and crackling shockwaves, cinematic 35mm tracking shot.",
    promptZh:
      "黎明时分海岸发射台上，巨型不锈钢星舰点燃全部猛禽发动机，炽热橘红尾焰与翻涌白烟冲上深蓝天空，镜头仰拍缓慢推进，伴随震撼的低频火箭轰鸣与气流呼啸声，电影级 35mm 实拍质感。",
  },
  {
    labelEn: "Ocean Sunset",
    labelZh: "落日海岸",
    promptEn:
      "Golden sunset light reflecting across slow rolling ocean waves along a dark volcanic beach, gentle wind sweeping sea mist through the warm air, soft ambient surf and distant seagulls, serene cinematic wide shot.",
    promptZh:
      "金色夕阳洒在缓慢涌动的海浪与黑色火山岩沙滩上，轻柔海风卷起薄雾，柔和海浪拍岸声与远处海鸥鸣叫，宁静电影广角镜头。",
  },
  {
    labelEn: "Cyberpunk Rain",
    labelZh: "雨夜赛博街景",
    promptEn:
      "Rain-slicked neon alleyway in a futuristic East Asian metropolis at night, holographic kanji reflections shimmering in puddles as a lone figure walks past steaming street stalls, steady rain and distant synth hum, handheld anamorphic lens.",
    promptZh:
      "未来东亚都市的雨夜霓虹小巷，全息招牌倒映在积水中，行人撑伞走过热气腾腾的路边摊，细密雨声与低沉城市环境音交织，变形宽银幕手持镜头。",
  },
  {
    labelEn: "Bamboo Rain",
    labelZh: "竹林细雨",
    promptEn:
      "Morning mist drifting through a lush emerald bamboo forest after gentle spring rain, glistening water droplets falling from leaves in slow motion, crisp birdsong and soft rustling bamboo leaves, natural documentary cinematography.",
    promptZh:
      "春雨初歇的翠绿竹林间晨雾缭绕，晶莹水珠从竹叶缓缓滑落，清脆鸟鸣与微风拂过竹林的沙沙声，自然纪录片慢动作镜头。",
  },
] as const;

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
  const [composerPct, setComposerPct] = useState<number>(readStoredComposerPct);
  const [resizingSplit, setResizingSplit] = useState(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const composerScrollRef = useRef<HTMLDivElement | null>(null);
  const advancedPanelRef = useRef<HTMLDivElement | null>(null);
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
  const txCounterRef = useRef(0);

  const abortRef = useRef<AbortController | null>(null);
  const urlsRef = useRef<Record<string, string>>({});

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
      },
    ) => {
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
          clearBefore: !refineOpts?.currentScript,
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
            ? 'Deep Research mode is ENABLED: follow the `deep-research` skill and make `workflow_run` (`driver: "web-tools"`, `workflow: "deep_research"`, `next: "continue"`) your FIRST web action to verify real-world visual/technical facts, then immediately write the structured MiniMax-H3 director prompt from those findings in this same turn.'
            : "You have full Octos tools (workspace files, memory, deep-research workflow, web search). Only invoke tools when the user explicitly references workspace files/notes or asks to research real-world details; otherwise draft or refine the visual-and-audio prompt directly without calling tools.";
      const rawPrompt = buildH3DirectorPrompt({
        targetLang: resolvedLang,
        seconds: refineOpts?.secondsOverride ?? seconds,
        pacing: refineOpts?.pacingOverride ?? shotPacing,
        audioMode: refineOpts?.audioModeOverride ?? audioMode,
        networkPolicyInstruction,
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
          refineOpts?.instruction?.trim() ||
          (refineOpts?.styleBlueprint
            ? zh
              ? `套用「${refineOpts.styleBlueprint.title}」风格改写分镜`
              : `Adapt style "${refineOpts.styleBlueprint.title}"`
            : zh
              ? `生成「${vidTitle}」H3 分镜提示词`
              : `Draft H3 storyboard for "${vidTitle}"`),
        promptText: finalPromptText,
        onStreamDelta: (accumulated) => {
          const live = extractVideoScenePrompt(accumulated);
          if (live) {
            setDraftTx((cur) => updateDraftTransactionPreview(cur, txId, live));
          }
        },
      });
      if (outcome.status !== "completed" || !outcome.text) {
        setDraftTx((cur) => rollbackDraftTransaction(cur, txId));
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
        if (refineOpts?.instruction) setRefineInput("");
      } else {
        setDraftTx((cur) => rollbackDraftTransaction(cur, txId));
      }
    },
    [audioMode, language, seconds, shotPacing, studioAgent, zh],
  );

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
      const scroller = composerScrollRef.current;
      if (panel) {
        panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      if (scroller) {
        scroller.scrollTo({
          top: scroller.scrollHeight,
          behavior: "smooth",
        });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [advancedParamsOpen]);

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
          <span
            className={styles.modelPill}
            data-video-active-model={videoModel}
          >
            <span className={styles.liveDot} aria-hidden="true" />
            {isMagi ? "Magi-2" : "MiniMax-H3"} · OASP
          </span>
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
            <div className={styles.field}>
              <span className={styles.label}>
                {zh
                  ? "生成模型（OASP 统一网关）"
                  : "Video Engine (OASP Gateway)"}
              </span>
              <div
                className={styles.modelGrid}
                role="radiogroup"
                data-video-model-selector="true"
              >
                {VIDEO_MODELS.map((m) => {
                  const online = availableModels.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={videoModel === m.id}
                      data-video-model-option={m.id}
                      className={`${styles.tierCard} ${videoModel === m.id ? styles.tierCardActive : ""}`}
                      disabled={generating}
                      onClick={() => selectVideoModel(m.id)}
                    >
                      <span className={styles.modelCardHead}>
                        <span className={styles.tierTitle}>{m.label}</span>
                        <span className={styles.modelBadge}>
                          {online
                            ? zh
                              ? m.badgeZh
                              : m.badgeEn
                            : zh
                              ? "未探测"
                              : "Offline"}
                        </span>
                      </span>
                      <span className={styles.tierMeta}>
                        {zh ? m.metaZh : m.metaEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor={titleId} className={styles.label}>
                {zh ? "标题（可选）" : "Title (optional)"}
              </label>
              <input
                id={titleId}
                type="text"
                className={styles.input}
                placeholder={
                  zh ? "例如：黎明星舰发射" : "e.g. Starship Launch at Dawn"
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={generating}
              />
            </div>

            <div className={styles.field}>
              <div className={styles.fieldHead}>
                <label htmlFor={promptId} className={styles.label}>
                  {zh ? "画面与声音描述" : "Scene & audio prompt"}
                </label>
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
              <div className={styles.presetRow}>
                <button
                  type="button"
                  className={styles.libraryChip}
                  data-h3-library-open="true"
                  data-tip={
                    zh
                      ? "浏览 30 条精选 MiniMax-H3 官方与社区分镜模板，支持一键填入或套用风格改写"
                      : "Browse 30 curated MiniMax-H3 templates — insert directly or adapt style with Octos"
                  }
                  data-tip-side="top"
                  disabled={generating || drafting}
                  onClick={() => setLibraryOpen(true)}
                >
                  <BookOpenIcon size={11} />
                  {zh ? "H3 灵感库 (30)" : "H3 Library (30)"}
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
                        title.trim() || (zh ? "H3 分镜短片" : "H3 Storyboard"),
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
                {noteContext ? (
                  <>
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
                  </>
                ) : null}
                {PROMPT_PRESETS.map((preset) => (
                  <button
                    key={preset.labelEn}
                    type="button"
                    className={styles.presetChip}
                    disabled={generating || drafting}
                    onClick={() => {
                      setDraftTx((cur) =>
                        updateCommittedDraft(
                          cur,
                          {
                            title: zh ? preset.labelZh : preset.labelEn,
                            content: zh ? preset.promptZh : preset.promptEn,
                            noteContext: null,
                          },
                          { cancelPending: true },
                        ),
                      );
                    }}
                  >
                    <SparkIcon size={11} />
                    {zh ? preset.labelZh : preset.labelEn}
                  </button>
                ))}
              </div>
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
              <div className={styles.refineRow} data-video-finetune="root">
                <input
                  type="text"
                  className={styles.refineInput}
                  data-video-finetune-input="true"
                  placeholder={
                    prompt.trim()
                      ? zh
                        ? "告诉 Octos 微调分镜（支持读工作区报告/查资料，如：改为黄金时刻低角度慢推，增强风声和海浪声）"
                        : 'Ask Octos to refine prompt (e.g. "Golden hour low-angle dolly-in, richer ocean surf")'
                      : zh
                        ? "输入简短想法或引用工作区文件，让 Octos 扩写为电影级音画分镜提示词…"
                        : "Enter an idea or workspace reference for Octos to expand into a cinematic video+audio prompt…"
                  }
                  value={refineInput}
                  disabled={generating || drafting}
                  onChange={(e) => setRefineInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.nativeEvent.isComposing &&
                      refineInput.trim()
                    ) {
                      e.preventDefault();
                      void runVideoPromptDraft(
                        noteContext?.notes ?? [],
                        title.trim() || (zh ? "定制视频" : "Custom Video"),
                        "auto",
                        {
                          ...(prompt.trim() ? { currentScript: prompt } : {}),
                          instruction: refineInput.trim(),
                          userTypedInstruction: true,
                        },
                      );
                    }
                  }}
                />
                {drafting ? (
                  <button
                    type="button"
                    className={styles.refineBtn}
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
                    className={styles.refineBtn}
                    data-video-finetune-send="true"
                    disabled={generating || !refineInput.trim()}
                    onClick={() =>
                      void runVideoPromptDraft(
                        noteContext?.notes ?? [],
                        title.trim() || (zh ? "定制视频" : "Custom Video"),
                        "auto",
                        {
                          ...(prompt.trim() ? { currentScript: prompt } : {}),
                          instruction: refineInput.trim(),
                          userTypedInstruction: true,
                        },
                      )
                    }
                  >
                    <SparkIcon size={11} />
                    {zh ? "Octos 优化" : "Refine"}
                  </button>
                )}
              </div>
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

            <div className={styles.field}>
              <span className={styles.label}>
                {isMagi
                  ? zh
                    ? "Magi-2 画质与超分"
                    : "Magi-2 resolution & SR"
                  : zh
                    ? "画质档位"
                    : "Resolution tier"}
              </span>
              {isMagi ? (
                <div className={styles.tierGrid} role="radiogroup">
                  {MAGI_PRESETS.map((opt) => {
                    const activePreset =
                      magiResolution === opt.resolution &&
                      magiUpscaleAne === opt.upscaleAne;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={activePreset}
                        data-magi-preset={opt.id}
                        className={`${styles.tierCard} ${activePreset ? styles.tierCardActive : ""}`}
                        disabled={generating}
                        onClick={() => {
                          setMagiResolution(opt.resolution);
                          setMagiUpscaleAne(opt.upscaleAne);
                        }}
                      >
                        <span className={styles.tierTitle}>
                          {zh ? opt.labelZh : opt.labelEn}
                        </span>
                        <span className={styles.tierMeta}>
                          {zh ? opt.metaZh : opt.metaEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className={styles.tierGrid} role="radiogroup">
                  {TIER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={tier === opt.id}
                      className={`${styles.tierCard} ${tier === opt.id ? styles.tierCardActive : ""}`}
                      disabled={generating}
                      onClick={() => setTier(opt.id)}
                    >
                      <span className={styles.tierTitle}>
                        {zh ? opt.labelZh : opt.label}
                      </span>
                      <span className={styles.tierMeta}>
                        {zh ? opt.metaZh : opt.meta}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className={styles.field}>
              <span className={styles.label}>
                {zh ? "视频时长" : "Duration"}
              </span>
              <div className={styles.pillGroup} role="radiogroup">
                {(isMagi ? ([5, 8, 10] as const) : DURATIONS).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    role="radio"
                    aria-checked={seconds === sec}
                    className={`${styles.pillBtn} ${seconds === sec ? styles.pillBtnActive : ""}`}
                    disabled={generating}
                    onClick={() => setSeconds(sec)}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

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
                          {zh ? "插帧倍率 (interp_fps)" : "Frame Interpolation"}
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
                          setSeed(Math.floor(Math.random() * 900_000) + 1000)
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

          <div
            className={styles.composerFooter}
            data-video-studio-footer="true"
          >
            <div className={styles.submitRow}>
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

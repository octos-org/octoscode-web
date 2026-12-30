import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { OctosUiClient } from "@octos-org/octoscode-client/protocol";
import type {
  VideoRecord,
  VideoSrMode,
  VideoTier,
} from "@octos-org/octoscode-client/media-proxy";
import {
  CopyIcon,
  DownloadIcon,
  SparkIcon,
  TrashIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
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
 * Full-canvas Video Generation Studio powered by ms001 MiniMax-H3 (4-Mac MLX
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
  const [tier, setTier] = useState<VideoTier>("realtime_hd");
  const [seconds, setSeconds] = useState<number>(5);
  const [steps, setSteps] = useState<number>(2);
  const [srMode, setSrMode] = useState<VideoSrMode>("ane");
  const [seed, setSeed] = useState<number>(
    () => Math.floor(Math.random() * 900_000) + 1000,
  );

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

  const [generating, setGenerating] = useState(false);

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
      const allocatedNotes =
        sourceNotes.length > 0
          ? allocateNoteContext(
              sourceNotes,
              STUDIO_NOTE_CONTEXT_CHAR_BUDGET,
              vidTitle,
            )
          : null;
      const resolvedLang =
        targetLang !== "auto"
          ? targetLang
          : /[\u4e00-\u9fff]/.test(
                refineOpts?.instruction ||
                  prev ||
                  allocatedNotes?.combinedMarkdown ||
                  "",
              )
            ? "chinese"
            : zh
              ? "chinese"
              : "english";
      const targetLangName = resolvedLang === "chinese" ? "Chinese" : "English";
      const useDeepResearch =
        studioAgent.deepResearch && studioAgent.permission.network === "allow";
      const networkPolicyInstruction =
        studioAgent.permission.network === "deny"
          ? "Network access is BLOCKED by the user's permission mode. Do NOT call workflow_run, web_search, web_fetch, or external network tools; work strictly from the provided notes, prompt, and local workspace files."
          : useDeepResearch
            ? 'Deep Research mode is ENABLED: follow the `deep-research` skill and make `workflow_run` (`driver: "web-tools"`, `workflow: "deep_research"`, `next: "continue"`) your FIRST web action to verify real-world visual/technical facts, then immediately write the single MiniMax-H3 scene prompt from those findings in this same turn.'
            : "You have full Octos tools (workspace files, memory, deep-research workflow, web search). Only invoke tools when the user explicitly references workspace files/notes or asks to research real-world details; otherwise draft or refine the visual-and-audio prompt directly without calling tools.";
      const sections: string[] = [
        `You are the Octos Video Studio director writing a single visual-and-audio generation prompt for MiniMax-H3 (synchronized video + 32 kHz stereo audio) strictly in ${targetLangName}.`,
        networkPolicyInstruction,
        "Output ONLY one complete, concise, vivid paragraph directly in your final text reply (under 260 Chinese characters or 75 English words) describing concrete visual imagery, camera motion, lighting, atmosphere, and ambient sound effects. Do NOT call exec_command or write_file. No Markdown, no quotes, no bullet lists, no preamble.",
        `Topic: ${vidTitle}.`,
      ];
      if (prev) sections.push(`Current prompt:\n${prev}`);
      if (allocatedNotes?.combinedMarkdown) {
        sections.push(`Reference notes:\n${allocatedNotes.combinedMarkdown}`);
      }
      if (refineOpts?.instruction?.trim()) {
        sections.push(`User instruction:\n${refineOpts.instruction.trim()}`);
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
      const outcome = await studioAgent.sendTurn({
        displayLabel:
          refineOpts?.instruction?.trim() ||
          (zh
            ? `生成「${vidTitle}」分镜提示词`
            : `Draft prompt for "${vidTitle}"`),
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
    [language, studioAgent, zh],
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

  useEffect(() => {
    void loadGallery(false);
  }, [loadGallery]);

  const wasActiveRef = useRef(active);
  useEffect(() => {
    if (active && !wasActiveRef.current) {
      void loadGallery(true);
    }
    wasActiveRef.current = active;
  }, [active, loadGallery]);

  useEffect(() => {
    if (!active) return;
    const onFocus = () => void loadGallery(true);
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
    setGenerating(true);
    setError(null);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const api = await client.mediaProxyCommands();
      const created = await api.generateVideo({
        prompt: trimmed,
        ...(title.trim() ? { title: title.trim() } : {}),
        tier,
        seconds,
        steps,
        seed: usedSeed,
        sr_mode: srMode,
        signal: controller.signal,
      });
      const blob = await api.fetchMediaBlob(created.handle, controller.signal);
      const url = URL.createObjectURL(blob);
      urlsRef.current[created.id] = url;
      setVideoUrls((prev) => ({ ...prev, [created.id]: url }));
      setVideos((prev) => [
        created,
        ...prev.filter((item) => item.id !== created.id),
      ]);
      setSelectedId(created.id);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          err instanceof Error ? err.message : t("Video generation failed"),
        );
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setGenerating(false);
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
              {zh
                ? "ms001 四机 MiniMax-H3 · 音画同步 MP4 + 双 ANE 实时超分"
                : "ms001 4-Mac MiniMax-H3 · Synchronized Video + 32 kHz Stereo Audio"}
            </p>
          </div>
        </div>
        <div className={styles.headerRight}>
          <span className={styles.modelPill}>
            <span className={styles.liveDot} aria-hidden="true" />
            MiniMax-H3 · ms001
          </span>
        </div>
      </header>

      <div className={styles.workspace}>
        <aside
          className={styles.composer}
          aria-label={zh ? "视频参数设置" : "Video generator controls"}
        >
          <div className={styles.composerScroll}>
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
                rows={5}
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
                {zh ? "画质档位" : "Resolution tier"}
              </span>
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
            </div>

            <div className={styles.field}>
              <span className={styles.label}>
                {zh ? "视频时长" : "Duration"}
              </span>
              <div className={styles.pillGroup} role="radiogroup">
                {DURATIONS.map((sec) => (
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
                  onChange={(e) => setSrMode(e.target.value as VideoSrMode)}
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
                  onChange={(e) => setSeed(Math.max(0, Number(e.target.value)))}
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
                      ? `H3 渲染中… ${elapsedSec}s`
                      : `Rendering on H3… ${elapsedSec}s`
                    : zh
                      ? "生成视频"
                      : "Generate Video"}
              </button>
              {generating ? (
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => abortRef.current?.abort()}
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

        <section className={styles.stageCol}>
          <div className={styles.stageShell}>
            <div className={styles.viewport}>
              {activeUrl ? (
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
                        ? "输入提示词，在 ms001 四机集群上实时生成音画视频"
                        : "Enter a scene prompt to render synchronized video + audio on ms001"}
                  </strong>
                  <p>
                    {zh
                      ? "MiniMax-H3 原生同时生成 24fps 视频与 32kHz 立体声，5 秒实时高清仅需约 16 秒。"
                      : "MiniMax-H3 renders 24fps video with 32 kHz stereo audio natively (~16s for 5s Realtime HD)."}
                  </p>
                </div>
              )}

              {generating ? (
                <div className={styles.renderingOverlay} role="status">
                  <div className={styles.spinner} aria-hidden="true" />
                  <strong>
                    {zh
                      ? `正在由 ms001 MiniMax-H3 生成视频… (${elapsedSec}s)`
                      : `Rendering with ms001 MiniMax-H3… (${elapsedSec}s)`}
                  </strong>
                  <span className={styles.tierMeta}>
                    {tier} · {seconds}s · {steps} steps · seed #{seed}
                  </span>
                </div>
              ) : null}
            </div>

            {activeVideo ? (
              <>
                <div className={styles.stageMetaRow}>
                  <div className={styles.stageTitleGroup}>
                    <span className={styles.stageTitle}>
                      {activeVideo.title}
                    </span>
                    <p className={styles.stagePrompt}>{activeVideo.prompt}</p>
                  </div>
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
                    <span className={styles.metricPill}>
                      DiT {activeVideo.dit_s.toFixed(1)}s
                    </span>
                  ) : null}
                  {activeVideo.vdec_s != null ? (
                    <span className={styles.metricPill}>
                      VAE {activeVideo.vdec_s.toFixed(1)}s
                    </span>
                  ) : null}
                  {activeVideo.avae_s != null ? (
                    <span className={styles.metricPill}>
                      Audio {activeVideo.avae_s.toFixed(2)}s
                    </span>
                  ) : null}
                  <span className={styles.metricPill}>
                    seed #{activeVideo.seed}
                  </span>
                  <span className={styles.metricPill}>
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
                        {vid.out_res} · {vid.clip_s.toFixed(1)}s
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
    </div>
  );
}

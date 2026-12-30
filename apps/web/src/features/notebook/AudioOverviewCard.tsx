import { useEffect, useId, useRef, useState } from "react";
import type {
  MediaCapabilities,
  PodcastTurnInput,
  VoiceRecord,
} from "@octos-org/octospace-client/media-proxy";
import {
  DownloadIcon,
  SparkIcon,
  TrashIcon,
  UploadIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { micRecordingErrorMessage } from "../composer/mic-recording-error.ts";
import {
  PODCAST_LANGUAGE_OPTIONS,
  cleanSpokenText,
  draftDialogueFromMarkdown,
  readStoredPodcastLanguage,
  writeStoredPodcastLanguage,
  type PodcastSpeechLanguage,
} from "../podcast/podcast-language.ts";
import type { NotebookController } from "./use-notebook.ts";
import styles from "./AudioOverviewCard.module.css";

export interface AudioOverviewCardProps {
  notebook: NotebookController;
  language: "en" | "zh";
  turnRunning: boolean;
  mediaCapabilities?: MediaCapabilities | null | undefined;
  /** Optional external markdown (e.g. a saved Studio deliverable or completed Research reply). */
  seedContent?: {
    title: string;
    markdown: string;
    autoGenerate?: boolean;
    nonce: number;
  } | null;
  podcastSkillAvailable: boolean;
  onRunAgentPodcast: () => void;
  onOpenPodcastStudio?:
    | ((seed?: {
        title?: string;
        script?: string;
        sourceMarkdown?: string;
        sourceCount?: number;
        autoGenerate?: boolean;
      }) => void)
    | undefined;
}

interface GeneratedEpisode {
  title: string;
  objectUrl: string;
  filename: string;
  durationSec: number | null;
  turnCount: number;
  hostALabel: string;
  hostBLabel: string;
  turns: PodcastTurnInput[];
}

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

function formatDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec <= 0) return "";
  const total = Math.round(sec);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * NotebookLM-style Audio Overview & Voice Cloning card inside StudioTab.
 * Lazy-loaded with StudioTab so initial JS/CSS budgets remain untouched.
 */
export function AudioOverviewCard({
  notebook,
  language,
  turnRunning,
  mediaCapabilities,
  seedContent,
  podcastSkillAvailable,
  onRunAgentPodcast,
  onOpenPodcastStudio,
}: AudioOverviewCardProps) {
  const t = useUiText();
  const ttsAvailable = Boolean(mediaCapabilities?.tts);
  const canCloneVoice =
    Boolean(mediaCapabilities?.voice_clone) && notebook.canWrite;
  const hostAId = useId();
  const hostBId = useId();
  const speechLangId = useId();
  const cloneNameId = useId();
  const cloneLangId = useId();
  const scriptId = useId();

  const [voices, setVoices] = useState<VoiceRecord[]>([]);
  const [voicesReady, setVoicesReady] = useState(false);
  const [hostAVoice, setHostAVoice] = useState(
    language === "zh" ? "host_a" : "ellen",
  );
  const [hostBVoice, setHostBVoice] = useState("host_b");
  const [speechLang, setSpeechLang] = useState<PodcastSpeechLanguage>(() =>
    readStoredPodcastLanguage(),
  );
  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneName, setCloneName] = useState("");
  const [cloneLang, setCloneLang] = useState<"Chinese" | "English">(
    language === "zh" ? "Chinese" : "English",
  );
  const [cloneClip, setCloneClip] = useState<{
    blob: Blob;
    filename: string;
  } | null>(null);
  const [recordingClone, setRecordingClone] = useState(false);
  const [cloneBusy, setCloneBusy] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [scriptDraft, setScriptDraft] = useState("");
  const [draftingScript, setDraftingScript] = useState(false);
  const [synthesizing, setSynthesizing] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [episode, setEpisode] = useState<GeneratedEpisode | null>(null);

  const cloneRecorderRef = useRef<MediaRecorder | null>(null);
  const cloneStreamRef = useRef<MediaStream | null>(null);
  const cloneChunksRef = useRef<Blob[]>([]);
  const cloneFileRef = useRef<HTMLInputElement>(null);
  const prevUrlRef = useRef<string | null>(null);
  const pendingAutoGenRef = useRef<{
    nonce: number;
    title: string;
    script: string;
  } | null>(null);

  useEffect(() => {
    if (!ttsAvailable) {
      setVoices([]);
      setVoicesReady(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    void notebook
      .mediaProxy()
      .then((api) => (api ? api.listVoices(controller.signal) : []))
      .then((list) => {
        if (!active) return;
        setVoices(list);
        setVoicesReady(true);
        if (list.length > 0) {
          setHostAVoice((cur) =>
            list.some((v) => v.id === cur) ? cur : list[0]!.id,
          );
          setHostBVoice((cur) =>
            list.some((v) => v.id === cur) ? cur : (list[1]?.id ?? list[0]!.id),
          );
        }
      })
      .catch(() => {
        if (active) setVoicesReady(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [notebook.mediaProxy, ttsAvailable]);

  useEffect(() => {
    return () => {
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
      const recorder = cloneRecorderRef.current;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        try {
          if (recorder.state !== "inactive") recorder.stop();
        } catch {
          // ignore cleanup error
        }
        cloneRecorderRef.current = null;
      }
      cloneStreamRef.current?.getTracks().forEach((track) => track.stop());
      cloneStreamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!seedContent) return;
    const drafted = draftDialogueFromMarkdown(
      seedContent.title,
      seedContent.markdown,
      speechLang,
      language,
    );
    setScriptDraft(drafted);
    setScriptOpen(true);
    setError(null);
    if (seedContent.autoGenerate) {
      pendingAutoGenRef.current = {
        nonce: seedContent.nonce,
        title: seedContent.title,
        script: drafted,
      };
    }
  }, [seedContent?.nonce]);

  const reloadVoices = async () => {
    const api = await notebook.mediaProxy();
    if (!api) return;
    const list = await api.listVoices();
    setVoices(list);
    setVoicesReady(true);
    if (list.length > 0) {
      setHostAVoice((cur) =>
        list.some((v) => v.id === cur) ? cur : list[0]!.id,
      );
      setHostBVoice((cur) =>
        list.some((v) => v.id === cur) ? cur : (list[1]?.id ?? list[0]!.id),
      );
    }
  };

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
        t(
          "Browser microphone recording is unavailable; upload an audio clip instead.",
        ),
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
        stream.getTracks().forEach((track) => track.stop());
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
    } catch (error) {
      cloneStreamRef.current?.getTracks().forEach((track) => track.stop());
      cloneStreamRef.current = null;
      cloneRecorderRef.current = null;
      setRecordingClone(false);
      setError(micRecordingErrorMessage(error, t));
    }
  }

  async function submitVoiceClone() {
    if (!cloneClip || !cloneName.trim()) return;
    setCloneBusy(true);
    setError(null);
    try {
      const api = await notebook.mediaProxy();
      if (!api) throw new Error(t("Server connection is not ready"));
      const registered = await api.registerVoice({
        audio: cloneClip.blob,
        filename: cloneClip.filename,
        name: cloneName.trim(),
        lang: cloneLang,
      });
      await reloadVoices();
      setHostAVoice(registered.id);
      setCloneName("");
      setCloneClip(null);
      setCloneOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Voice cloning failed"));
    } finally {
      setCloneBusy(false);
    }
  }

  async function handleDeleteVoice(id: string) {
    setError(null);
    try {
      const api = await notebook.mediaProxy();
      if (!api) return;
      await api.deleteVoice(id);
      await reloadVoices();
      if (hostAVoice === id)
        setHostAVoice(voices.find((v) => v.id !== id)?.id ?? "vivian");
      if (hostBVoice === id)
        setHostBVoice(
          voices.find((v) => v.id !== id && v.id !== hostAVoice)?.id ?? "ryan",
        );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Failed to remove voice"),
      );
    }
  }

  async function draftScriptWithLlm(
    sourceTitle: string,
    sourceMarkdown: string,
  ): Promise<string> {
    setDraftingScript(true);
    setError(null);
    try {
      const api = await notebook.mediaProxy();
      if (!api) throw new Error(t("Server connection is not ready"));
      const hostALabel = voices.find((v) => v.id === hostAVoice)?.name;
      const hostBLabel = voices.find((v) => v.id === hostBVoice)?.name;
      const drafted = await api.draftMedia({
        kind: "podcast",
        title: sourceTitle,
        content: sourceMarkdown,
        language: speechLang,
        ...(hostALabel ? { host_a: hostALabel } : {}),
        ...(hostBLabel ? { host_b: hostBLabel } : {}),
        turns: 6,
      });
      setScriptDraft(drafted.text);
      setScriptOpen(true);
      return drafted.text;
    } finally {
      setDraftingScript(false);
    }
  }

  async function collectActiveContext(): Promise<{
    title: string;
    content: string;
  }> {
    const selectedSources = notebook.sources.filter(
      (s) => s.selected && s.status === "ready",
    );
    if (selectedSources.length > 0) {
      const chunkRes = await notebook.readSourceChunks({
        sourceId: selectedSources[0]!.id,
        offset: 0,
        limit: 5,
      });
      const excerpt = (chunkRes?.chunks ?? [])
        .map((c) => c.snippet)
        .join("\n\n");
      return {
        title: selectedSources[0]!.title,
        content: excerpt || selectedSources[0]!.title,
      };
    }
    if (notebook.notes.length > 0) {
      const picks = notebook.notes.slice(0, 3);
      return {
        title: picks[0]!.title.replace(/^\[[^\]]+\]\s*/, "").trim(),
        content: picks
          .map((n) => `## ${n.title}\n${n.content_markdown}`)
          .join("\n\n"),
      };
    }
    throw new Error(
      t("Select a source, save a note, or enter a dialogue script first."),
    );
  }

  async function handoffToPodcastStudio(mode: "generate" | "draft") {
    if (!onOpenPodcastStudio) return false;
    setError(null);
    const trimmed = scriptDraft.trim();
    if (trimmed) {
      onOpenPodcastStudio({
        title: seedContent?.title || t("Notebook Audio Overview"),
        ...(mode === "generate"
          ? { script: trimmed, autoGenerate: true }
          : { sourceMarkdown: trimmed, sourceCount: 1 }),
      });
      return true;
    }
    const ctx = await collectActiveContext();
    onOpenPodcastStudio({
      title: ctx.title,
      sourceMarkdown: ctx.content,
      sourceCount: Math.max(
        1,
        notebook.selectedSourceIds.length || notebook.notes.length,
      ),
    });
    return true;
  }

  async function synthesizePodcast(override?: {
    script?: string;
    title?: string;
  }) {
    if (!override && onOpenPodcastStudio) {
      try {
        await handoffToPodcastStudio("generate");
        return;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : t("Podcast synthesis failed"),
        );
        return;
      }
    }
    setSynthesizing(true);
    setError(null);
    try {
      const api = await notebook.mediaProxy();
      if (!api) throw new Error(t("Server connection is not ready"));

      let script = (override?.script ?? scriptDraft).trim();
      let episodeTitle =
        override?.title || seedContent?.title || t("Notebook Audio Overview");

      if (!script) {
        const ctx = await collectActiveContext();
        episodeTitle = ctx.title;
        script = await draftScriptWithLlm(ctx.title, ctx.content);
      }

      const turns = parseDialogueScript(
        script,
        hostAVoice,
        hostBVoice,
        speechLang,
      );
      if (turns.length === 0) {
        throw new Error(t("Dialogue script has no speakable lines."));
      }

      const labelFor = (id: string) =>
        voices.find((v) => v.id === id)?.name ?? id;
      const result = await api.generatePodcast({
        turns,
        pause_ms: 300,
        response_format: "mp3",
        title: episodeTitle,
        host_a_label: labelFor(hostAVoice),
        host_b_label: labelFor(hostBVoice),
      });
      const blob = await api.fetchMediaBlob(result.handle);
      const objectUrl = URL.createObjectURL(blob);
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
      prevUrlRef.current = objectUrl;

      setEpisode({
        title: episodeTitle,
        objectUrl,
        filename: result.filename,
        durationSec: result.duration_sec ?? null,
        turnCount: result.turn_count,
        hostALabel: labelFor(hostAVoice),
        hostBLabel: labelFor(hostBVoice),
        turns,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Podcast synthesis failed"),
      );
    } finally {
      setSynthesizing(false);
    }
  }

  useEffect(() => {
    const pending = pendingAutoGenRef.current;
    if (!pending || !voicesReady || synthesizing) return;
    pendingAutoGenRef.current = null;
    void synthesizePodcast({ script: pending.script, title: pending.title });
  }, [voicesReady, synthesizing, seedContent?.nonce]);

  const customVoices = voices.filter((v) => !v.builtin);
  const voiceOptions =
    voices.length > 0
      ? voices
      : [
          {
            id: "host_a",
            name: "Host A (Default)",
            lang: "Chinese",
            builtin: true,
          },
          {
            id: "host_b",
            name: "Host B (Default)",
            lang: "Chinese",
            builtin: true,
          },
          {
            id: "ellen",
            name: "Ellen (Built-in)",
            lang: "English",
            builtin: true,
          },
        ];

  return (
    <section
      className={styles.card}
      aria-label={t("Audio Overview & Voice Clone")}
    >
      <div className={styles.topRow}>
        <div className={styles.titleRow}>
          <span className={styles.waveBadge} aria-hidden="true">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M3 12v3a9 9 0 0 0 18 0v-3" />
              <path d="M4 13h2v6H4zM18 13h2v6h-2z" />
            </svg>
          </span>
          <div>
            <strong className={styles.title}>{t("Audio Overview")}</strong>
            <span className={styles.sub}>
              {t("Two-host NotebookLM podcast · Qwen3-TTS voice cloning")}
            </span>
          </div>
        </div>
        <div className={styles.headerActions}>
          {onOpenPodcastStudio ? (
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={() =>
                onOpenPodcastStudio(
                  scriptDraft.trim()
                    ? {
                        title:
                          seedContent?.title || t("Notebook Audio Overview"),
                        script: scriptDraft.trim(),
                      }
                    : undefined,
                )
              }
            >
              {language === "zh" ? "播客工作室" : t("Podcast Studio")}
            </button>
          ) : null}
          {canCloneVoice ? (
            <button
              type="button"
              className={styles.ghostBtn}
              aria-expanded={cloneOpen}
              onClick={() => setCloneOpen((v) => !v)}
            >
              {cloneOpen ? t("Close clone") : t("Clone voice")}
            </button>
          ) : null}
        </div>
      </div>

      {ttsAvailable ? (
        <div className={styles.voiceGrid}>
          <label className={styles.voiceField} htmlFor={hostAId}>
            <span>{t("Host A")}</span>
            <select
              id={hostAId}
              className={styles.select}
              value={hostAVoice}
              onChange={(e) => setHostAVoice(e.target.value)}
            >
              {voiceOptions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {!v.builtin ? "★" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.voiceField} htmlFor={hostBId}>
            <span>{t("Host B")}</span>
            <select
              id={hostBId}
              className={styles.select}
              value={hostBVoice}
              onChange={(e) => setHostBVoice(e.target.value)}
            >
              {voiceOptions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {!v.builtin ? "★" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.voiceField} htmlFor={speechLangId}>
            <span>{language === "zh" ? "语种" : t("Language")}</span>
            <select
              id={speechLangId}
              className={styles.select}
              data-podcast-lang-select="card"
              value={speechLang}
              onChange={(e) => {
                const next = e.target.value as PodcastSpeechLanguage;
                setSpeechLang(next);
                writeStoredPodcastLanguage(next);
              }}
            >
              {PODCAST_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {language === "zh" ? opt.labelZh : opt.labelEn}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {canCloneVoice && cloneOpen ? (
        <div className={styles.cloneDrawer}>
          <div className={styles.cloneFields}>
            <input
              id={cloneNameId}
              type="text"
              className={styles.input}
              placeholder={t("Voice name (e.g. Executive Host)")}
              value={cloneName}
              onChange={(e) => setCloneName(e.target.value)}
            />
            <select
              id={cloneLangId}
              className={styles.select}
              aria-label={t("Voice language")}
              value={cloneLang}
              onChange={(e) =>
                setCloneLang(
                  e.target.value === "English" ? "English" : "Chinese",
                )
              }
            >
              <option value="Chinese">{t("Chinese")}</option>
              <option value="English">{t("English")}</option>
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
              {recordingClone ? t("Stop sample") : t("Record 5–15s")}
            </button>
            <input
              ref={cloneFileRef}
              type="file"
              hidden
              accept=".wav,.mp3,.m4a,.ogg,.webm,.flac,audio/*"
              aria-label={t("Upload voice reference clip")}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) setCloneClip({ blob: f, filename: f.name });
              }}
            />
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={cloneBusy}
              onClick={() => cloneFileRef.current?.click()}
            >
              <UploadIcon size={12} />
              {cloneClip ? cloneClip.filename.slice(0, 18) : t("Upload clip")}
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={cloneBusy || !cloneClip || !cloneName.trim()}
              onClick={() => void submitVoiceClone()}
            >
              {cloneBusy ? t("Cloning…") : t("Register voice")}
            </button>
          </div>
          {customVoices.length > 0 ? (
            <ul className={styles.cloneList}>
              {customVoices.map((v) => (
                <li key={v.id} className={styles.cloneItem}>
                  <span>
                    ★ {v.name} ({v.lang}
                    {v.duration_sec ? ` · ${v.duration_sec}s` : ""})
                  </span>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    aria-label={t("Delete voice {name}", { name: v.name })}
                    onClick={() => void handleDeleteVoice(v.id)}
                  >
                    <TrashIcon size={12} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className={styles.actionRow}>
        {ttsAvailable ? (
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={
              synthesizing ||
              draftingScript ||
              (!scriptDraft.trim() &&
                notebook.selectedSourceIds.length === 0 &&
                notebook.notes.length === 0)
            }
            onClick={() => void synthesizePodcast()}
          >
            {draftingScript
              ? language === "zh"
                ? "AI 起草脚本中…"
                : t("Drafting script…")
              : synthesizing
                ? t("Synthesizing MP3…")
                : t("Generate podcast")}
          </button>
        ) : null}
        {ttsAvailable ? (
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={
              synthesizing ||
              draftingScript ||
              (notebook.selectedSourceIds.length === 0 &&
                notebook.notes.length === 0 &&
                !scriptDraft.trim())
            }
            onClick={() => {
              void (async () => {
                try {
                  if (onOpenPodcastStudio) {
                    await handoffToPodcastStudio("draft");
                    return;
                  }
                  if (scriptDraft.trim()) {
                    await draftScriptWithLlm(
                      seedContent?.title || t("Notebook Audio Overview"),
                      scriptDraft,
                    );
                  } else {
                    const ctx = await collectActiveContext();
                    await draftScriptWithLlm(ctx.title, ctx.content);
                  }
                } catch (err) {
                  setError(
                    err instanceof Error
                      ? err.message
                      : t("Failed to draft script"),
                  );
                }
              })();
            }}
          >
            <SparkIcon size={12} />
            {draftingScript
              ? language === "zh"
                ? "起草中…"
                : t("Drafting…")
              : language === "zh"
                ? "AI 起草脚本"
                : t("AI draft script")}
          </button>
        ) : null}
        {podcastSkillAvailable ? (
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={
              !ttsAvailable ||
              turnRunning ||
              notebook.busy ||
              !notebook.canWrite ||
              notebook.selectedSourceIds.length === 0
            }
            title={t(
              "Ask Octos to write a deep cited dialogue script and generate a full podcast via podcast-voice skill",
            )}
            onClick={onRunAgentPodcast}
          >
            <SparkIcon size={12} />
            {t("AI full episode")}
          </button>
        ) : null}
        {ttsAvailable ? (
          <button
            type="button"
            className={styles.ghostBtn}
            aria-expanded={scriptOpen}
            onClick={() => setScriptOpen((v) => !v)}
          >
            {scriptOpen ? t("Hide script") : t("Script")}
          </button>
        ) : null}
      </div>

      {scriptOpen ? (
        <div className={styles.scriptBox}>
          <label htmlFor={scriptId} className="sr-only">
            {t("Podcast dialogue script")}
          </label>
          <textarea
            id={scriptId}
            className={styles.textarea}
            rows={5}
            placeholder={t(
              "Host A: Opening line...\nHost B: Response grounded in sources...",
            )}
            value={scriptDraft}
            onChange={(e) => setScriptDraft(e.target.value)}
          />
        </div>
      ) : null}

      {error ? (
        <p className={styles.errorText} role="alert">
          {error}
        </p>
      ) : null}

      {episode ? (
        <div className={styles.playerBox}>
          <div className={styles.playerMeta}>
            <strong className={styles.playerTitle}>{episode.title}</strong>
            <span className={styles.durationPill}>
              {formatDuration(episode.durationSec) ||
                `${episode.turnCount} turns`}
            </span>
          </div>
          <audio
            className={styles.audio}
            controls
            preload="metadata"
            src={episode.objectUrl}
          />
          <div className={styles.playerFoot}>
            <span className={styles.voicePair}>
              {episode.hostALabel} · {episode.hostBLabel}
            </span>
            <div className={styles.playerLinks}>
              <button
                type="button"
                className={styles.ghostBtn}
                onClick={() => setShowTranscript((v) => !v)}
              >
                {showTranscript ? t("Hide transcript") : t("Transcript")}
              </button>
              <a
                className={styles.downloadLink}
                href={episode.objectUrl}
                download={episode.filename}
              >
                <DownloadIcon size={12} />
                MP3
              </a>
            </div>
          </div>
          {showTranscript ? (
            <ol className={styles.transcript}>
              {episode.turns.map((turn, i) => (
                <li key={i}>
                  <strong>{turn.speaker ?? "Host"}:</strong> {turn.text}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : !voicesReady ? (
        <p className={styles.mutedNote}>
          {t(
            "Connect OCTOS_TTS_URL to enable instant two-host audio & voice cloning.",
          )}
        </p>
      ) : null}
    </section>
  );
}

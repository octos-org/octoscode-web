import { serverApiUrl, serverFetch } from "./server-url.ts";

export interface MediaCapabilities {
  asr: boolean;
  tts: boolean;
  voice_clone: boolean;
  voice_duplex?: boolean;
  podcast: boolean;
  image: boolean;
  video?: boolean;
  video_models?: string[];
}

export type VideoModel = "minimax-h3" | "magi-2";
export type VideoTier = "realtime_hd" | "hd_1080p" | "cinema_768p" | "uhd_2k";
export type VideoSrMode = "ane" | "metal" | "none";
export type MagiResolution = "480p" | "540p" | "720p" | "1080p";

export interface VideoGenerateInput {
  model?: VideoModel;
  prompt: string;
  title?: string;
  tier?: VideoTier;
  seconds?: number;
  steps?: number;
  seed?: number;
  sr_mode?: VideoSrMode;
  decoder?: "dwd" | "tiny";
  resolution?: MagiResolution;
  upscale_ane?: boolean;
  interp_fps?: number;
  signal?: AbortSignal;
}

export type VideoJobStatus =
  "queued" | "running" | "downloading" | "completed" | "failed" | "cancelled";

export interface VideoJobRecord {
  id: string;
  owner_user_id: string;
  model: string;
  title: string;
  prompt: string;
  tier: string;
  seconds: number;
  status: VideoJobStatus;
  oasp_task_id?: string | null;
  progress?: number | null;
  stage?: string | null;
  video?: VideoRecord | null;
  error?: string | null;
  created_at: number;
  updated_at: number;
}

export interface VideoRecord {
  id: string;
  title: string;
  prompt: string;
  handle: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  model: string;
  tier: string;
  out_res: string;
  work_res: string;
  frames: number;
  clip_s: number;
  total_s: number;
  seed: number;
  steps: number;
  sr_mode: string;
  sr_backend?: string | null;
  te_s?: number | null;
  dit_s?: number | null;
  vdec_s?: number | null;
  avae_s?: number | null;
  mux_s?: number | null;
  created_at: number;
}

export interface VoiceRecord {
  id: string;
  name: string;
  lang: string;
  builtin: boolean;
  duration_sec?: number | null;
  created_at?: number | null;
}

export interface AsrSegment {
  start: number;
  end: number;
  text: string;
}

export interface AsrResult {
  ok: boolean;
  text: string;
  segments: AsrSegment[];
  duration_sec: number;
  wall_ms?: number | null;
}

export interface PodcastTurnInput {
  speaker?: string;
  voice?: string;
  lang?: string;
  text: string;
}

export interface PodcastRecord {
  id: string;
  title: string;
  handle: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  duration_sec: number;
  turn_count: number;
  host_a_label?: string | null;
  host_b_label?: string | null;
  turns: PodcastTurnInput[];
  created_at: number;
}

export interface PodcastResult {
  ok: boolean;
  id?: string;
  handle: string;
  filename: string;
  mime_type: string;
  size_bytes?: number;
  duration_sec?: number | null;
  turn_count: number;
  podcast?: PodcastRecord;
}

export interface MediaDraftInput {
  kind: "podcast" | "video";
  title?: string;
  content?: string;
  current_script?: string;
  instruction?: string;
  language?: string;
  host_a?: string;
  host_b?: string;
  turns?: number;
  signal?: AbortSignal;
}

export interface MediaDraftResult {
  ok: boolean;
  kind: "podcast" | "video";
  language: string;
  model: string;
  text: string;
}

export interface PodcastStreamTurnEvent {
  index: number;
  total_turns: number;
  speaker: string;
  voice: string;
  text: string;
  duration_sec: number;
  mime_type: string;
  blob: Blob;
}

export interface PodcastStreamOptions {
  turns: PodcastTurnInput[];
  pause_ms?: number;
  response_format?: "mp3" | "wav";
  title?: string;
  host_a_label?: string;
  host_b_label?: string;
  signal?: AbortSignal;
  onStarted?: (info: {
    total_turns: number;
    title: string;
    pause_ms: number;
  }) => void;
  onTurn?: (turn: PodcastStreamTurnEvent) => void;
}

export interface VideoJobsSubscription {
  cancelJob: (id: string) => void;
  close: () => void;
}

export interface VoiceAudioChunkEvent {
  turn_id: string;
  seq: number;
  text: string;
  duration_sec: number;
  sample_rate: number;
  wavBytes: ArrayBuffer;
}

export interface VoiceDuplexHandlers {
  onReady?: (info: {
    session_id: string;
    workspace_root?: string;
    voice: string;
    language: string;
    sample_rate: number;
    web_search?: boolean;
  }) => void;
  onState?: (
    state: string,
    meta?: { session_id?: string; turn_id?: string },
  ) => void;
  onTranscript?: (info: {
    text: string;
    asr_ms: number;
    duration_sec?: number;
  }) => void;
  onAssistantDelta?: (info: { turn_id: string; delta: string }) => void;
  onTool?: (info: { turn_id: string; name: string; status: string }) => void;
  onAudio?: (chunk: VoiceAudioChunkEvent) => void;
  onTurnDone?: (info: {
    turn_id: string;
    session_id: string;
    text: string;
  }) => void;
  onDraftReset?: (text: string) => void;
  onArchived?: (messages: number) => void;
  onArchiveError?: (message: string) => void;
  onInterrupted?: () => void;
  onError?: (message: string, fatal: boolean) => void;
  onClose?: () => void;
}

export interface VoiceDuplexSession {
  sendConfig: (cfg: {
    session_id?: string;
    workspace_root?: string;
    voice?: string;
    language?: string;
    sample_rate?: number;
    web_search?: boolean;
    permission_profile?: string;
  }) => void;
  sendAudioPcm16: (pcm16: Int16Array) => void;
  resetAudio: () => void;
  bargeIn: (playedChunks?: number) => void;
  commit: (text?: string) => void;
  close: () => void;
}

export interface MediaProxyCommands {
  capabilities: (signal?: AbortSignal) => Promise<MediaCapabilities>;
  draftMedia: (input: MediaDraftInput) => Promise<MediaDraftResult>;
  transcribeAudio: (
    audio: Blob,
    filename: string,
    language?: string,
    signal?: AbortSignal,
  ) => Promise<AsrResult>;
  listVoices: (signal?: AbortSignal) => Promise<VoiceRecord[]>;
  registerVoice: (input: {
    audio: Blob;
    filename: string;
    name: string;
    lang?: string;
    signal?: AbortSignal;
  }) => Promise<VoiceRecord>;
  deleteVoice: (id: string, signal?: AbortSignal) => Promise<void>;
  generatePodcast: (input: {
    turns: PodcastTurnInput[];
    pause_ms?: number;
    response_format?: "mp3" | "wav";
    title?: string;
    host_a_label?: string;
    host_b_label?: string;
    signal?: AbortSignal;
  }) => Promise<PodcastResult>;
  streamPodcast: (input: PodcastStreamOptions) => Promise<PodcastResult>;
  listPodcasts: (signal?: AbortSignal) => Promise<PodcastRecord[]>;
  renamePodcast: (
    id: string,
    title: string,
    signal?: AbortSignal,
  ) => Promise<PodcastRecord>;
  deletePodcast: (id: string, signal?: AbortSignal) => Promise<void>;
  listVideos: (signal?: AbortSignal) => Promise<VideoRecord[]>;
  generateVideo: (input: VideoGenerateInput) => Promise<VideoRecord>;
  startVideoJob: (input: VideoGenerateInput) => Promise<VideoJobRecord>;
  listVideoJobs: (signal?: AbortSignal) => Promise<VideoJobRecord[]>;
  getVideoJob: (id: string, signal?: AbortSignal) => Promise<VideoJobRecord>;
  cancelVideoJob: (id: string, signal?: AbortSignal) => Promise<VideoJobRecord>;
  subscribeVideoJobs: (handlers: {
    onSnapshot?: (jobs: VideoJobRecord[]) => void;
    onUpdate?: (job: VideoJobRecord) => void;
    onStateChange?: (connected: boolean) => void;
  }) => VideoJobsSubscription;
  openVoiceSession: (
    handlers: VoiceDuplexHandlers,
    signal?: AbortSignal,
  ) => Promise<VoiceDuplexSession>;
  deleteVideo: (id: string, signal?: AbortSignal) => Promise<void>;
  fetchMediaBlob: (handle: string, signal?: AbortSignal) => Promise<Blob>;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data.error === "string" && data.error.trim()) {
      return data.error;
    }
  } catch {
    // ignore JSON parse failure
  }
  return `Media request failed with HTTP ${response.status}`;
}

function decodeBase64Bytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64Blob(base64: string, mimeType: string): Blob {
  return new Blob([decodeBase64Bytes(base64)], { type: mimeType });
}

export function createMediaProxyCommands(options: {
  endpoint: string;
  token?: string;
  fetch?: typeof fetch;
}): MediaProxyCommands {
  const api = (route: string) => serverApiUrl(options.endpoint, route);
  const wsApi = (route: string): string => {
    const url = api(route);
    url.protocol = url.protocol.replace(/^http(s?):$/, "ws$1:");
    return url.toString();
  };
  const wsProtocols = (): string[] | undefined => {
    const token = options.token?.trim();
    return token ? ["octos.bearer", token] : undefined;
  };

  async function requestJson<T>(route: string, init: RequestInit): Promise<T> {
    const response = await serverFetch(options, api(route), init);
    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }
    return (await response.json()) as T;
  }

  return {
    async capabilities(signal) {
      return requestJson<MediaCapabilities>("media/capabilities", {
        method: "GET",
        ...(signal ? { signal } : {}),
      });
    },

    async draftMedia({ signal, ...body }) {
      return requestJson<MediaDraftResult>("media/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        ...(signal ? { signal } : {}),
      });
    },

    async transcribeAudio(audio, filename, language, signal) {
      const form = new FormData();
      form.append("file", audio, filename || "recording.webm");
      if (language) form.append("language", language);
      return requestJson<AsrResult>("audio/transcriptions", {
        method: "POST",
        body: form,
        ...(signal ? { signal } : {}),
      });
    },

    async listVoices(signal) {
      const data = await requestJson<{ voices?: VoiceRecord[] }>(
        "audio/voices",
        {
          method: "GET",
          ...(signal ? { signal } : {}),
        },
      );
      return Array.isArray(data.voices) ? data.voices : [];
    },

    async registerVoice({ audio, filename, name, lang, signal }) {
      const form = new FormData();
      form.append("file", audio, filename || "voice.webm");
      form.append("name", name.trim() || "Custom Voice");
      if (lang) form.append("lang", lang);
      const data = await requestJson<{ voice?: VoiceRecord }>(
        "audio/voices/register",
        {
          method: "POST",
          body: form,
          ...(signal ? { signal } : {}),
        },
      );
      if (!data.voice)
        throw new Error("Server did not return registered voice");
      return data.voice;
    },

    async deleteVoice(id, signal) {
      await requestJson<{ ok?: boolean }>(
        `audio/voices/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          ...(signal ? { signal } : {}),
        },
      );
    },

    async generatePodcast({
      turns,
      pause_ms,
      response_format,
      title,
      host_a_label,
      host_b_label,
      signal,
    }) {
      return requestJson<PodcastResult>("audio/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turns,
          pause_ms: pause_ms ?? 320,
          response_format: response_format ?? "mp3",
          title,
          ...(host_a_label ? { host_a_label } : {}),
          ...(host_b_label ? { host_b_label } : {}),
          save: true,
        }),
        ...(signal ? { signal } : {}),
      });
    },

    streamPodcast({
      turns,
      pause_ms,
      response_format,
      title,
      host_a_label,
      host_b_label,
      signal,
      onStarted,
      onTurn,
    }) {
      return new Promise<PodcastResult>((resolve, reject) => {
        if (signal?.aborted) {
          reject(new DOMException("Aborted", "AbortError"));
          return;
        }
        const protos = wsProtocols();
        const ws = protos
          ? new WebSocket(wsApi("audio/podcast/ws"), protos)
          : new WebSocket(wsApi("audio/podcast/ws"));
        let settled = false;

        const cleanup = () => {
          signal?.removeEventListener("abort", onAbort);
        };
        const finishOk = (res: PodcastResult) => {
          if (settled) return;
          settled = true;
          cleanup();
          try {
            ws.close();
          } catch {
            // ignore close failure
          }
          resolve(res);
        };
        const finishErr = (err: Error) => {
          if (settled) return;
          settled = true;
          cleanup();
          try {
            ws.close();
          } catch {
            // ignore close failure
          }
          reject(err);
        };
        const onAbort = () => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: "podcast.cancel" }));
            } catch {
              // ignore send failure
            }
          }
          finishErr(new DOMException("Aborted", "AbortError"));
        };
        signal?.addEventListener("abort", onAbort, { once: true });

        ws.addEventListener("open", () => {
          if (settled) return;
          ws.send(
            JSON.stringify({
              type: "podcast.start",
              turns,
              pause_ms: pause_ms ?? 320,
              response_format: response_format ?? "mp3",
              title,
              ...(host_a_label ? { host_a_label } : {}),
              ...(host_b_label ? { host_b_label } : {}),
              save: true,
            }),
          );
        });

        ws.addEventListener("message", (event) => {
          if (settled || typeof event.data !== "string") return;
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(event.data) as Record<string, unknown>;
          } catch {
            return;
          }
          const kind = typeof msg.type === "string" ? msg.type : "";
          if (kind === "podcast.started") {
            onStarted?.({
              total_turns:
                typeof msg.total_turns === "number"
                  ? msg.total_turns
                  : turns.length,
              title: typeof msg.title === "string" ? msg.title : (title ?? ""),
              pause_ms:
                typeof msg.pause_ms === "number"
                  ? msg.pause_ms
                  : (pause_ms ?? 320),
            });
          } else if (kind === "podcast.turn") {
            const b64 =
              typeof msg.audio_base64 === "string" ? msg.audio_base64 : "";
            if (!b64) return;
            const mimeType =
              typeof msg.mime_type === "string" && msg.mime_type
                ? msg.mime_type
                : "audio/wav";
            onTurn?.({
              index: typeof msg.index === "number" ? msg.index : 0,
              total_turns:
                typeof msg.total_turns === "number"
                  ? msg.total_turns
                  : turns.length,
              speaker: typeof msg.speaker === "string" ? msg.speaker : "Host A",
              voice: typeof msg.voice === "string" ? msg.voice : "",
              text: typeof msg.text === "string" ? msg.text : "",
              duration_sec:
                typeof msg.duration_sec === "number" ? msg.duration_sec : 0,
              mime_type: mimeType,
              blob: decodeBase64Blob(b64, mimeType),
            });
          } else if (kind === "podcast.completed") {
            const record = msg.podcast as PodcastRecord | undefined;
            const resolvedId = typeof msg.id === "string" ? msg.id : record?.id;
            const resolvedSize =
              typeof msg.size_bytes === "number"
                ? msg.size_bytes
                : record?.size_bytes;
            const resolvedDuration =
              typeof msg.duration_sec === "number"
                ? msg.duration_sec
                : record?.duration_sec;
            finishOk({
              ok: true,
              ...(resolvedId !== undefined ? { id: resolvedId } : {}),
              handle:
                typeof msg.handle === "string"
                  ? msg.handle
                  : (record?.handle ?? ""),
              filename:
                typeof msg.filename === "string"
                  ? msg.filename
                  : (record?.filename ?? ""),
              mime_type:
                typeof msg.mime_type === "string"
                  ? msg.mime_type
                  : (record?.mime_type ?? "audio/mpeg"),
              ...(resolvedSize !== undefined
                ? { size_bytes: resolvedSize }
                : {}),
              ...(resolvedDuration !== undefined
                ? { duration_sec: resolvedDuration }
                : {}),
              turn_count:
                typeof msg.turn_count === "number"
                  ? msg.turn_count
                  : (record?.turn_count ?? turns.length),
              ...(record ? { podcast: record } : {}),
            });
          } else if (kind === "podcast.cancelled") {
            finishErr(new DOMException("Aborted", "AbortError"));
          } else if (kind === "podcast.error") {
            const detail =
              typeof msg.error === "string" && msg.error
                ? msg.error
                : "Podcast streaming synthesis failed";
            finishErr(new Error(detail));
          }
        });

        ws.addEventListener("error", () => {
          finishErr(new Error("Podcast WebSocket connection failed"));
        });

        ws.addEventListener("close", () => {
          if (!settled) {
            finishErr(new Error("Podcast WebSocket closed before completion"));
          }
        });
      });
    },

    async listPodcasts(signal) {
      const data = await requestJson<{ podcasts?: PodcastRecord[] }>(
        "audio/podcasts",
        {
          method: "GET",
          ...(signal ? { signal } : {}),
        },
      );
      return Array.isArray(data.podcasts) ? data.podcasts : [];
    },

    async renamePodcast(id, title, signal) {
      const data = await requestJson<{ podcast?: PodcastRecord }>(
        `audio/podcasts/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title }),
          ...(signal ? { signal } : {}),
        },
      );
      if (!data.podcast) {
        throw new Error("Server did not return updated podcast");
      }
      return data.podcast;
    },

    async deletePodcast(id, signal) {
      await requestJson<{ ok?: boolean }>(
        `audio/podcasts/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          ...(signal ? { signal } : {}),
        },
      );
    },

    async listVideos(signal) {
      const data = await requestJson<{ videos?: VideoRecord[] }>("videos", {
        method: "GET",
        ...(signal ? { signal } : {}),
      });
      return Array.isArray(data.videos) ? data.videos : [];
    },

    async generateVideo({ signal, ...body }) {
      const data = await requestJson<{ video?: VideoRecord }>(
        "videos/generations",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          ...(signal ? { signal } : {}),
        },
      );
      if (!data.video) throw new Error("Server did not return generated video");
      return data.video;
    },

    async startVideoJob({ signal, ...body }) {
      const data = await requestJson<{ job?: VideoJobRecord }>("videos/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        ...(signal ? { signal } : {}),
      });
      if (!data.job) throw new Error("Server did not return video job");
      return data.job;
    },

    async listVideoJobs(signal) {
      const data = await requestJson<{ jobs?: VideoJobRecord[] }>(
        "videos/jobs",
        {
          method: "GET",
          ...(signal ? { signal } : {}),
        },
      );
      return Array.isArray(data.jobs) ? data.jobs : [];
    },

    async getVideoJob(id, signal) {
      const data = await requestJson<{ job?: VideoJobRecord }>(
        `videos/jobs/${encodeURIComponent(id)}`,
        {
          method: "GET",
          ...(signal ? { signal } : {}),
        },
      );
      if (!data.job) throw new Error("Server did not return video job");
      return data.job;
    },

    async cancelVideoJob(id, signal) {
      const data = await requestJson<{ job?: VideoJobRecord }>(
        `videos/jobs/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          ...(signal ? { signal } : {}),
        },
      );
      if (!data.job) throw new Error("Server did not return cancelled job");
      return data.job;
    },

    subscribeVideoJobs({ onSnapshot, onUpdate, onStateChange }) {
      let closed = false;
      let socket: WebSocket | null = null;
      let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
      let retryMs = 1000;

      const connect = () => {
        if (closed) return;
        const protos = wsProtocols();
        const ws = protos
          ? new WebSocket(wsApi("videos/jobs/ws"), protos)
          : new WebSocket(wsApi("videos/jobs/ws"));
        socket = ws;

        ws.addEventListener("open", () => {
          if (closed) {
            ws.close();
            return;
          }
          retryMs = 1000;
          onStateChange?.(true);
        });

        ws.addEventListener("message", (event) => {
          if (closed || typeof event.data !== "string") return;
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(event.data) as Record<string, unknown>;
          } catch {
            return;
          }
          if (msg.type === "jobs.snapshot" && Array.isArray(msg.jobs)) {
            onSnapshot?.(msg.jobs as VideoJobRecord[]);
          } else if (msg.type === "job.update" && msg.job) {
            onUpdate?.(msg.job as VideoJobRecord);
          }
        });

        ws.addEventListener("close", () => {
          if (socket === ws) socket = null;
          onStateChange?.(false);
          if (closed) return;
          const wait = retryMs;
          retryMs = Math.min(retryMs * 2, 5000);
          reconnectTimer = setTimeout(connect, wait);
        });

        ws.addEventListener("error", () => {
          // Close event handles reconnect scheduling.
        });
      };

      connect();

      return {
        cancelJob(id: string) {
          if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "job.cancel", id }));
          }
        },
        close() {
          closed = true;
          if (reconnectTimer !== null) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
          }
          if (socket) {
            try {
              socket.close();
            } catch {
              // ignore close failure
            }
            socket = null;
          }
        },
      };
    },

    openVoiceSession(handlers, signal) {
      return new Promise<VoiceDuplexSession>((resolve, reject) => {
        signal?.throwIfAborted();
        const protos = wsProtocols();
        const ws = protos
          ? new WebSocket(wsApi("audio/voice/ws"), protos)
          : new WebSocket(wsApi("audio/voice/ws"));
        ws.binaryType = "arraybuffer";
        let opened = false;
        let nextId = 0;
        let currentId: number | undefined;
        const abort = () => {
          if (!opened) reject(signal?.reason);
          ws.close();
        };
        signal?.addEventListener("abort", abort, { once: true });

        const sendJson = (payload: Record<string, unknown>) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(payload));
          }
        };

        const session: VoiceDuplexSession = {
          sendConfig(cfg) {
            sendJson({ type: "voice.config", ...cfg });
          },
          sendAudioPcm16(pcm16) {
            if (ws.readyState === WebSocket.OPEN && pcm16.byteLength > 0) {
              ws.send(pcm16.slice());
            }
          },
          resetAudio() {
            sendJson({ type: "voice.reset_audio" });
          },
          bargeIn(playedChunks = 0) {
            if (currentId === undefined) return;
            sendJson({
              type: "voice.barge_in",
              request_id: currentId,
              played_chunks: playedChunks,
            });
            currentId = undefined;
          },
          commit(text) {
            currentId = ++nextId;
            sendJson({
              type: "voice.commit",
              request_id: currentId,
              ...(text ? { text } : {}),
            });
          },
          close: () => ws.close(),
        };

        ws.addEventListener("open", () => {
          opened = true;
          resolve(session);
        });

        ws.addEventListener("message", (event) => {
          if (typeof event.data !== "string") return;
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(event.data) as Record<string, unknown>;
          } catch {
            return;
          }
          if (signal?.aborted) return;
          const { type: kind } = msg;
          const turnId = typeof msg.turn_id === "string" ? msg.turn_id : "";
          const sessionId =
            typeof msg.session_id === "string" ? msg.session_id : "";
          const text = typeof msg.text === "string" ? msg.text : "";
          if (kind === "voice.ready") {
            handlers.onReady?.({
              session_id: sessionId,
              ...(typeof msg.workspace_root === "string" && msg.workspace_root
                ? { workspace_root: msg.workspace_root }
                : {}),
              voice: typeof msg.voice === "string" ? msg.voice : "vivian",
              language: typeof msg.language === "string" ? msg.language : "zh",
              sample_rate:
                typeof msg.sample_rate === "number" ? msg.sample_rate : 16000,
              ...(typeof msg.web_search === "boolean"
                ? { web_search: msg.web_search }
                : {}),
            });
          } else if (kind === "voice.archived") {
            // Saving an interrupted turn may finish after the next commit.
            if (typeof msg.messages === "number")
              handlers.onArchived?.(msg.messages);
          } else if (kind === "voice.archive_error") {
            handlers.onArchiveError?.(
              typeof msg.error === "string"
                ? msg.error
                : "Voice archive failed",
            );
          } else if (kind === "voice.error" && msg.fatal === true) {
            handlers.onError?.(
              typeof msg.error === "string"
                ? msg.error
                : "Voice configuration failed",
              true,
            );
          } else if (kind === "voice.interrupted") {
            if (msg.request_id === nextId) {
              currentId = undefined;
              handlers.onInterrupted?.();
            }
          } else if (currentId === undefined || msg.request_id !== currentId) {
            return;
          } else if (kind === "voice.draft_reset") {
            handlers.onDraftReset?.(text);
          } else if (kind === "voice.state" && typeof msg.state === "string") {
            handlers.onState?.(msg.state, {
              ...(sessionId ? { session_id: sessionId } : {}),
              ...(turnId ? { turn_id: turnId } : {}),
            });
          } else if (kind === "voice.transcript") {
            handlers.onTranscript?.({
              text,
              asr_ms: typeof msg.asr_ms === "number" ? msg.asr_ms : 0,
              ...(typeof msg.duration_sec === "number"
                ? { duration_sec: msg.duration_sec }
                : {}),
            });
          } else if (kind === "voice.assistant_delta") {
            handlers.onAssistantDelta?.({
              turn_id: turnId,
              delta: typeof msg.delta === "string" ? msg.delta : "",
            });
          } else if (kind === "voice.tool") {
            handlers.onTool?.({
              turn_id: turnId,
              name: typeof msg.name === "string" ? msg.name : "",
              status: typeof msg.status === "string" ? msg.status : "running",
            });
          } else if (kind === "voice.audio") {
            const b64 =
              typeof msg.audio_base64 === "string" ? msg.audio_base64 : "";
            if (!b64) return;
            const bytes = decodeBase64Bytes(b64);
            handlers.onAudio?.({
              turn_id: turnId,
              seq: typeof msg.seq === "number" ? msg.seq : 0,
              text,
              duration_sec:
                typeof msg.duration_sec === "number" ? msg.duration_sec : 0,
              sample_rate:
                typeof msg.sample_rate === "number" ? msg.sample_rate : 24000,
              wavBytes: bytes.buffer,
            });
          } else if (kind === "voice.turn_done") {
            handlers.onTurnDone?.({
              turn_id: turnId,
              session_id: sessionId,
              text,
            });
          } else if (kind === "voice.error") {
            currentId = undefined;
            handlers.onError?.(
              typeof msg.error === "string" ? msg.error : "Voice stream error",
              false,
            );
          }
        });

        ws.addEventListener("error", () => {
          if (!opened) {
            reject(new Error("Voice WebSocket connection failed"));
          } else {
            handlers.onError?.("Voice WebSocket connection error", true);
          }
        });

        ws.addEventListener("close", () => {
          signal?.removeEventListener("abort", abort);
          if (!opened) {
            reject(new Error("Voice WebSocket closed before opening"));
          } else {
            handlers.onClose?.();
          }
        });
      });
    },

    async deleteVideo(id, signal) {
      await requestJson<{ ok?: boolean }>(`videos/${encodeURIComponent(id)}`, {
        method: "DELETE",
        ...(signal ? { signal } : {}),
      });
    },

    async fetchMediaBlob(handle, signal) {
      const url = api("files");
      url.searchParams.set("handle", handle);
      const response = await serverFetch(options, url, {
        method: "GET",
        ...(signal ? { signal } : {}),
      });
      if (!response.ok) {
        throw new Error(`Media download failed with HTTP ${response.status}`);
      }
      return response.blob();
    },
  };
}

import { serverApiUrl, serverFetch } from "./server-url.ts";

export interface MediaCapabilities {
  asr: boolean;
  tts: boolean;
  voice_clone: boolean;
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

export function createMediaProxyCommands(options: {
  endpoint: string;
  token?: string;
  fetch?: typeof fetch;
}): MediaProxyCommands {
  const api = (route: string) => serverApiUrl(options.endpoint, route);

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

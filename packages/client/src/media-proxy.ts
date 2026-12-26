import { serverApiUrl, serverFetch } from "./server-url.ts";

export interface MediaCapabilities {
  asr: boolean;
  tts: boolean;
  voice_clone: boolean;
  podcast: boolean;
  image: boolean;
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

export interface PodcastResult {
  ok: boolean;
  handle: string;
  filename: string;
  mime_type: string;
  size_bytes?: number;
  duration_sec?: number | null;
  turn_count: number;
}

export interface MediaProxyCommands {
  capabilities: (signal?: AbortSignal) => Promise<MediaCapabilities>;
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
    signal?: AbortSignal;
  }) => Promise<PodcastResult>;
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

    async generatePodcast({ turns, pause_ms, response_format, title, signal }) {
      return requestJson<PodcastResult>("audio/podcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turns,
          pause_ms: pause_ms ?? 320,
          response_format: response_format ?? "mp3",
          title,
          save: true,
        }),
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
        throw new Error(`Audio download failed with HTTP ${response.status}`);
      }
      return response.blob();
    },
  };
}

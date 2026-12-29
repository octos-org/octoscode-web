import { serverApiUrl, serverFetch } from "./server-url.ts";

export interface OaspAnchorItem {
  boundary_id: string;
  ctx_id?: string;
  token_pos: number;
  aligned_tokens?: number;
  kind?: string;
  tier?: string;
  has_state?: boolean;
  auto_detected?: boolean;
}

export interface OaspCheckpointSummary {
  restored_boundary_id?: string;
  restored_prefix_tokens?: number;
  re_prefill_tokens?: number;
  anchor_count?: number;
  tok_per_s?: number;
  cache_read_tokens: number;
  input_tokens: number;
}

export interface OaspSessionAnchorsResult {
  available: boolean;
  semantic_v1: boolean;
  model?: string;
  context_window?: number;
  last_max_output_tokens?: number;
  route_label?: string;
  anchor_scope?: "session" | "server";
  engine_epoch_id?: string;
  server_ctx_id?: string;
  latest_checkpoint?: OaspCheckpointSummary;
  anchors: OaspAnchorItem[];
}

export interface OaspAnchorPrefetchResult {
  ok?: boolean;
  boundary_id?: string;
  ctx_id?: string;
  tier?: string;
  target_tier?: string;
  hydrated_tokens?: number;
  hydrated_chunks?: number;
  elapsed_ms?: number;
  promoted_blocks?: number;
  already_resident?: boolean;
}

export interface OaspAnchorDropResult {
  ok?: boolean;
  boundary_id?: string;
  dropped?: boolean;
}

export interface OaspAnchorForkSession {
  session_id: string;
  profile_id: string;
  workspace_root: string;
  title: string;
}

export interface OaspAnchorForkResult {
  ok: boolean;
  boundary_id: string;
  engine_ctx_id: string;
  session: OaspAnchorForkSession;
}

export interface OaspAnchorCommands {
  list: (
    sessionId: string,
    signal?: AbortSignal,
  ) => Promise<OaspSessionAnchorsResult>;
  prefetch: (
    sessionId: string,
    input: { boundary_id?: string; ctx_id?: string; pin_ttl_ms?: number },
    signal?: AbortSignal,
  ) => Promise<OaspAnchorPrefetchResult>;
  drop: (
    sessionId: string,
    boundaryId: string,
    unpin?: boolean,
    signal?: AbortSignal,
  ) => Promise<OaspAnchorDropResult>;
  fork: (
    sessionId: string,
    input: { boundary_id: string; title?: string },
    signal?: AbortSignal,
  ) => Promise<OaspAnchorForkResult>;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data.error === "string" && data.error.trim()) {
      return data.error;
    }
  } catch {
    // ignore non-JSON body
  }
  return `OASP anchor request failed with HTTP ${response.status}`;
}

export function createOaspAnchorCommands(options: {
  endpoint: string;
  token?: string;
  fetch?: typeof fetch;
}): OaspAnchorCommands {
  const api = (route: string) => serverApiUrl(options.endpoint, route);

  async function requestJson<T>(route: string, init: RequestInit): Promise<T> {
    const response = await serverFetch(options, api(route), init);
    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }
    return (await response.json()) as T;
  }

  return {
    async list(sessionId, signal) {
      const response = await serverFetch(
        options,
        api(`sessions/${encodeURIComponent(sessionId)}/oasp/anchors`),
        {
          method: "GET",
          ...(signal ? { signal } : {}),
        },
      );
      if (response.status === 404) {
        return { available: false, semantic_v1: false, anchors: [] };
      }
      if (!response.ok) {
        throw new Error(await readErrorMessage(response));
      }
      return (await response.json()) as OaspSessionAnchorsResult;
    },

    async prefetch(sessionId, input, signal) {
      return requestJson<OaspAnchorPrefetchResult>(
        `sessions/${encodeURIComponent(sessionId)}/oasp/anchors/prefetch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          ...(signal ? { signal } : {}),
        },
      );
    },

    async drop(sessionId, boundaryId, unpin = false, signal) {
      return requestJson<OaspAnchorDropResult>(
        `sessions/${encodeURIComponent(sessionId)}/oasp/anchors/drop`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ boundary_id: boundaryId, unpin }),
          ...(signal ? { signal } : {}),
        },
      );
    },

    async fork(sessionId, input, signal) {
      return requestJson<OaspAnchorForkResult>(
        `sessions/${encodeURIComponent(sessionId)}/oasp/anchors/fork`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          ...(signal ? { signal } : {}),
        },
      );
    },
  };
}

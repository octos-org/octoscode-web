import { supportsFeature, supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import {
  parseSessionBrowserAgentAction,
  type SessionBrowserAgentActionState,
} from "./session-browser-agent-input.ts";
import {
  parseSessionBrowserControl,
  parseSessionBrowserEffect,
  type SessionBrowserControlState,
  type SessionBrowserEffectState,
} from "./session-browser-handoff.ts";
import type { UiProtocolCapabilities } from "./types.ts";

/**
 * Phase-1 (watch-only) session browser contract per UPCR-2026-R7BCE8E32
 * (octos#3473) and ADR 0023 §1. Strictly read-only: read, watch, unwatch and
 * ephemeral JPEG frames/state notifications. Never exposes input, navigation,
 * launch, login, submission or download methods.
 */
export const SESSION_BROWSER_VIEW_FEATURE = "session.browser_view.v1";
export const SESSION_BROWSER_READ = "session/browser/read";
export const SESSION_BROWSER_WATCH = "session/browser/watch";
export const SESSION_BROWSER_UNWATCH = "session/browser/unwatch";
export const SESSION_BROWSER_FRAME_NOTIFICATION = "session/browser/frame";
export const SESSION_BROWSER_UPDATED_NOTIFICATION = "session/browser/updated";
export const SESSION_BROWSER_WATCH_ENDED_NOTIFICATION =
  "session/browser/watch_ended";

/** UPCR-2026-R7BCE8E32 default JPEG frame payload cap (192 KiB) & client ceiling. */
export const DEFAULT_MAX_BROWSER_FRAME_BYTES = 192 * 1024;
const HARD_MAX_BROWSER_FRAME_BYTES = 512 * 1024;
const MAX_VIEWPORT_DIMENSION = 8192;

export type SessionBrowserStateKind = "idle" | "running" | "unavailable";

export type SessionBrowserUnavailableReason =
  | "disabled"
  | "executable_missing"
  | "not_permitted"
  | "at_capacity"
  | "crashed"
  | "memory_limit"
  | "storage_limit";

export type SessionBrowserWatchEndReason =
  | "replaced"
  | "access_revoked"
  | "session_deleted"
  | "disabled"
  | "server_stopping"
  | "forgotten";

export type SessionBrowserMimeType = "image/jpeg";

export interface SessionBrowserViewport {
  width: number;
  height: number;
}

export interface SessionBrowserLimits {
  maxLiveBrowsers: number | null;
  maxViewersPerSession: number | null;
  maxFrameWidth: number | null;
  maxFrameHeight: number | null;
  maxFramesPerSecond: number | null;
  maxFrameBytes: number | null;
  idleStopSeconds: number | null;
  maxMemoryBytes: number | null;
  maxProfileBytes: number | null;
}

export interface SessionBrowserState {
  sessionRef: string;
  state: SessionBrowserStateKind;
  reason: SessionBrowserUnavailableReason | null;
  browserGeneration: number | null;
  pageGeneration: number | null;
  origin: string | null;
  viewport: SessionBrowserViewport | null;
  updatedAt: string | null;
  limits: SessionBrowserLimits | null;
  control?: SessionBrowserControlState | null;
  effect?: SessionBrowserEffectState | null;
  agentAction?: SessionBrowserAgentActionState | null;
}

export interface SessionBrowserFrame {
  watchId: string;
  sessionRef: string;
  browserGeneration: number;
  pageGeneration: number;
  sequence: number;
  capturedAt: string;
  viewport: SessionBrowserViewport;
  origin: string | null;
  mime: SessionBrowserMimeType;
  dataBase64: string;
}

export interface SessionBrowserWatchResult {
  watchId: string;
  state: SessionBrowserState;
}

export interface SessionBrowserUnwatchResult {
  watchId: string;
  ended: boolean;
}

export interface SessionBrowserUpdatedEvent {
  watchId: string;
  state: SessionBrowserState;
}

export interface SessionBrowserWatchEndedEvent {
  watchId: string;
  sessionRef: string;
  reason: SessionBrowserWatchEndReason;
}

export type SessionBrowserRpcErrorKind =
  "denied" | "unknown_session" | "unavailable" | "viewer_limit" | "other";

const VALID_STATES = new Set<string>(["idle", "running", "unavailable"]);

const VALID_UNAVAILABLE_REASONS = new Set<string>([
  "disabled",
  "executable_missing",
  "not_permitted",
  "at_capacity",
  "crashed",
  "memory_limit",
  "storage_limit",
]);

const VALID_WATCH_END_REASONS = new Set<string>([
  "replaced",
  "access_revoked",
  "session_deleted",
  "disabled",
  "server_stopping",
  "forgotten",
]);

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

function nonEmptyId(value: unknown): value is string {
  return (
    typeof value === "string" && value.trim().length > 0 && value.length <= 512
  );
}

function nonNegInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function posInt(value: unknown, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= max
  );
}

function validTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 10 &&
    value.length <= 64 &&
    /^\d{4}-\d{2}-\d{2}/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

/**
 * Strip paths, queries, fragments and titles; reject embedded credentials or
 * non-HTTP(S) schemes so status surfaces never leak sensitive URL parts.
 */
export function sanitizeBrowserOrigin(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return null;
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.username || parsed.password) return null;
    if (!parsed.host || parsed.origin === "null") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function parseViewport(value: unknown): SessionBrowserViewport | null {
  if (!isRecord(value)) return null;
  if (
    !posInt(value.width, MAX_VIEWPORT_DIMENSION) ||
    !posInt(value.height, MAX_VIEWPORT_DIMENSION)
  ) {
    return null;
  }
  return { width: value.width, height: value.height };
}

function positiveOrNull(
  value: unknown,
  max: number,
): number | null | undefined {
  if (value === undefined || value === null) return null;
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= max
  ) {
    return value;
  }
  return undefined;
}

function parseLimits(value: unknown): SessionBrowserLimits | null {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) return null;
  const maxLiveBrowsers = positiveOrNull(value.max_live_browsers, 256);
  const maxViewersPerSession = positiveOrNull(
    value.max_viewers_per_session,
    64,
  );
  const maxFrameWidth = positiveOrNull(
    value.max_frame_width,
    MAX_VIEWPORT_DIMENSION,
  );
  const maxFrameHeight = positiveOrNull(
    value.max_frame_height,
    MAX_VIEWPORT_DIMENSION,
  );
  const maxFramesPerSecond = positiveOrNull(value.max_frames_per_second, 60);
  const maxFrameBytes = positiveOrNull(
    value.max_frame_bytes,
    HARD_MAX_BROWSER_FRAME_BYTES,
  );
  const idleStopSeconds = positiveOrNull(value.idle_stop_seconds, 86400);
  const maxMemoryBytes = positiveOrNull(
    value.max_memory_bytes,
    64 * 1024 * 1024 * 1024,
  );
  const maxProfileBytes = positiveOrNull(
    value.max_profile_bytes,
    64 * 1024 * 1024 * 1024,
  );
  if (
    maxLiveBrowsers === undefined ||
    maxViewersPerSession === undefined ||
    maxFrameWidth === undefined ||
    maxFrameHeight === undefined ||
    maxFramesPerSecond === undefined ||
    maxFrameBytes === undefined ||
    idleStopSeconds === undefined ||
    maxMemoryBytes === undefined ||
    maxProfileBytes === undefined
  ) {
    return null;
  }
  return {
    maxLiveBrowsers,
    maxViewersPerSession,
    maxFrameWidth,
    maxFrameHeight,
    maxFramesPerSecond,
    maxFrameBytes,
    idleStopSeconds,
    maxMemoryBytes,
    maxProfileBytes,
  };
}

export function supportsSessionBrowserView(
  capabilities: UiProtocolCapabilities | null | undefined,
): boolean {
  const caps = capabilities ?? undefined;
  return (
    supportsFeature(caps, SESSION_BROWSER_VIEW_FEATURE) &&
    supportsMethod(caps, SESSION_BROWSER_READ) &&
    supportsMethod(caps, SESSION_BROWSER_WATCH) &&
    supportsMethod(caps, SESSION_BROWSER_UNWATCH)
  );
}

/**
 * Resolve the server-minted opaque SessionRef for the currently open session.
 * Prefers the SessionRef returned directly by `session/open`, falling back to
 * an exact `(profile_id, session_id, workspace.canonical_path)` match in
 * `catalog/bootstrap`. Never synthesizes or falls back to a bare legacy ID.
 */
export async function resolveSessionBrowserRef(
  client: { request(method: string, params: unknown): Promise<unknown> },
  capabilities: UiProtocolCapabilities | null | undefined,
  params: {
    openedSessionRef?: string | undefined;
    profileId?: string | undefined;
    sessionId: string;
    cwd?: string | undefined;
  },
  signal?: AbortSignal,
): Promise<string | null> {
  if (nonEmptyId(params.openedSessionRef)) return params.openedSessionRef;
  if (
    !params.profileId ||
    !params.cwd ||
    !supportsMethod(capabilities ?? undefined, "catalog/bootstrap")
  ) {
    return null;
  }
  const cursors = new Set<string>();
  let cursor: string | undefined;
  let matchedRef: string | undefined;
  do {
    signal?.throwIfAborted();
    const page = await client.request("catalog/bootstrap", {
      profile_id: params.profileId,
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    if (!isRecord(page) || !Array.isArray(page.sessions)) return null;
    for (const row of page.sessions) {
      if (
        !isRecord(row) ||
        row.profile_id !== params.profileId ||
        row.session_id !== params.sessionId ||
        !isRecord(row.workspace) ||
        row.workspace.canonical_path !== params.cwd
      ) {
        continue;
      }
      if (
        !nonEmptyId(row.session_ref) ||
        (matchedRef && matchedRef !== row.session_ref)
      ) {
        return null;
      }
      matchedRef = row.session_ref;
    }
    if (page.next_cursor == null) break;
    if (!nonEmptyId(page.next_cursor) || cursors.has(page.next_cursor)) {
      return null;
    }
    cursor = page.next_cursor;
    cursors.add(cursor);
  } while (cursor);
  return matchedRef ?? null;
}

export function parseSessionBrowserState(
  value: unknown,
  expectedSessionRef?: string,
): SessionBrowserState | null {
  if (!isRecord(value)) return null;
  if (!nonEmptyId(value.session_ref)) return null;
  if (expectedSessionRef && value.session_ref !== expectedSessionRef) {
    return null;
  }
  if (typeof value.state !== "string" || !VALID_STATES.has(value.state)) {
    return null;
  }
  const state = value.state as SessionBrowserStateKind;

  let reason: SessionBrowserUnavailableReason | null = null;
  if (state === "unavailable") {
    if (
      typeof value.reason !== "string" ||
      !VALID_UNAVAILABLE_REASONS.has(value.reason)
    ) {
      return null;
    }
    reason = value.reason as SessionBrowserUnavailableReason;
  } else if (value.reason !== undefined && value.reason !== null) {
    return null;
  }

  const browserGeneration =
    value.browser_generation === undefined || value.browser_generation === null
      ? null
      : nonNegInt(value.browser_generation)
        ? value.browser_generation
        : undefined;
  const pageGeneration =
    value.page_generation === undefined || value.page_generation === null
      ? null
      : nonNegInt(value.page_generation)
        ? value.page_generation
        : undefined;
  if (browserGeneration === undefined || pageGeneration === undefined) {
    return null;
  }
  if (
    state === "idle" &&
    (browserGeneration !== null || pageGeneration !== null)
  ) {
    return null;
  }

  const viewport =
    value.viewport === undefined || value.viewport === null
      ? null
      : parseViewport(value.viewport);
  if (value.viewport !== undefined && value.viewport !== null && !viewport) {
    return null;
  }

  const updatedAt =
    value.updated_at === undefined || value.updated_at === null
      ? null
      : validTimestamp(value.updated_at)
        ? value.updated_at
        : undefined;
  if (updatedAt === undefined) return null;

  const origin =
    value.origin === undefined || value.origin === null
      ? null
      : sanitizeBrowserOrigin(value.origin);

  const limits = parseLimits(value.limits);
  const control =
    value.control === undefined || value.control === null
      ? undefined
      : parseSessionBrowserControl(value.control);
  const effect =
    value.effect === undefined || value.effect === null
      ? undefined
      : parseSessionBrowserEffect(value.effect);
  const agentAction =
    value.agent_action === undefined || value.agent_action === null
      ? undefined
      : parseSessionBrowserAgentAction(value.agent_action);

  return {
    sessionRef: value.session_ref,
    state,
    reason,
    browserGeneration,
    pageGeneration,
    origin,
    viewport,
    updatedAt,
    limits,
    ...(control ? { control } : {}),
    ...(effect ? { effect } : {}),
    ...(agentAction ? { agentAction } : {}),
  };
}

export function parseSessionBrowserWatchResult(
  value: unknown,
  expectedSessionRef: string,
): SessionBrowserWatchResult | null {
  if (!isRecord(value) || !nonEmptyId(value.watch_id)) return null;
  const state = parseSessionBrowserState(value.state, expectedSessionRef);
  if (!state) return null;
  return { watchId: value.watch_id, state };
}

export function parseSessionBrowserUnwatchResult(
  value: unknown,
  expectedWatchId?: string,
): SessionBrowserUnwatchResult | null {
  if (
    !isRecord(value) ||
    !nonEmptyId(value.watch_id) ||
    typeof value.ended !== "boolean"
  ) {
    return null;
  }
  if (expectedWatchId && value.watch_id !== expectedWatchId) return null;
  return { watchId: value.watch_id, ended: value.ended };
}

export function parseSessionBrowserFrame(
  value: unknown,
  expectedSessionRef?: string,
  expectedWatchId?: string,
): SessionBrowserFrame | null {
  if (!isRecord(value)) return null;
  if (!nonEmptyId(value.watch_id) || !nonEmptyId(value.session_ref)) {
    return null;
  }
  if (expectedSessionRef && value.session_ref !== expectedSessionRef) {
    return null;
  }
  if (expectedWatchId && value.watch_id !== expectedWatchId) return null;
  if (
    !nonNegInt(value.browser_generation) ||
    !nonNegInt(value.page_generation) ||
    !nonNegInt(value.sequence)
  ) {
    return null;
  }
  const viewport = parseViewport(value.viewport);
  if (!viewport) return null;
  if (!validTimestamp(value.captured_at)) return null;
  if (value.mime !== "image/jpeg") return null;
  if (
    typeof value.data_base64 !== "string" ||
    value.data_base64.length === 0 ||
    value.data_base64.length % 4 !== 0 ||
    value.data_base64.length >
      Math.ceil((HARD_MAX_BROWSER_FRAME_BYTES * 4) / 3) + 4 ||
    !BASE64_PATTERN.test(value.data_base64)
  ) {
    return null;
  }

  return {
    watchId: value.watch_id,
    sessionRef: value.session_ref,
    browserGeneration: value.browser_generation,
    pageGeneration: value.page_generation,
    sequence: value.sequence,
    capturedAt: value.captured_at,
    viewport,
    origin:
      value.origin === undefined || value.origin === null
        ? null
        : sanitizeBrowserOrigin(value.origin),
    mime: "image/jpeg",
    dataBase64: value.data_base64,
  };
}

export function parseSessionBrowserUpdatedEvent(
  value: unknown,
  expectedSessionRef?: string,
  expectedWatchId?: string,
): SessionBrowserUpdatedEvent | null {
  if (!isRecord(value) || !nonEmptyId(value.watch_id)) return null;
  if (expectedWatchId && value.watch_id !== expectedWatchId) return null;
  const state = parseSessionBrowserState(value.state, expectedSessionRef);
  if (!state) return null;
  return { watchId: value.watch_id, state };
}

export function parseSessionBrowserWatchEndedEvent(
  value: unknown,
  expectedSessionRef?: string,
  expectedWatchId?: string,
): SessionBrowserWatchEndedEvent | null {
  if (
    !isRecord(value) ||
    !nonEmptyId(value.watch_id) ||
    !nonEmptyId(value.session_ref) ||
    typeof value.reason !== "string" ||
    !VALID_WATCH_END_REASONS.has(value.reason)
  ) {
    return null;
  }
  if (expectedSessionRef && value.session_ref !== expectedSessionRef) {
    return null;
  }
  if (expectedWatchId && value.watch_id !== expectedWatchId) return null;
  return {
    watchId: value.watch_id,
    sessionRef: value.session_ref,
    reason: value.reason as SessionBrowserWatchEndReason,
  };
}

export function readSessionBrowserUnavailableReason(
  error: unknown,
): SessionBrowserUnavailableReason | null {
  if (!isRecord(error) || !isRecord(error.data)) return null;
  const kind = error.data.kind;
  return typeof kind === "string" && VALID_UNAVAILABLE_REASONS.has(kind)
    ? (kind as SessionBrowserUnavailableReason)
    : null;
}

export function classifySessionBrowserRpcError(
  error: unknown,
): SessionBrowserRpcErrorKind {
  if (!isRecord(error) || typeof error.code !== "number") return "other";
  const data = isRecord(error.data) ? error.data : null;
  const kind = typeof data?.kind === "string" ? data.kind : null;
  if (error.code === -32120 || kind === "browser_view_denied") return "denied";
  if (error.code === -32100) return "unknown_session";
  if (kind && VALID_UNAVAILABLE_REASONS.has(kind)) return "unavailable";
  if (kind === "browser_viewer_limit" || error.code === -32171) {
    return "viewer_limit";
  }
  return "other";
}

/**
 * Decode an authorized base64 JPEG frame into raw bytes while enforcing the
 * byte cap. Returns null if malformed or exceeding the limit (fail-closed).
 */
export function decodeBrowserFrameBytes(
  frame: Pick<SessionBrowserFrame, "dataBase64" | "mime">,
  maxBytes = DEFAULT_MAX_BROWSER_FRAME_BYTES,
): Uint8Array | null {
  const effectiveCap = Math.min(
    HARD_MAX_BROWSER_FRAME_BYTES,
    Math.max(1, Math.floor(maxBytes)),
  );
  if (frame.mime !== "image/jpeg") return null;
  const raw = frame.dataBase64;
  if (!raw || raw.length % 4 !== 0 || !BASE64_PATTERN.test(raw)) return null;
  const padding = raw.endsWith("==") ? 2 : raw.endsWith("=") ? 1 : 0;
  const estimatedBytes = (raw.length * 3) / 4 - padding;
  if (estimatedBytes <= 0 || estimatedBytes > effectiveCap) return null;
  try {
    const binary = atob(raw);
    if (binary.length === 0 || binary.length > effectiveCap) return null;
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export type FrameOrderComparison =
  "older" | "same_page_newer" | "new_generation";

/**
 * Enforce monotonic frame ordering per (browserGeneration, pageGeneration).
 * A new browser or page generation always forces the viewer to clear the
 * previous picture before rendering the next frame (UPCR-2026-R7BCE8E32).
 */
export function compareBrowserFrameOrder(
  next: Pick<
    SessionBrowserFrame,
    "browserGeneration" | "pageGeneration" | "sequence"
  >,
  current: Pick<
    SessionBrowserFrame,
    "browserGeneration" | "pageGeneration" | "sequence"
  > | null,
): FrameOrderComparison {
  if (!current) return "new_generation";
  if (next.browserGeneration < current.browserGeneration) return "older";
  if (next.browserGeneration > current.browserGeneration) {
    return "new_generation";
  }
  if (next.pageGeneration < current.pageGeneration) return "older";
  if (next.pageGeneration > current.pageGeneration) return "new_generation";
  if (next.sequence <= current.sequence) return "older";
  return "same_page_newer";
}

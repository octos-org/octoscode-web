import { supportsFeature, supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

/**
 * Narrow Phase-1 (watch-only) session browser contract per ADR 0023 §1.
 * Strictly read-only: discovery, authorized frame stream, status and detach.
 * Never exposes input, navigation, login, submission or download methods.
 */
export const SESSION_BROWSER_VIEW_FEATURE = "session.browser.view.v1";
export const SESSION_BROWSER_STATUS = "session/browser/status";
export const SESSION_BROWSER_ATTACH = "session/browser/attach";
export const SESSION_BROWSER_DETACH = "session/browser/detach";
export const SESSION_BROWSER_FRAME_NOTIFICATION = "session/browser/frame";
export const SESSION_BROWSER_STATE_NOTIFICATION = "session/browser/state";

/** ADR 0023 default frame payload cap (192 KiB) and hard client ceiling. */
export const DEFAULT_MAX_BROWSER_FRAME_BYTES = 192 * 1024;
const HARD_MAX_BROWSER_FRAME_BYTES = 512 * 1024;
const MAX_VIEWPORT_DIMENSION = 8192;

export type SessionBrowserStateKind =
  "idle" | "live" | "unavailable" | "unauthorized";

export type SessionBrowserUnavailableReason =
  | "backend_disabled"
  | "executable_missing"
  | "limit_reached"
  | "crashed"
  | "capture_failed"
  | "memory_limit"
  | "storage_limit"
  | "idle_timeout"
  | "unknown";

export type SessionBrowserUnauthorizedReason =
  "forbidden" | "revoked" | "transcript_share" | "private_handoff";

export type SessionBrowserReason =
  SessionBrowserUnavailableReason | SessionBrowserUnauthorizedReason;

export type SessionBrowserMimeType = "image/png" | "image/jpeg" | "image/webp";

export interface SessionBrowserViewport {
  width: number;
  height: number;
}

export interface SessionBrowserLimits {
  maxFps: number | null;
  maxFrameBytes: number | null;
  maxWidth: number | null;
  maxHeight: number | null;
  maxViewersPerSession: number | null;
}

export interface SessionBrowserStatus {
  sessionId: string;
  authorized: boolean;
  state: SessionBrowserStateKind;
  browserGeneration: number | null;
  pageGeneration: number | null;
  sequence: number | null;
  viewport: SessionBrowserViewport | null;
  capturedAt: string | null;
  origin: string | null;
  reason: SessionBrowserReason | null;
  limits: SessionBrowserLimits | null;
}

export interface SessionBrowserFrame {
  sessionId: string;
  viewerId: string;
  browserGeneration: number;
  pageGeneration: number;
  sequence: number;
  viewport: SessionBrowserViewport;
  capturedAt: string;
  origin: string | null;
  mimeType: SessionBrowserMimeType;
  dataBase64: string;
  droppedFrames: number;
}

export interface SessionBrowserAttachResult {
  viewerId: string;
  status: SessionBrowserStatus;
  frame: SessionBrowserFrame | null;
}

export interface SessionBrowserStateEvent {
  sessionId: string;
  viewerId: string | null;
  status: SessionBrowserStatus;
}

const VALID_STATES = new Set<string>([
  "idle",
  "live",
  "unavailable",
  "unauthorized",
]);

const VALID_UNAVAILABLE_REASONS = new Set<string>([
  "backend_disabled",
  "executable_missing",
  "limit_reached",
  "crashed",
  "capture_failed",
  "memory_limit",
  "storage_limit",
  "idle_timeout",
  "unknown",
]);

const VALID_UNAUTHORIZED_REASONS = new Set<string>([
  "forbidden",
  "revoked",
  "transcript_share",
  "private_handoff",
]);

const VALID_MIMES = new Set<string>(["image/png", "image/jpeg", "image/webp"]);
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

function nonEmptyId(value: unknown): value is string {
  return (
    typeof value === "string" && value.trim().length > 0 && value.length <= 256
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
 * non-web schemes so status surfaces never leak sensitive URL parts.
 */
export function sanitizeBrowserOrigin(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 512) return null;
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return null;
  }
  if (trimmed === "about:blank") return "about:blank";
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

function parseLimits(value: unknown): SessionBrowserLimits | null {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) return null;
  const positiveOrNull = (
    v: unknown,
    max: number,
  ): number | null | undefined => {
    if (v === undefined || v === null) return null;
    if (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max) {
      return v;
    }
    return undefined;
  };
  const maxFps = positiveOrNull(value.max_fps, 60);
  const maxFrameBytes = positiveOrNull(
    value.max_frame_bytes,
    HARD_MAX_BROWSER_FRAME_BYTES,
  );
  const maxWidth = positiveOrNull(value.max_width, MAX_VIEWPORT_DIMENSION);
  const maxHeight = positiveOrNull(value.max_height, MAX_VIEWPORT_DIMENSION);
  const maxViewersPerSession = positiveOrNull(
    value.max_viewers_per_session,
    64,
  );
  if (
    maxFps === undefined ||
    maxFrameBytes === undefined ||
    maxWidth === undefined ||
    maxHeight === undefined ||
    maxViewersPerSession === undefined
  ) {
    return null;
  }
  return {
    maxFps,
    maxFrameBytes,
    maxWidth,
    maxHeight,
    maxViewersPerSession,
  };
}

function parseReason(
  state: SessionBrowserStateKind,
  raw: unknown,
): SessionBrowserReason | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string") return null;
  if (state === "unauthorized") {
    return VALID_UNAUTHORIZED_REASONS.has(raw)
      ? (raw as SessionBrowserUnauthorizedReason)
      : "forbidden";
  }
  if (state === "unavailable") {
    return VALID_UNAVAILABLE_REASONS.has(raw)
      ? (raw as SessionBrowserUnavailableReason)
      : "unknown";
  }
  return null;
}

export function supportsSessionBrowserView(
  capabilities: UiProtocolCapabilities | null | undefined,
): boolean {
  const caps = capabilities ?? undefined;
  return (
    supportsFeature(caps, SESSION_BROWSER_VIEW_FEATURE) &&
    supportsMethod(caps, SESSION_BROWSER_STATUS) &&
    supportsMethod(caps, SESSION_BROWSER_ATTACH) &&
    supportsMethod(caps, SESSION_BROWSER_DETACH)
  );
}

export function parseSessionBrowserStatus(
  value: unknown,
  expectedSessionId?: string,
): SessionBrowserStatus | null {
  if (!isRecord(value)) return null;
  if (!nonEmptyId(value.session_id)) return null;
  if (expectedSessionId && value.session_id !== expectedSessionId) return null;
  if (typeof value.state !== "string" || !VALID_STATES.has(value.state)) {
    return null;
  }
  const state = value.state as SessionBrowserStateKind;
  const authorized =
    typeof value.authorized === "boolean"
      ? value.authorized
      : state !== "unauthorized";
  if (state === "unauthorized" && authorized) return null;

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
  const sequence =
    value.sequence === undefined || value.sequence === null
      ? null
      : nonNegInt(value.sequence)
        ? value.sequence
        : undefined;
  if (
    browserGeneration === undefined ||
    pageGeneration === undefined ||
    sequence === undefined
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

  const capturedAt =
    value.captured_at === undefined || value.captured_at === null
      ? null
      : validTimestamp(value.captured_at)
        ? value.captured_at
        : undefined;
  if (capturedAt === undefined) return null;

  const origin =
    value.origin === undefined || value.origin === null
      ? null
      : sanitizeBrowserOrigin(value.origin);

  const limits = parseLimits(value.limits);

  return {
    sessionId: value.session_id,
    authorized,
    state,
    browserGeneration,
    pageGeneration,
    sequence,
    viewport,
    capturedAt,
    origin,
    reason: parseReason(state, value.reason),
    limits,
  };
}

export function parseSessionBrowserFrame(
  value: unknown,
  expectedSessionId?: string,
  expectedViewerId?: string,
): SessionBrowserFrame | null {
  if (!isRecord(value)) return null;
  if (!nonEmptyId(value.session_id) || !nonEmptyId(value.viewer_id)) {
    return null;
  }
  if (expectedSessionId && value.session_id !== expectedSessionId) return null;
  if (expectedViewerId && value.viewer_id !== expectedViewerId) return null;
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
  if (
    typeof value.mime_type !== "string" ||
    !VALID_MIMES.has(value.mime_type)
  ) {
    return null;
  }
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
  const droppedFrames =
    value.dropped_frames === undefined || value.dropped_frames === null
      ? 0
      : nonNegInt(value.dropped_frames)
        ? value.dropped_frames
        : -1;
  if (droppedFrames < 0) return null;

  return {
    sessionId: value.session_id,
    viewerId: value.viewer_id,
    browserGeneration: value.browser_generation,
    pageGeneration: value.page_generation,
    sequence: value.sequence,
    viewport,
    capturedAt: value.captured_at,
    origin:
      value.origin === undefined || value.origin === null
        ? null
        : sanitizeBrowserOrigin(value.origin),
    mimeType: value.mime_type as SessionBrowserMimeType,
    dataBase64: value.data_base64,
    droppedFrames,
  };
}

export function parseSessionBrowserAttachResult(
  value: unknown,
  expectedSessionId: string,
): SessionBrowserAttachResult | null {
  if (!isRecord(value)) return null;
  if (!nonEmptyId(value.viewer_id)) return null;
  const status = parseSessionBrowserStatus(
    isRecord(value.status)
      ? { session_id: expectedSessionId, ...value.status }
      : value,
    expectedSessionId,
  );
  if (!status) return null;
  let frame: SessionBrowserFrame | null = null;
  if (value.frame !== undefined && value.frame !== null) {
    frame = parseSessionBrowserFrame(
      isRecord(value.frame)
        ? {
            session_id: expectedSessionId,
            viewer_id: value.viewer_id,
            ...value.frame,
          }
        : value.frame,
      expectedSessionId,
      value.viewer_id,
    );
    if (!frame) return null;
  }
  return {
    viewerId: value.viewer_id,
    status,
    frame,
  };
}

export function parseSessionBrowserStateEvent(
  value: unknown,
  expectedSessionId?: string,
): SessionBrowserStateEvent | null {
  if (!isRecord(value)) return null;
  const viewerId =
    value.viewer_id === undefined || value.viewer_id === null
      ? null
      : nonEmptyId(value.viewer_id)
        ? value.viewer_id
        : undefined;
  if (viewerId === undefined) return null;
  const status = parseSessionBrowserStatus(value, expectedSessionId);
  if (!status) return null;
  return {
    sessionId: status.sessionId,
    viewerId,
    status,
  };
}

/**
 * Decode an authorized base64 frame into raw bytes while enforcing the byte
 * cap. Returns null if malformed or exceeding the limit (fail-closed).
 */
export function decodeBrowserFrameBytes(
  frame: Pick<SessionBrowserFrame, "dataBase64" | "mimeType">,
  maxBytes = DEFAULT_MAX_BROWSER_FRAME_BYTES,
): Uint8Array | null {
  const effectiveCap = Math.min(
    HARD_MAX_BROWSER_FRAME_BYTES,
    Math.max(1, Math.floor(maxBytes)),
  );
  if (!VALID_MIMES.has(frame.mimeType)) return null;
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
 * previous picture before rendering the next frame (ADR 0023 §Watching 4).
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

import type {
  SessionBrowserUnavailableReason,
  SessionBrowserWatchEndReason,
} from "@octos-org/octoscode-client/protocol";

/**
 * A live frame older than this threshold without a fresher update is surfaced
 * as delayed/stale rather than pretending to be real-time (ADR 0023 / N112).
 */
const BROWSER_STALE_THRESHOLD_MS = 5000;

export interface BrowserFreshness {
  ageSeconds: number;
  stale: boolean;
}

export function computeBrowserFreshness(
  capturedAt: string | null,
  nowMs: number,
): BrowserFreshness | null {
  if (!capturedAt) return null;
  const parsed = Date.parse(capturedAt);
  if (!Number.isFinite(parsed)) return null;
  const ageMs = Math.max(0, nowMs - parsed);
  return {
    ageSeconds: Math.floor(ageMs / 1000),
    stale: ageMs >= BROWSER_STALE_THRESHOLD_MS,
  };
}

/**
 * Plain-language reason message key (resolved via ui-text) for every
 * UPCR-2026-R7BCE8E32 unavailable reason.
 */
export function browserUnavailableMessageKey(
  reason:
    SessionBrowserUnavailableReason | "capture_failed" | "viewer_limit" | null,
): string {
  switch (reason) {
    case "disabled":
      return "Session browser viewing is disabled on this server.";
    case "executable_missing":
      return "No browser executable is available on this server.";
    case "not_permitted":
      return "This session's tool policy does not permit the browser tool.";
    case "at_capacity":
      return "This server has reached its concurrent browser limit.";
    case "viewer_limit":
      return "This session has reached its concurrent viewer limit.";
    case "crashed":
      return "The session browser stopped unexpectedly. Your session history is unaffected.";
    case "memory_limit":
      return "The session browser stopped after reaching its memory limit.";
    case "storage_limit":
      return "The session browser stopped after reaching its storage limit.";
    case "capture_failed":
      return "Frame capture failed. Live viewing stopped rather than showing a stale picture.";
    default:
      return "The live browser view is currently unavailable.";
  }
}

/**
 * Plain-language reason message key for every UPCR-2026-R7BCE8E32
 * `session/browser/watch_ended` reason and authorization denial.
 */
export function browserWatchEndMessageKey(
  reason: SessionBrowserWatchEndReason | "denied",
): string {
  switch (reason) {
    case "access_revoked":
      return "Access to the live browser view was revoked. Previous frames have been cleared.";
    case "session_deleted":
      return "This session was deleted. Previous frames have been cleared.";
    case "disabled":
      return "Session browser viewing was disabled on this server. Previous frames have been cleared.";
    case "replaced":
      return "Live viewing moved to a newer browser watch in this connection.";
    case "server_stopping":
      return "The server is stopping. Live view cleared.";
    case "forgotten":
      return "Browser data was forgotten and the browser stopped.";
    case "denied":
      return "You do not have permission to view this session's live browser.";
  }
}

export interface BrowserDeniedInfo {
  reason: "denied" | "access_revoked";
  detail: string | null;
}

export function readBrowserDeniedInfo(error: unknown): BrowserDeniedInfo {
  const data =
    typeof error === "object" &&
    error !== null &&
    "data" in error &&
    typeof (error as { data?: unknown }).data === "object" &&
    (error as { data?: unknown }).data !== null
      ? (error as { data: Record<string, unknown> }).data
      : null;
  const rawKind = typeof data?.kind === "string" ? data.kind : null;
  const rawMessage =
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string"
      ? (error as { message: string }).message.trim()
      : "";
  return {
    reason: rawKind === "team_access_revoked" ? "access_revoked" : "denied",
    detail: rawMessage || null,
  };
}

export function browserHandoffErrorMessageKey(kind: string): string {
  switch (kind) {
    case "denied":
      return "You do not have permission to control this session's browser.";
    case "control_held":
      return "Another client currently controls this browser.";
    case "control_not_held":
      return "Your control lease ended. Take control again to type or click.";
    case "stale_frame":
      return "The page changed. Waiting for a fresh frame before accepting input.";
    case "origin_mismatch":
      return "The page origin changed. Confirm the current origin before continuing.";
    case "browser_not_running":
      return "No browser is running in this session.";
    case "handoff_disabled":
      return "Browser control is disabled on this server.";
    case "remember_login_unavailable":
      return "Persistent login storage is unavailable on this server.";
    default:
      return "Browser control request failed.";
  }
}

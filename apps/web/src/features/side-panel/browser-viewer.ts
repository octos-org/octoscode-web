import type {
  SessionBrowserReason,
  SessionBrowserStatus,
} from "@octos-org/octoscode-client/protocol";

/**
 * A live frame older than this threshold without a fresher update is surfaced
 * as delayed/stale rather than pretending to be real-time (ADR 0023 / N112).
 */
export const BROWSER_STALE_THRESHOLD_MS = 5000;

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
 * non-live browser state so unavailable, crashed, limit-reached and revoked
 * sessions always explain what happened honestly.
 */
export function browserReasonMessageKey(
  state: SessionBrowserStatus["state"],
  reason: SessionBrowserReason | null,
): string {
  if (state === "unauthorized") {
    switch (reason) {
      case "revoked":
        return "Access to the live browser view was revoked. Previous frames have been cleared.";
      case "private_handoff":
        return "Private sign-in is active. Live viewing is paused and previous frames have been cleared.";
      case "transcript_share":
        return "Shared transcripts do not include live browser access.";
      default:
        return "You do not have permission to view this session's live browser.";
    }
  }
  if (state === "unavailable") {
    switch (reason) {
      case "executable_missing":
        return "No browser executable is available on this server.";
      case "backend_disabled":
        return "Session browser viewing is disabled on this server.";
      case "limit_reached":
        return "This server has reached its concurrent browser or viewer limit.";
      case "crashed":
        return "The session browser stopped unexpectedly. Your session history is unaffected.";
      case "capture_failed":
        return "Frame capture failed. Live viewing stopped rather than showing a stale picture.";
      case "memory_limit":
        return "The session browser stopped after reaching its memory limit.";
      case "storage_limit":
        return "The session browser stopped after reaching its storage limit.";
      case "idle_timeout":
        return "The session browser closed after being idle.";
      default:
        return "The live browser view is currently unavailable.";
    }
  }
  return "No browser running in this session";
}

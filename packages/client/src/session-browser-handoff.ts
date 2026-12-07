import { supportsFeature, supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import {
  parseSessionBrowserState,
  sanitizeBrowserOrigin,
  type SessionBrowserState,
  type SessionBrowserViewport,
} from "./session-browser.ts";
import type { UiProtocolCapabilities } from "./types.ts";

/**
 * Phase-2 session browser human handoff contract per UPCR-2026-R4F92D6A1
 * and ADR 0023 §2. Strictly opt-in; absent on older Core servers.
 */
export const SESSION_BROWSER_HANDOFF_FEATURE = "session.browser_handoff.v1";
export const SESSION_BROWSER_CONTROL_TAKE = "session/browser/control/take";
export const SESSION_BROWSER_CONTROL_HEARTBEAT =
  "session/browser/control/heartbeat";
export const SESSION_BROWSER_CONTROL_RETURN = "session/browser/control/return";
export const SESSION_BROWSER_CONTROL_RESUME = "session/browser/control/resume";
export const SESSION_BROWSER_INPUT = "session/browser/input";
export const SESSION_BROWSER_LOGIN_SET = "session/browser/login/set";
export const SESSION_BROWSER_FORGET = "session/browser/forget";
export const SESSION_BROWSER_EFFECTS_FEATURE = "session.browser_effects.v1";
export const SESSION_BROWSER_EFFECT_CHECK = "session/browser/effect/check";

export type SessionBrowserEffectOutcome =
  | "idle"
  | "pending"
  | "completed"
  | "denied"
  | "cancelled"
  | "failed"
  | "unknown";

export interface SessionBrowserEffectState {
  available: boolean;
  pendingActionId: string | null;
  pendingKind: "submit" | "download" | null;
  downloading: boolean;
  downloadFilename: string | null;
  downloadReceivedBytes: number;
  downloadTotalBytes: number | null;
  outcome: SessionBrowserEffectOutcome;
  outcomeDetail: string | null;
  unknownOutcomeOrigin: string | null;
  unknownOutcomeSummary: string | null;
}

export interface SessionBrowserEffectCheckResult {
  cleared: boolean;
  state: SessionBrowserState;
}

export type SessionBrowserControlMode =
  "agent" | "human" | "private" | "paused";

export interface SessionBrowserControlState {
  available: boolean;
  mode: SessionBrowserControlMode;
  controllerId: string | null;
  isSelf: boolean;
  leaseExpiresAt: string | null;
  private: boolean;
  resumeRequiresOriginConfirm: boolean;
  rememberLoginAvailable: boolean;
  rememberLogin: boolean;
  rememberLoginExpiresAt: string | null;
  controlLeaseSeconds: number;
  rememberedLoginTtlDays: number;
}

export type SessionBrowserInputEvent =
  | {
      kind: "click";
      x: number;
      y: number;
      button?: "left" | "middle" | "right";
      click_count?: 1 | 2;
    }
  | { kind: "move"; x: number; y: number }
  | { kind: "wheel"; x: number; y: number; delta_x: number; delta_y: number }
  | { kind: "key"; key: string; code?: string; modifiers?: number }
  | { kind: "text"; text: string };

export interface SessionBrowserTakeResult {
  leaseId: string;
  controllerId: string;
  expiresAt: string;
  state: SessionBrowserState;
}

export interface SessionBrowserHeartbeatResult {
  leaseId: string;
  expiresAt: string;
}

export interface SessionBrowserReturnResult {
  returned: boolean;
  state: SessionBrowserState;
}

export interface SessionBrowserResumeResult {
  state: SessionBrowserState;
}

export interface SessionBrowserLoginResult {
  remembered: boolean;
  expiresAt: string | null;
  state: SessionBrowserState;
}

export interface SessionBrowserForgetResult {
  forgotten: boolean;
  state: SessionBrowserState;
}

export type SessionBrowserHandoffErrorKind =
  | "handoff_disabled"
  | "browser_not_running"
  | "control_held"
  | "control_not_held"
  | "stale_frame"
  | "origin_mismatch"
  | "remember_login_unavailable"
  | "denied"
  | "other";

const VALID_MODES = new Set<string>(["agent", "human", "private", "paused"]);
const HANDOFF_ERROR_KINDS = new Set<string>([
  "handoff_disabled",
  "browser_not_running",
  "control_held",
  "control_not_held",
  "stale_frame",
  "origin_mismatch",
  "remember_login_unavailable",
]);

function optStr(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

export function supportsSessionBrowserHandoff(
  capabilities: UiProtocolCapabilities | null | undefined,
): boolean {
  const caps = capabilities ?? undefined;
  return (
    supportsFeature(caps, SESSION_BROWSER_HANDOFF_FEATURE) &&
    supportsMethod(caps, SESSION_BROWSER_CONTROL_TAKE) &&
    supportsMethod(caps, SESSION_BROWSER_CONTROL_RETURN) &&
    supportsMethod(caps, SESSION_BROWSER_CONTROL_RESUME) &&
    supportsMethod(caps, SESSION_BROWSER_INPUT) &&
    supportsMethod(caps, SESSION_BROWSER_FORGET)
  );
}

const VALID_EFFECT_OUTCOMES = new Set<string>([
  "idle",
  "pending",
  "completed",
  "denied",
  "cancelled",
  "failed",
  "unknown",
]);

export function supportsSessionBrowserEffects(
  capabilities: UiProtocolCapabilities | null | undefined,
): boolean {
  const caps = capabilities ?? undefined;
  return (
    supportsSessionBrowserHandoff(caps) &&
    supportsFeature(caps, SESSION_BROWSER_EFFECTS_FEATURE) &&
    supportsMethod(caps, SESSION_BROWSER_EFFECT_CHECK)
  );
}

export function parseSessionBrowserEffect(
  value: unknown,
): SessionBrowserEffectState | null {
  if (!isRecord(value)) return null;
  const outcome =
    typeof value.outcome === "string" &&
    VALID_EFFECT_OUTCOMES.has(value.outcome)
      ? (value.outcome as SessionBrowserEffectOutcome)
      : "idle";
  const pendingKind =
    value.pending_kind === "submit" || value.pending_kind === "download"
      ? value.pending_kind
      : null;
  const received =
    typeof value.download_received_bytes === "number" &&
    Number.isFinite(value.download_received_bytes) &&
    value.download_received_bytes >= 0
      ? value.download_received_bytes
      : 0;
  const total =
    typeof value.download_total_bytes === "number" &&
    Number.isFinite(value.download_total_bytes) &&
    value.download_total_bytes >= 0
      ? value.download_total_bytes
      : null;
  return {
    available: Boolean(value.available),
    pendingActionId: optStr(value.pending_action_id),
    pendingKind,
    downloading: Boolean(value.downloading),
    downloadFilename: optStr(value.download_filename),
    downloadReceivedBytes: received,
    downloadTotalBytes: total,
    outcome,
    outcomeDetail: optStr(value.outcome_detail),
    unknownOutcomeOrigin: sanitizeBrowserOrigin(value.unknown_outcome_origin),
    unknownOutcomeSummary: optStr(value.unknown_outcome_summary),
  };
}

export function parseSessionBrowserEffectCheckResult(
  value: unknown,
  expectedRef: string,
): SessionBrowserEffectCheckResult | null {
  if (!isRecord(value) || typeof value.cleared !== "boolean") return null;
  const state = parseSessionBrowserState(value.state, expectedRef);
  return state ? { cleared: value.cleared, state } : null;
}

export function parseSessionBrowserControl(
  value: unknown,
): SessionBrowserControlState | null {
  if (!isRecord(value)) return null;
  if (typeof value.mode !== "string" || !VALID_MODES.has(value.mode)) {
    return null;
  }
  return {
    available: Boolean(value.available),
    mode: value.mode as SessionBrowserControlMode,
    controllerId: optStr(value.controller_id),
    isSelf: Boolean(value.is_self),
    leaseExpiresAt: optStr(value.lease_expires_at),
    private: Boolean(value.private),
    resumeRequiresOriginConfirm: Boolean(value.resume_requires_origin_confirm),
    rememberLoginAvailable: Boolean(value.remember_login_available),
    rememberLogin: Boolean(value.remember_login),
    rememberLoginExpiresAt: optStr(value.remember_login_expires_at),
    controlLeaseSeconds:
      typeof value.control_lease_seconds === "number" &&
      value.control_lease_seconds > 0
        ? value.control_lease_seconds
        : 60,
    rememberedLoginTtlDays:
      typeof value.remembered_login_ttl_days === "number" &&
      value.remembered_login_ttl_days > 0
        ? value.remembered_login_ttl_days
        : 7,
  };
}

export function parseSessionBrowserTakeResult(
  value: unknown,
  expectedRef: string,
): SessionBrowserTakeResult | null {
  if (!isRecord(value)) return null;
  const leaseId = optStr(value.lease_id);
  const controllerId = optStr(value.controller_id);
  const expiresAt = optStr(value.expires_at);
  const state = parseSessionBrowserState(value.state, expectedRef);
  if (!leaseId || !controllerId || !expiresAt || !state) return null;
  return { leaseId, controllerId, expiresAt, state };
}

export function parseSessionBrowserHeartbeatResult(
  value: unknown,
): SessionBrowserHeartbeatResult | null {
  if (!isRecord(value)) return null;
  const leaseId = optStr(value.lease_id);
  const expiresAt = optStr(value.expires_at);
  return leaseId && expiresAt ? { leaseId, expiresAt } : null;
}

export function parseSessionBrowserReturnResult(
  value: unknown,
  expectedRef: string,
): SessionBrowserReturnResult | null {
  if (!isRecord(value) || typeof value.returned !== "boolean") return null;
  const state = parseSessionBrowserState(value.state, expectedRef);
  return state ? { returned: value.returned, state } : null;
}

export function parseSessionBrowserResumeResult(
  value: unknown,
  expectedRef: string,
): SessionBrowserResumeResult | null {
  if (!isRecord(value)) return null;
  const state = parseSessionBrowserState(value.state, expectedRef);
  return state ? { state } : null;
}

export function parseSessionBrowserLoginResult(
  value: unknown,
  expectedRef: string,
): SessionBrowserLoginResult | null {
  if (!isRecord(value) || typeof value.remembered !== "boolean") return null;
  const state = parseSessionBrowserState(value.state, expectedRef);
  if (!state) return null;
  return {
    remembered: value.remembered,
    expiresAt: optStr(value.expires_at),
    state,
  };
}

export function parseSessionBrowserForgetResult(
  value: unknown,
  expectedRef: string,
): SessionBrowserForgetResult | null {
  if (!isRecord(value) || typeof value.forgotten !== "boolean") return null;
  const state = parseSessionBrowserState(value.state, expectedRef);
  return state ? { forgotten: value.forgotten, state } : null;
}

export function classifySessionBrowserHandoffError(error: unknown): {
  kind: SessionBrowserHandoffErrorKind;
  currentOrigin: string | null;
} {
  if (!isRecord(error)) return { kind: "other", currentOrigin: null };
  const data = isRecord(error.data) ? error.data : null;
  const rawKind = typeof data?.kind === "string" ? data.kind : null;
  const currentOrigin = sanitizeBrowserOrigin(data?.current_origin);
  if (error.code === -32120 || rawKind === "browser_view_denied") {
    return { kind: "denied", currentOrigin };
  }
  if (rawKind && HANDOFF_ERROR_KINDS.has(rawKind)) {
    return {
      kind: rawKind as SessionBrowserHandoffErrorKind,
      currentOrigin,
    };
  }
  return { kind: "other", currentOrigin };
}

export interface SessionBrowserInputParams {
  sessionRef: string;
  leaseId: string;
  browserGeneration: number;
  pageGeneration: number;
  viewport: SessionBrowserViewport;
  event: SessionBrowserInputEvent;
}

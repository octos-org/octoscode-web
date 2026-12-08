import { supportsFeature } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

/**
 * Controlled agent browser observation and input telemetry contract
 * (`UPCR-2026-N188`). Strict opt-in additive state on `BrowserViewState`.
 */
export const SESSION_BROWSER_AGENT_INPUT_FEATURE =
  "session.browser_agent_input.v1";

export type SessionBrowserAgentActionKind =
  "observe" | "click_at" | "hover" | "scroll" | "press_key" | "type";

export type SessionBrowserAgentActionStatus =
  "idle" | "ok" | "paused" | "blocked";

export interface SessionBrowserAgentActionState {
  available: boolean;
  sequence: number;
  kind: SessionBrowserAgentActionKind | null;
  x: number | null;
  y: number | null;
  label: string | null;
  status: SessionBrowserAgentActionStatus;
  detail: string | null;
  at: string | null;
  stepsUsed: number;
  maxSteps: number;
}

const VALID_KINDS = new Set<string>([
  "observe",
  "click_at",
  "hover",
  "scroll",
  "press_key",
  "type",
]);

const VALID_STATUSES = new Set<string>(["idle", "ok", "paused", "blocked"]);

const nonNegInt = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

const finiteNumOrNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

const shortStringOrNull = (v: unknown, maxLen: number): string | null =>
  typeof v === "string" && v.trim().length > 0
    ? v.trim().slice(0, maxLen)
    : null;

export function supportsSessionBrowserAgentInput(
  capabilities: UiProtocolCapabilities | null | undefined,
): boolean {
  return supportsFeature(
    capabilities ?? undefined,
    SESSION_BROWSER_AGENT_INPUT_FEATURE,
  );
}

export function parseSessionBrowserAgentAction(
  value: unknown,
): SessionBrowserAgentActionState | null {
  if (!isRecord(value) || typeof value.available !== "boolean") return null;
  const sequence = nonNegInt(value.sequence) ? value.sequence : 0;
  const kind =
    typeof value.kind === "string" && VALID_KINDS.has(value.kind)
      ? (value.kind as SessionBrowserAgentActionKind)
      : null;
  const status =
    typeof value.status === "string" && VALID_STATUSES.has(value.status)
      ? (value.status as SessionBrowserAgentActionStatus)
      : "idle";
  const stepsUsed = nonNegInt(value.steps_used) ? value.steps_used : 0;
  const maxSteps = nonNegInt(value.max_steps) ? value.max_steps : 0;
  return {
    available: value.available,
    sequence,
    kind,
    x: finiteNumOrNull(value.x),
    y: finiteNumOrNull(value.y),
    label: shortStringOrNull(value.label, 80),
    status,
    detail: shortStringOrNull(value.detail, 240),
    at: shortStringOrNull(value.at, 64),
    stepsUsed,
    maxSteps,
  };
}

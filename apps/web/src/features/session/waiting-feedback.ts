const WAITING_FEEDBACK_THRESHOLD_MS = 15_000;
const START_STALL_THRESHOLD_MS = 20_000;
const SILENCE_STALL_THRESHOLD_MS = 90_000;
const LONG_WORKFLOW_STALL_THRESHOLD_MS = 10 * 60_000;

const LONG_RUNNING_TOOL_RE =
  /\b(workflow_run|deep_search|deep_crawl|invoke_subagent|Working step)\b/i;

export interface WaitingFeedback {
  readonly phase: string;
  readonly elapsedSeconds: number;
  /** True only when the turn has been genuinely silent or unaccepted long enough to warrant checking the connection. */
  readonly stalled: boolean;
}

/** Preserve the live activity label, showing calm elapsed time while progressing and connection advice only on true silence. */
export function waitingFeedback(input: {
  readonly activityLabel: string;
  readonly turnStarting: boolean;
  readonly elapsedMs: number;
  readonly silentMs?: number;
  readonly hasProgress?: boolean;
  readonly thresholdMs?: number;
}): WaitingFeedback | null {
  const threshold = input.thresholdMs ?? WAITING_FEEDBACK_THRESHOLD_MS;
  if (input.elapsedMs < threshold) return null;
  const silentMs = input.silentMs ?? input.elapsedMs;
  const silenceLimit = LONG_RUNNING_TOOL_RE.test(input.activityLabel)
    ? LONG_WORKFLOW_STALL_THRESHOLD_MS
    : SILENCE_STALL_THRESHOLD_MS;
  const stalled = input.turnStarting
    ? input.elapsedMs >= START_STALL_THRESHOLD_MS
    : silentMs >= silenceLimit;
  return {
    phase: input.turnStarting
      ? "Waiting for the server to accept this turn"
      : !input.hasProgress && input.activityLabel === "Working…"
        ? "Waiting for the model’s first response"
        : input.activityLabel,
    elapsedSeconds: Math.max(0, Math.floor(input.elapsedMs / 1000)),
    stalled,
  };
}

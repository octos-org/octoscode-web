import { expect, it } from "vitest";
import { waitingFeedback } from "./waiting-feedback.ts";

const first = "Waiting for the model’s first response";
const starting = "Waiting for the server to accept this turn";

it.each([
  ["Thinking…", 180, 4, true, false, "Thinking…"],
  ["Working…", 45, 2, true, false, "Working…"],
  ["Working…", 95, 95, false, true, first],
  ["Starting…", 25, 25, false, true, starting],
  ["Running workflow_run…", 431, 240, true, false, "Running workflow_run…"],
] as const)(
  "%s after %i seconds with %i seconds of silence",
  (activityLabel, elapsedSeconds, silence, hasProgress, stalled, phase) => {
    const feedback = waitingFeedback({
      activityLabel,
      turnStarting: activityLabel === "Starting…",
      elapsedMs: elapsedSeconds * 1000,
      silentMs: silence * 1000,
      hasProgress,
    });
    expect(feedback).toEqual({ phase, elapsedSeconds, stalled });
  },
);

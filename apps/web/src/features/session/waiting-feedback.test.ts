import { describe, expect, it } from "vitest";
import { waitingFeedback } from "./waiting-feedback.ts";

describe("waitingFeedback", () => {
  it("stays calm without connection warning while multi-step work is progressing", () => {
    const result = waitingFeedback({
      activityLabel: "Thinking…",
      turnStarting: false,
      elapsedMs: 180_000,
      silentMs: 4_000,
      hasProgress: true,
    });
    expect(result).toEqual({
      phase: "Thinking…",
      elapsedSeconds: 180,
      stalled: false,
    });
  });

  it("does not mislabel mid-turn Working… as waiting for first response after progress", () => {
    const result = waitingFeedback({
      activityLabel: "Working…",
      turnStarting: false,
      elapsedMs: 45_000,
      silentMs: 2_000,
      hasProgress: true,
    });
    expect(result?.phase).toBe("Working…");
    expect(result?.stalled).toBe(false);
  });

  it("marks stalled only after genuine silence or unaccepted turn start", () => {
    expect(
      waitingFeedback({
        activityLabel: "Working…",
        turnStarting: false,
        elapsedMs: 95_000,
        silentMs: 95_000,
        hasProgress: false,
      }),
    ).toEqual({
      phase: "Waiting for the model’s first response",
      elapsedSeconds: 95,
      stalled: true,
    });

    expect(
      waitingFeedback({
        activityLabel: "Starting…",
        turnStarting: true,
        elapsedMs: 25_000,
        silentMs: 25_000,
        hasProgress: false,
      })?.stalled,
    ).toBe(true);
  });

  it("does not falsely alarm during multi-minute workflow_run execution", () => {
    const result = waitingFeedback({
      activityLabel: "Running workflow_run…",
      turnStarting: false,
      elapsedMs: 431_000,
      silentMs: 240_000,
      hasProgress: true,
    });
    expect(result).toEqual({
      phase: "Running workflow_run…",
      elapsedSeconds: 431,
      stalled: false,
    });
  });
});

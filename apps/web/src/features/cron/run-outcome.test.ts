import { expect, it } from "vitest";
import type { CronJob } from "@octos-org/octoscode-client/cron";
import {
  LINK_WINDOW_MS,
  runOutcomes,
  type SessionTurns,
} from "./run-outcome.ts";

it("never takes a person's turn, even one right after a run that started none", () => {
  const session = "coding:api:one";
  const at = Date.parse("2026-11-04T00:53:13.890Z");
  const job: CronJob = {
    id: "notify",
    name: "notify",
    enabled: true,
    schedule: {},
    message: "notify",
    lastRun: new Date(at).toISOString(),
    lastStatus: "ok",
    originSessionId: session,
  };
  // This job only delivered text. The person's failed turn 0.6 s later is theirs.
  const sessions = new Map<string, SessionTurns>([
    [
      session,
      {
        turns: [
          {
            turn_id: "mine",
            state: "errored",
            started_at: new Date(at + 600).toISOString(),
          },
        ],
        starters: new Map([["mine", "person"]]),
      },
    ],
  ]);
  const outcome = (serverEarliest: number | null) =>
    runOutcomes([job], sessions, { serverEarliest, knownFor: () => 0 }).get(
      job.id,
    );
  expect(outcome(null)).toEqual({ kind: "pending", at });
  expect(outcome(at + LINK_WINDOW_MS + 60_000)).toEqual({
    kind: "unlinked",
    at,
    why: "no-turn",
  });
});

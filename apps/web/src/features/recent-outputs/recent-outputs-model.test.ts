import { expect, test } from "vitest";
import type { SessionHydrateResult } from "@octos-org/octoscode-client/protocol";
import {
  loadRecentOutputsBatch,
  sortRecentOutputs,
  type RecentOutputSession,
} from "./recent-outputs-model.ts";

const session = (id: string): RecentOutputSession => ({
  sessionId: id,
  profileId: "p",
  workspaceRoot: `/work/${id}`,
  workspaceLabel: id,
  workMode: "code",
  title: `Session ${id}`,
  updatedAt: 200,
});

const msg = (
  seq: number,
  role: "user" | "assistant",
  media: string[],
  persisted_at: string,
  turn_id?: string,
) =>
  turn_id
    ? { seq, role, content: "", media, persisted_at, turn_id }
    : { seq, role, content: "", media, persisted_at };

const responses: Record<string, SessionHydrateResult> = {
  leak: {
    session_id: "other",
    cursor: { stream: "s", seq: 1 },
    messages: [msg(1, "assistant", ["leak.md"], "2026-11-30T10:00Z")],
  },
  a: {
    session_id: "a",
    cursor: { stream: "s", seq: 1 },
    messages: [
      msg(1, "user", ["input.png"], "2026-11-30T09:00Z"),
      msg(2, "assistant", ["report.md"], "2026-11-30T10:00Z", "t1"),
      msg(3, "assistant", ["report.md", "a.csv"], "2026-11-30T11:00Z", "t2"),
    ],
  },
  b: {
    session_id: "b",
    cursor: { stream: "s", seq: 1 },
    messages: [msg(1, "assistant", ["chart.png"], "2026-11-30T12:00Z")],
  },
};

test("recent-outputs-model ignores mismatched/user entries, dedupes newest, isolates errors, and sorts newest first", async () => {
  const client = {
    async hydrateSession({ session_id }: { session_id: string }) {
      if (session_id === "gone") throw new Error("unknown_session: gone");
      const hit = responses[session_id];
      if (!hit) throw new Error("network timeout");
      return hit;
    },
  };
  const res = await loadRecentOutputsBatch(
    client,
    ["a", "b", "leak", "gone", "flaky"].map(session),
  );
  expect([res.inaccessibleSessions, res.failedSessions]).toEqual([1, 1]);
  expect(
    sortRecentOutputs(res.records).map((r) => [r.name, r.category, r.turnId]),
  ).toEqual([
    ["chart.png", "image", null],
    ["a.csv", "data", "t2"],
    ["report.md", "document", "t2"],
  ]);
});

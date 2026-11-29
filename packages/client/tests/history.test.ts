import { describe, expect, it, vi } from "vitest";
import {
  createHistoryCommands,
  parseRollbackResult,
  parseForkResult,
  parseReviewStartResult,
} from "../src/history.ts";

import { makeCaps } from "./fixtures/caps.ts";
const turnId = "00000000-0000-4000-8000-000000000001";
const capabilities = (methods: string[], features: string[] = []) =>
  makeCaps({ methods, features });
describe("conversation and workspace history contracts", () => {
  it("rejects invalid topic bytes and out-of-range u32 counts before dispatch", async () => {
    const request = vi.fn();
    const commands = createHistoryCommands(
      { request },
      "s1",
      capabilities(["session/fork", "session/rollback"]),
    );
    for (const name of [
      "default",
      "DEFAULT",
      "bad:name",
      "bad/name",
      "bad#name",
      "bad\nname",
      "a".repeat(51),
      "中".repeat(17),
    ]) {
      await expect(commands.fork(name)).rejects.toThrow("Invalid");
    }
    await expect(commands.fork("valid", 0x1_0000_0000)).rejects.toThrow(
      "Invalid",
    );
    await expect(commands.rewind(0x1_0000_0000)).rejects.toThrow("positive");
    expect(request).not.toHaveBeenCalled();
  });
  it("accepts only the owning hydrated thread on rewind", () => {
    const thread = {
      session_id: "s1",
      cursor: { stream: "s1", seq: 1 },
      messages: [],
      threads: [],
      turns: [],
      pending_approvals: [],
      pending_questions: [],
    };
    expect(
      parseRollbackResult({ dropped_turns: 1, thread }, "s1"),
    ).toMatchObject({ dropped_turns: 1, thread: { session_id: "s1" } });
    expect(parseRollbackResult({ dropped_turns: 1, thread }, "s2")).toBeNull();
    expect(parseRollbackResult({ dropped_turns: -1, thread }, "s1")).toBeNull();
  });
  it("uses server-created branch identity and native review identity", () => {
    expect(
      parseForkResult(
        { parent_session_id: "s1", new_session_id: "s2", copied_messages: 4 },
        "s1",
      ),
    ).toMatchObject({ new_session_id: "s2" });
    expect(
      parseForkResult(
        { parent_session_id: "s1", new_session_id: "s1", copied_messages: 4 },
        "s1",
      ),
    ).toBeNull();
    const review = {
      accepted: true,
      session_id: "s1",
      turn_id: turnId,
      workflow: "code_review",
      backend: "native",
      agent_count: 3,
    };
    expect(parseReviewStartResult(review, "s1", turnId)).toEqual(review);
    expect(
      parseReviewStartResult({ ...review, backend: "prompt" }, "s1", turnId),
    ).toBeNull();
  });
});

it("uses the isolated turn review and verifies the destination before reporting a commit", async () => {
  const { bindTurnCommit, TURN_COMMIT_FEATURE } =
    await import("../src/turn-commit.ts");
  const scope = { session_id: "s1", turn_id: turnId };
  const ids = { ...scope, review_id: "r1", branch: "main" };
  const prepare = "session/turn_commit/prepare";
  const apply = "session/turn_commit/apply";
  const request = vi
    .fn()
    .mockResolvedValueOnce({
      ...ids,
      head: "a".repeat(40),
      files: [{ path: "a.txt", patch: "+ok" }],
      suggested_message: "Update a",
    })
    .mockResolvedValueOnce({ ...ids, commit: "b".repeat(40) });
  const commands = bindTurnCommit(
    { request },
    "s1",
    turnId,
    capabilities([prepare, apply], [TURN_COMMIT_FEATURE]),
  )!;
  const review = await commands.prepare();
  if ("commit" in review) throw new Error("expected review");
  expect(request.mock.calls).toEqual([[prepare, scope]]);
  await expect(
    commands.apply(review, "Edited message", "topic"),
  ).rejects.toThrow();
  expect(request.mock.calls[1]).toEqual([
    apply,
    {
      ...scope,
      review_id: "r1",
      message: "Edited message",
      new_branch: "topic",
    },
  ]);
});

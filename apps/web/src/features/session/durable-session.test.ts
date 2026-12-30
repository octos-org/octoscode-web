import { expect, it } from "vitest";
import { DurableSessionProjection } from "./durable-session.ts";
import { delta } from "./session-record-test-fixture.ts";

const session_id = "coding:local:main";
function track(scope = session_id) {
  const projection = new DurableSessionProjection();
  projection.reset(scope);
  function observe(seq: number, cursor: number, topic?: string) {
    const frame = delta(session_id, "turn-1", seq, "hello");
    const params = {
      ...frame.params,
      thread_id: "thread-1",
      cursor: { stream: session_id, seq: cursor },
      ...(topic ? { topic } : {}),
    };
    return projection.observe({ ...frame, params });
  }
  return { projection, observe };
}

it("accepts monotonic envelopes and rejects a replayed duplicate", () => {
  const { projection, observe } = track();
  expect(observe(4, 10).kind).toBe("apply");
  expect(observe(4, 10)).toMatchObject({ kind: "ignore", reason: "duplicate" });
  expect(observe(5, 11).kind).toBe("apply");
  expect(projection.snapshot()).toMatchObject({
    phase: "healthy",
    cursor: { seq: 11 },
  });
});

it("requires recovery after a thread gap", () => {
  const { projection, observe } = track();
  observe(1, 7);
  expect(observe(3, 9)).toMatchObject({
    kind: "recover",
    reason: expect.stringContaining("expected 2"),
  });
  expect(projection.snapshot().phase).toBe("gap");
});

it("keeps topic and session ownership", () => {
  const { observe } = track(session_id + "#review");
  expect(observe(1, 1, "coding")).toMatchObject({
    kind: "ignore",
    reason: "wrong_session",
  });
  expect(observe(1, 1, "review").kind).toBe("apply");
});
it("turns replay_lossy into an explicit recovery request", () => {
  const { projection } = track();
  const params = { session_id, dropped_count: 3 };
  const event = {
    jsonrpc: "2.0" as const,
    method: "protocol/replay_lossy",
    params,
  };
  expect(projection.observe(event).kind).toBe("recover");
  expect(projection.snapshot()).toMatchObject({
    phase: "lossy",
    detail: expect.stringContaining("3 durable events"),
  });
});

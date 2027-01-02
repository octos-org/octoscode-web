import { afterEach, expect, it, vi } from "vitest";
import { CORE_UI_METHODS } from "@octos-org/octospace-client";
import { turnNotification } from "../../test-fixtures/turn-notification.ts";
import { ActiveSessionRuntime } from "./active-session-runtime.ts";
import {
  active,
  hydrate,
  replay,
  PooledClient,
  requireCaps,
  sessionConfig,
} from "./session-record-test-fixture.ts";

const session_id = "session-one";
const hydrated = hydrate(session_id, {
  cursor: { stream: session_id, seq: 12 },
});
const scoped = (id: string) => ({
  jsonrpc: "2.0" as const,
  method: "test/" + id,
  params: { session_id },
});

afterEach(() => vi.useRealTimers());

it("reports the pooled transport retries even without an owned session", async () => {
  vi.useFakeTimers();
  const first = new PooledClient("idle");
  const second = new PooledClient("idle");
  const connected = new PooledClient("idle");
  second.connect = async () => {
    throw new Error("WebSocket handshake failed");
  };
  const clients = [first, second, connected];
  const pool = new ActiveSessionRuntime({
    createClient: () => clients.shift()!,
    validateServerCapabilities: requireCaps,
    validateSessionCapabilities: requireCaps,
    random: () => 0.5,
  });
  await pool.authenticate(sessionConfig(""));
  first.setStatus("disconnected");
  expect(pool.getSnapshot().recovery.reconnectAttempt).toBe(1);
  await vi.advanceTimersByTimeAsync(500);
  expect(pool.getSnapshot()).toMatchObject({
    error: "WebSocket handshake failed",
    recovery: { phase: "reconnecting", reconnectAttempt: 2 },
  });
  await vi.advanceTimersByTimeAsync(1000);
  expect(pool.getSnapshot()).toMatchObject({
    phase: "authenticated",
    error: null,
    recovery: { phase: "idle", reconnectAttempt: 0 },
  });
  expect(pool.getSnapshot().diagnostics.at(-1)?.kind).toBe("recovered");
  pool.disconnect();
});

it("fails closed when reconnect opens a different session id", async () => {
  vi.useFakeTimers();
  const { runtime, candidate, reconnect } = await active(hydrated);
  reconnect.openedFor = () => candidate.openedFor("session-other");
  candidate.setStatus("disconnected");
  await vi.advanceTimersByTimeAsync(500);
  expect(reconnect.calls).toEqual(["connect", "open", "disconnect"]);
  expect(runtime.currentAuthority()?.sessionId).toBe(session_id);
  expect(runtime.getSnapshot()).toMatchObject({
    phase: "reconnect_wait",
    authenticated: true,
    error: expect.stringContaining(
      "session/open returned session-other, expected session-one",
    ),
    session: { sessionId: session_id },
  });
  runtime.disconnect();
});

it("streams text without replacing the connection snapshot", async () => {
  const { runtime, candidate, events } = await active(hydrated);
  const before = runtime.getSnapshot();
  const onChange = vi.fn();
  const unsubscribe = runtime.subscribe(onChange);
  const delta = turnNotification(
    CORE_UI_METHODS.MESSAGE_DELTA,
    session_id,
    "turn",
    { text: "hello" },
  );
  candidate.emit(delta);
  expect(events.map((e) => e.type)).toEqual([
    "raw-notification",
    "notification",
  ]);
  expect(events.at(-1)).toMatchObject({ notification: delta });
  expect(runtime.getSnapshot()).toBe(before);
  expect(onChange).not.toHaveBeenCalled();
  unsubscribe();
  runtime.disconnect();
});

it("rehydrates after lossy replay before delivering more notifications", async () => {
  const { runtime, candidate, events, recovery } = await replay(hydrated, 2);
  candidate.emit(scoped("buffered"));
  const raw = ["raw-notification", "raw-notification"];
  expect(events.map((e) => e.type)).toEqual(raw);
  recovery.resolve(hydrated);
  await vi.waitFor(() => expect(runtime.getSnapshot().phase).toBe("ready"));
  expect(events.map((e) => e.type)).toEqual([
    ...raw,
    "session-hydrate",
    "notification",
    "session-ready",
  ]);
  expect(candidate.hydrates).toEqual([
    {
      session_id,
      include: ["messages", "threads", "turns", "pending_approvals"],
    },
  ]);
  runtime.disconnect();
});

it("fails closed on the 4097th recovery event, even if a late hydrate succeeds", async () => {
  vi.useFakeTimers();
  const { runtime, candidate, events, recovery } = await replay(hydrated, 1);
  for (let index = 0; index < 4097; index++)
    candidate.emit(scoped(String(index)));
  expect(candidate.disconnectCount).toBe(1);
  // Keep the actionable overflow cause visible in the reconnect banner.
  const error = expect.stringContaining("4096");
  const failure = {
    phase: "reconnect_wait",
    error,
    recovery: { phase: "reconnecting", detail: error },
  };
  expect(runtime.getSnapshot()).toMatchObject(failure);
  const count = events.length;
  recovery.resolve(hydrated);
  await vi.advanceTimersByTimeAsync(0);
  expect(events).toHaveLength(count);
  expect(runtime.getSnapshot()).toMatchObject(failure);
  expect(events.map((e) => e.type)).not.toContain("session-ready");
  runtime.disconnect();
});

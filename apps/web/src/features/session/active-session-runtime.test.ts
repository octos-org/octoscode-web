import { afterEach, expect, it, vi } from "vitest";
import {
  CORE_UI_METHODS,
  type SessionHydrateResult,
} from "@octos-org/octoscode-client";
import { turnNotification } from "../../test-fixtures/turn-notification.ts";
import {
  PooledClient,
  deferred,
  hydrate,
  sessionConfig,
  requireCaps,
} from "./session-record-test-fixture.ts";
import {
  ActiveSessionRuntime,
  type ActiveSessionRuntimeEvent,
} from "./active-session-runtime.ts";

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

/** Authenticate with stale session hints, then adopt the confirmed candidate. */
async function active() {
  const reconnect = new PooledClient("idle");
  const candidate = new PooledClient();
  const clients = [new PooledClient("idle"), reconnect];
  const runtime = new ActiveSessionRuntime({
    createClient: () => {
      const client = clients.shift();
      if (!client) throw new Error("unexpected client request");
      return client;
    },
    validateServerCapabilities: requireCaps,
    validateSessionCapabilities: requireCaps,
    random: () => 0.5,
  });
  const events: ActiveSessionRuntimeEvent<PooledClient>[] = [];
  runtime.subscribeEvents((event) => events.push(event));
  const connection = {
    endpoint: " https://octos.example.test ",
    token: " secret ",
  };
  const expected = await runtime.authenticate({
    ...connection,
    sessionId: " stale-session-hint ",
    profileId: " stale-profile ",
    cwd: " /stale/workspace ",
  });
  if (!expected) throw new Error("missing authority");
  const opened = candidate.openedFor(session_id);
  runtime.adoptCandidate({
    expected,
    config: { ...sessionConfig(session_id), ...connection },
    candidate: { client: candidate, opened, hydrated, notifications: [] },
  });
  events.length = 0;
  return { runtime, events, candidate, reconnect };
}

it("fails closed when reconnect opens a different session id", async () => {
  vi.useFakeTimers();
  const { runtime, candidate, reconnect } = await active();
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
  const { runtime, candidate, events } = await active();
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

async function replay(dropped_count: number) {
  const session = await active();
  const recovery = deferred<SessionHydrateResult>();
  session.candidate.hydratedFor = () => recovery.promise;
  session.candidate.emit({
    jsonrpc: "2.0",
    method: CORE_UI_METHODS.REPLAY_LOSSY,
    params: { session_id, dropped_count },
  });
  return { ...session, recovery };
}

it("rehydrates after lossy replay before delivering more notifications", async () => {
  const { runtime, candidate, events, recovery } = await replay(2);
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
  const { runtime, candidate, events, recovery } = await replay(1);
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

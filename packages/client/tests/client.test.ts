import { afterEach, expect, it, vi } from "vitest";
import {
  DEFAULT_UI_FEATURES,
  OctosUiConnectionClosedError,
  OctosUiRequestTimeoutError,
} from "../src/client.ts";
import type { PermissionProfileSetParams } from "../src/types.ts";
import fixture from "./fixtures/ui-protocol-v1.json";
import * as wire from "./fixtures/socket-client.ts";

const {
  scope,
  connectClient,
  slimClient,
  connectSocket,
  reply,
  sentFrames,
  sentFrame,
  receive,
  textInput,
} = wire;
const permissionChange = fixture.permission_profile_set
  .request as PermissionProfileSetParams;
const requestTimeoutMs = 50;

afterEach(() => vi.useRealTimers());

it("never drops the requested network policy on slim servers", async () => {
  const { client, socket, answer } = await slimClient();
  const session_id = "s1";
  for (const update of [
    { mode: "workspace_write", network: "allow" },
    { mode: "danger_full_access", network: "deny" },
    { mode: "read_only", network: "allow" },
    { network: "allow" },
  ] as const) {
    const result = client.setPermissionProfile({ session_id, update });
    await expect(result).rejects.toThrow("permission combination");
  }
  expect(socket.send).not.toHaveBeenCalled();
  const update = { mode: "workspace_write", network: "deny" } as const;
  const pending = client.setPermissionProfile({ session_id, update });
  const frame = answer({ ok: true, profile: "sandbox" });
  expect(frame.params).toEqual({ session_id, profile: "sandbox" });
  await expect(pending).resolves.toMatchObject({
    current: update,
    applied: true,
  });
});

it("distinguishes turning reasoning off from clearing the override", async () => {
  const { client, answer } = await slimClient(["turn.effort_default.v1"]);
  for (const choice of ["high", "none", undefined]) {
    const turn_id = choice ?? "reset";
    const pending = client.startTurn({
      session_id: "s1",
      turn_id,
      input: textInput("How?"),
      ...(choice ? { reasoning_effort: choice } : {}),
    });
    const frame = answer({ session_id: "s1", turn_id: "server-" + turn_id });
    expect(frame.params.effort).toBe(choice ?? "default");
    await pending;
  }
});

it("preserves empty source selection without adding an unnegotiated effort", async () => {
  const { client, answer } = await slimClient();
  const input = "Which survey?";
  const selection = {
    grounding_mode: "strict_sources",
    source_ids: [],
  } as const;
  const pending = client.startTurn({
    ...scope,
    ...selection,
    input: textInput(input),
  });
  const frame = answer({ ...scope, turn_id: "remote" });
  expect(frame.params).not.toHaveProperty("effort");
  expect(frame.params).toMatchObject({ input, ...selection });
  await pending;
});

it("negotiates lifecycle lookup and verifies session, turn and state", async () => {
  expect(DEFAULT_UI_FEATURES).toContain("state.turn_state_get.v1");
  const { client, answer } = await connectClient();
  for (const result of [
    { ...scope, state: "unknown" },
    { ...scope, session_id: "s2", state: "completed" },
    { ...scope, turn_id: "t2", state: "completed" },
    { ...scope, state: "future" },
  ]) {
    const pending = client.getTurnState(scope);
    expect(answer(result)).toMatchObject({
      method: "turn/state/get",
      params: scope,
    });
    if (result.state === "unknown")
      await expect(pending).resolves.toEqual({ ...result, committed_seqs: [] });
    else await expect(pending).rejects.toThrow("returned an invalid result");
  }
});

it.each([
  ["opening", 1013, "try later"],
  ["connected", 1008, "auth_expired"],
] as const)(
  "includes the %s socket's close frame in the rejected operation",
  async (phase, code, reason) => {
    const socket = wire.createSocket();
    const client = wire.clientOver([socket]);
    const opening = phase === "opening";
    if (!opening) await connectSocket(client, socket);
    const pending = opening
      ? client.connect()
      : client.resolveLaunch({ cwd: "/workspace/a" });
    socket.onclose?.({ code, reason } as CloseEvent);
    await expect(pending).rejects.toBeInstanceOf(OctosUiConnectionClosedError);
    await expect(pending).rejects.toMatchObject({
      name: "OctosUiConnectionClosedError",
      message: "Octos UI Protocol connection closed",
      code,
      closeReason: reason,
    });
    expect(client.status).toBe(opening ? "error" : "disconnected");
  },
);

it("bounds a silent handshake and ignores late callbacks after retry", async () => {
  vi.useFakeTimers();
  const { previous, socket, client } = wire.socketPair({
    connectTimeoutMs: 100,
  });
  const errors = vi.fn();
  client.subscribeErrors(errors);
  const first = expect(client.connect()).rejects.toThrow(
    "Connection timed out",
  );
  await vi.advanceTimersByTimeAsync(100);
  await first;
  expect(client.status).toBe("error");
  expect(previous.close).toHaveBeenCalledOnce();
  await connectSocket(client, socket);
  previous.onopen?.({} as Event);
  previous.onerror?.({} as Event);
  previous.onclose?.({} as CloseEvent);
  await vi.advanceTimersByTimeAsync(200);
  expect(client.status).toBe("connected");
  expect(errors).toHaveBeenCalledOnce();
  expect(socket.close).not.toHaveBeenCalled();
});

// One guard for the family (T-0588 C6): a replaced socket's late callback
// of ANY kind must never reach the live client — not as an error, not as
// a notification, not as a resolution. Each event variant below replays
// the same reconnect and asserts the same isolation, then the live socket
// still resolves the pending request.
it.each(["open", "close", "error", "message"])(
  "ignores a replaced socket's late %s callback",
  async (event) => {
    const { previous, socket, client } = wire.socketPair();
    const errors = vi.fn();
    const notifications = vi.fn();
    client.subscribeErrors(errors);
    client.subscribeNotifications(notifications);
    await connectSocket(client, previous);
    client.disconnect();
    await connectSocket(client, socket);
    const pending = client.startTurn({ ...scope, input: [] });
    const settled = vi.fn();
    void pending.then(settled, settled);
    const { id } = sentFrame(socket, 0);
    if (event === "message") {
      receive(previous, {
        jsonrpc: "2.0",
        method: "old/notification",
        params: {},
      });
      reply(previous, id, { stale: true });
    } else if (event === "close") previous.onclose?.({} as CloseEvent);
    else if (event === "error") previous.onerror?.({} as Event);
    else previous.onopen?.({} as Event);
    await Promise.resolve();
    await Promise.resolve();
    expect(client.status).toBe("connected");
    for (const handler of [errors, notifications, settled])
      expect(handler).not.toHaveBeenCalled();
    reply(socket, id, { current: true });
    await expect(pending).resolves.toEqual({ current: true });
  },
);

// A cancelled socket can open before the replacement or close after it.
// Neither callback may publish a connection state for the old socket (C6).
it.each(["open", "close"])(
  "isolates cancelled connections on late %s",
  async (event) => {
    const { previous, socket, client } = wire.socketPair();
    const opening = event === "open";
    const reason = opening ? "connection replaced" : "connection closed";
    const rejected = expect(client.connect()).rejects.toThrow(reason);
    client.disconnect();
    const second = client.connect();
    if (opening) {
      previous.onopen?.({} as Event);
      await rejected;
      expect(client.status).toBe("connecting");
    }
    wire.openSocket(socket);
    await second;
    if (!opening) {
      previous.onclose?.({} as CloseEvent);
      await rejected;
    }
    expect(client.status).toBe("connected");
  },
);

it("rejects malformed typed results instead of leaking unchecked JSON", async () => {
  const { socket, client } = await connectClient();

  const pending = [
    client.openSession({ session_id: "s1" }),
    client.respondApproval({
      session_id: "s1",
      approval_id: "a1",
      decision: "approve",
    }),
    client.respondUserQuestion({
      session_id: "s1",
      question_id: "q1",
      answers: [],
    }),
    client.getLlmCatalog(),
    client.listTasks({ session_id: "s1" }),
    client.readSessionStatus("s1"),
    client.hydrateSession({ session_id: "s1" }),
    client.listSessions(fixture.session_list.request),
    client.listSessionFiles(fixture.session_files_list.request),
    client.listConfigCapabilities(),
    client.resolveLaunch(fixture.launch_resolve.request),
  ];
  const frames = sentFrames(socket);
  // Lazy result decoding must not defer request dispatch to a later turn.
  expect(frames).toHaveLength(pending.length);
  for (const frame of frames) {
    reply(socket, frame.id, {});
  }

  // Decoders can finish out of order. Observe all rejections together.
  for (const result of await Promise.allSettled(pending)) {
    expect(result.status).toBe("rejected");
    if (result.status === "rejected") {
      expect(result.reason).toBeInstanceOf(Error);
      expect(result.reason.message).toContain("returned an invalid result");
    }
  }
});

it("validates lazily loaded task and model results before resolving callers", async () => {
  const { socket, client } = await connectClient();

  const tasks = client.listTasks({ session_id: "s1" });
  const catalog = client.getLlmCatalog();
  const frames = sentFrames(socket);
  expect(frames.map(({ method }) => method)).toEqual([
    "task/list",
    "profile/llm/catalog",
  ]);
  reply(socket, frames[0]?.id, fixture.task_list.result);
  reply(socket, frames[1]?.id, {
    providers: [{ provider: "openai", default_models: ["gpt-x"] }],
  });

  await expect(tasks).resolves.toEqual(fixture.task_list.result);
  const endpoint = { id: "openai", label: "openai", base_url: "" };
  await expect(catalog).resolves.toEqual({
    families: [
      {
        id: "openai",
        default_base_url: "",
        env: "OPENAI_API_KEY",
        models: [
          { id: "gpt-x", endpoints: [{ ...endpoint, api_type: "openai" }] },
        ],
      },
    ],
  });
});

it("preserves protocol errors and rejects pending work on disconnect", async () => {
  const { client, socket, latest } = await connectClient();
  const failed = client.startTurn({ ...scope, input: [] });
  const error = { code: -32000, message: "rejected", data: { safe: true } };
  receive(socket, { jsonrpc: "2.0", id: latest().id, error });
  await expect(failed).rejects.toMatchObject({
    name: "OctosUiProtocolError",
    ...error,
  });
  const interrupted = client.interruptTurn(scope.session_id, scope.turn_id);
  client.disconnect();
  await expect(interrupted).rejects.toThrow("disconnected");
});

it("rejects non-text frames and a second live connection", async () => {
  const { client, socket, errors } = await connectClient();
  await expect(client.connect()).rejects.toThrow("already connected");
  socket.onmessage?.({ data: new ArrayBuffer(1) } as MessageEvent);
  expect(errors.mock.lastCall?.[0].message).toContain("non-text frame");
});

async function expire(pending: Promise<unknown>) {
  const timedOut = expect(pending).rejects.toThrow(OctosUiRequestTimeoutError);
  await vi.advanceTimersByTimeAsync(requestTimeoutMs);
  await timedOut;
}

it("quarantines late responses after a request timeout", async () => {
  vi.useFakeTimers();
  const { client, errors, answer } = await connectClient({ requestTimeoutMs });
  const pending = client.startTurn({ ...scope, input: [] });
  await expire(pending);
  await expect(pending).rejects.toMatchObject({
    message: "turn/start timed out",
    method: "turn/start",
  });
  answer({ ok: true });
  expect(errors).not.toHaveBeenCalled();
});

it("preserves a timed-out slim turn's alias through events and a late reply", async () => {
  vi.useFakeTimers();
  const { client, errors, notifications, answer, notify } = await slimClient(
    [],
    { requestTimeoutMs },
  );
  const local = { session_id: "s1", turn_id: "client-uuid-1" };
  const server = { session_id: "s1", turn_id: "trn_server_1" };
  // Notifications arrive after the local start request timed out.
  await expire(client.startTurn({ ...local, input: textInput("Briefing") }));
  const emit = (seq: number, method: string, id = server.turn_id) =>
    notify(method, wire.turnEvent("s1", id, seq, method));
  emit(1, "turn/started");
  emit(2, "turn/completed");
  // A late RPC reply must be quarantined silently.
  answer(server);
  expect(errors).not.toHaveBeenCalled();
  expect(notifications.mock.calls.map(([event]) => event.params)).toMatchObject(
    [local, local],
  );

  // A later foreign turn on the same session cannot inherit this alias.
  emit(3, "turn/started", "trn_foreign");
  expect(notifications.mock.lastCall?.[0].params).toMatchObject({
    ...local,
    turn_id: "trn_foreign",
  });
});

it.each([false, true])(
  "recovers interrupt identity after timeout (late start reply: %s)",
  async (late) => {
    vi.useFakeTimers();
    const { client, socket, latest, answer } = await slimClient([], {
      requestTimeoutMs,
    });
    const local = { session_id: "s2", turn_id: "client-uuid-2" };
    const { session_id, turn_id } = local;
    const running = (id: string) => ({
      session_id,
      running: true,
      active_turn_id: id,
    });
    await expire(
      client.startTurn({ ...local, input: textInput("Slow start") }),
    );
    const start = latest();

    // A different session is invalid. An idle snapshot means unknown, never completed.
    const mismatch = client.getTurnState(local);
    answer({ ...running("trn_other"), session_id: "other" });
    await expect(mismatch).rejects.toThrow("returned an invalid result");
    const idle = client.getTurnState(local);
    answer(
      late
        ? { session_id, running: false }
        : { session_id, running: false, active_turn_id: null },
    );
    await expect(idle).resolves.toMatchObject({ ...local, state: "unknown" });

    // A running snapshot can bind the alias. A late start reply takes precedence
    // over a stale snapshot that names a different server turn.
    const current = client.getTurnState(local);
    const remote = {
      session_id,
      turn_id: late ? "trn_actual" : "trn_server_2",
    };
    if (late) reply(socket, start.id, remote);
    answer(running(late ? "trn_previous" : remote.turn_id));
    await expect(current).resolves.toMatchObject({
      ...local,
      state: late ? "unknown" : "active",
    });

    // Interrupt must translate the client id to the bound server turn.
    const interrupt = client.interruptTurn(session_id, turn_id);
    expect(answer({ ok: true }).params).toEqual(remote);
    await interrupt;
  },
);

it("gives model probes a longer deadline than ordinary requests", async () => {
  vi.useFakeTimers();
  const { client, socket, answer, latest } = await connectClient({
    requestTimeoutMs,
  });
  const route = {
    route_id: "llm_1",
    label: "",
    base_url: "",
    api_key_env: "",
    api_type: "",
  };
  const selection = { family_id: "openai", model_id: "gpt-x", route };
  const probe = client.testLlmProfile({ profile_id: "coding", selection });
  const settled = vi.fn();
  const rejection = expect(probe).rejects.toThrow(OctosUiRequestTimeoutError);
  void probe.then(settled, settled);
  // The saved route is read first, under the ordinary timeout.
  const sent = (n: number) =>
    vi.waitFor(() => expect(socket.send).toHaveBeenCalledTimes(n), {
      interval: 1,
    });
  await sent(1);
  answer({ routes: [] });
  await sent(2);
  expect(latest().method).toBe("profile/llm/test");

  // A slow provider must not trip the ordinary request timeout.
  await vi.advanceTimersByTimeAsync(requestTimeoutMs);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(120000);
  await rejection;
});

it("dispatches session open immediately and delivers notifications while its response is decoded", async () => {
  const { socket, client, notifications, notify } = await connectClient();
  const opened = client.openSession({ session_id: "s1" });
  expect(socket.send).toHaveBeenCalledTimes(1);
  const frame = sentFrame(socket, 0);
  expect(frame.method).toBe("session/open");
  const result = {
    opened: {
      session_id: "s1",
      capabilities: fixture.config_capabilities_list.result.capabilities,
    },
  };
  reply(socket, frame.id, result);
  const notification = notify("progress/updated", {
    session_id: "s1",
    metadata: { kind: "status" },
  });
  expect(notifications).toHaveBeenCalledWith(notification);
  await expect(opened).resolves.toEqual(result);
  client.disconnect();
});

it("dispatches a cold-decoded mutation immediately and never replays it onto a replacement socket", async () => {
  const { previous: oldSocket, socket: newSocket, client } = wire.socketPair();
  await connectSocket(client, oldSocket);

  const mutation = client.setPermissionProfile(permissionChange);
  // An import may defer receipt decoding, never the authority-sensitive send.
  expect(oldSocket.send).toHaveBeenCalledTimes(1);
  const rejected = expect(mutation).rejects.toThrow();
  client.disconnect();
  await connectSocket(client, newSocket);
  await rejected;
  expect(newSocket.send).not.toHaveBeenCalled();
  client.disconnect();
});

it("emits and validates authoritative product requests", async () => {
  const { socket, client } = await connectClient();

  const workspaceDiff = {
    session_id: fixture.diff_preview_get.request.session_id,
    profile_id: "coding",
  };
  const pending = [
    client.listPermissionProfiles(fixture.permission_profile_list.request),
    client.setPermissionProfile(permissionChange),
    client.getDiffPreview(fixture.diff_preview_get.request),
    client.getWorkspaceDiff(workspaceDiff),
    client.listSessions(fixture.session_list.request),
    client.listSessionFiles(fixture.session_files_list.request),
    client.deleteSession(fixture.session_delete.request),
    client.listConfigCapabilities(),
    client.resolveLaunch(fixture.launch_resolve.request),
  ];
  // Each recorded response is paired with the method and input that owns it.
  const exchanges = [
    ["permission/profile/list", fixture.permission_profile_list],
    ["permission/profile/set", fixture.permission_profile_set],
    ["diff/preview/get", fixture.diff_preview_get],
    [
      "diff/workspace/get",
      { request: workspaceDiff, result: fixture.diff_preview_get.result },
    ],
    ["session/list", fixture.session_list],
    ["session/files.list", fixture.session_files_list],
    ["session/delete", fixture.session_delete],
    [
      "config/capabilities/list",
      { request: {}, ...fixture.config_capabilities_list },
    ],
    [
      "launch/resolve",
      {
        request: fixture.launch_resolve.request,
        result: fixture.launch_resolve.results.resume,
      },
    ],
  ] as const;
  const frames = sentFrames(socket);
  expect(frames).toHaveLength(exchanges.length);
  for (const [index, [method, { request, result }]] of exchanges.entries()) {
    const frame = frames[index]!;
    expect(frame).toMatchObject({ method, params: request });
    reply(socket, frame.id, result);
  }
  await expect(Promise.all(pending)).resolves.toHaveLength(9);
});

it("renames a session with session/title.set and validates the echo", async () => {
  const { socket, client } = await connectClient();

  const rename = { session_id: "coding:api:web-1", title: "第44周周报" };
  const renamed = client.setSessionTitle({ ...rename });
  const other = "coding:api:web-2";
  const malformed = client.setSessionTitle({ session_id: other, title: "x" });
  const frames = sentFrames(socket);
  expect(frames).toMatchObject([
    { method: "session/title.set", params: rename },
    { method: "session/title.set" },
  ]);
  reply(socket, frames[0]!.id, { ...rename });
  reply(socket, frames[1]!.id, { session_id: other });
  await expect(renamed).resolves.toEqual(rename);
  await expect(malformed).rejects.toThrow();
  client.disconnect();
});

it("adds a model to its Octos 3.0 route and makes it the default", async () => {
  const { socket, client } = await connectClient();
  const base_url = "https://api.z.ai/api/paas/v4";
  const route = {
    route_id: "llm_1",
    label: "Z",
    base_url,
    api_key_env: "",
    api_type: "",
  };
  const saved = {
    id: "llm_1",
    provider: "zai",
    label: "Z",
    base_url,
    has_api_key: true,
    models: ["glm-5.2"],
    is_default: true,
  };
  const save = client.upsertLlmProfile({
    profile_id: "coding",
    api_key: "key",
    selection: { family_id: "zai", model_id: "glm-5.3", route },
  });
  for (const [index, result] of [
    { routes: [saved], default_model: "glm-5.2" },
    { route: saved },
    { profile: {} },
  ].entries()) {
    await vi.waitFor(() =>
      expect(socket.send).toHaveBeenCalledTimes(index + 1),
    );
    reply(socket, sentFrame(socket, index).id, result);
  }

  await expect(save).resolves.toEqual({
    profile_id: "coding",
    applied: true,
  });
  const scope = { profile_id: "coding" };
  const models = ["glm-5.2", "glm-5.3"];
  const { has_api_key: _, ...upsert } = { ...saved, ...scope, models };
  expect(
    sentFrames(socket).map(({ method, params }) => [method, params]),
  ).toEqual([
    ["profile/llm/list", scope],
    ["profile/llm/upsert", { ...upsert, api_key: "key" }],
    ["profile/llm/select", { ...scope, model: "glm-5.3", route_id: saved.id }],
  ]);
});

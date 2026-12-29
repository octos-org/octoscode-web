import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_UI_FEATURES,
  OctosUiConnectionClosedError,
  OctosUiRequestTimeoutError,
} from "../src/client.ts";
import { type PermissionProfileSetParams } from "../src/types.ts";
import { UI_PROTOCOL_V2 } from "../src/contract.ts";
import { makeCaps } from "./fixtures/caps.ts";
import fixture from "./fixtures/ui-protocol-v1.json";
import {
  clientOver,
  connectClient,
  createSocket,
  sentFrame,
  reply,
  receive,
  sentFrames,
  connectSocket,
  openSocket,
} from "./fixtures/socket-client.ts";

describe("OctosUiClient", () => {
  it("never sends a slim permission change that drops the requested network policy", async () => {
    const { socket, client } = await connectClient();
    client.seedCapabilities({ ...makeCaps(), version: UI_PROTOCOL_V2 });
    for (const update of [
      { mode: "workspace_write", network: "allow" },
      { mode: "danger_full_access", network: "deny" },
      { mode: "read_only", network: "allow" },
      { network: "allow" },
    ] as const) {
      await expect(
        client.setPermissionProfile({ session_id: "s1", update }),
      ).rejects.toThrow("permission combination");
    }
    expect(socket.send).not.toHaveBeenCalled();

    const pending = client.setPermissionProfile({
      session_id: "s1",
      update: { mode: "workspace_write", network: "deny" },
    });
    const frame = sentFrame(socket, -1);
    expect(frame.params).toEqual({ session_id: "s1", profile: "sandbox" });
    reply(socket, frame.id, { ok: true, profile: "sandbox" });
    await expect(pending).resolves.toMatchObject({
      current: { mode: "workspace_write", network: "deny" },
      applied: true,
    });
    client.disconnect();
  });

  it("distinguishes turning reasoning off from clearing an effort override on v2", async () => {
    const { socket, client } = await connectClient();
    client.seedCapabilities({
      ...makeCaps({ features: ["turn.effort_default.v1"] }),
      version: UI_PROTOCOL_V2,
    });
    for (const choice of ["high", "none", undefined]) {
      const pending = client.startTurn({
        session_id: "s1",
        turn_id: choice ?? "reset",
        input: [{ kind: "text", text: "How?" }],
        ...(choice ? { reasoning_effort: choice } : {}),
      });
      const frame = sentFrame(socket, -1);
      expect(frame.params).toMatchObject({ effort: choice ?? "default" });
      reply(socket, frame.id, { session_id: "s1", turn_id: frame.id });
      await pending;
    }
    client.disconnect();
  });

  it("preserves an explicit empty Notebook selection on the v2 wire", async () => {
    const { socket, client } = await connectClient();
    client.seedCapabilities({ ...makeCaps(), version: UI_PROTOCOL_V2 });
    const pending = client.startTurn({
      session_id: "s1",
      turn_id: "t1",
      input: [{ kind: "text", text: "Which survey?" }],
      grounding_mode: "strict_sources",
      source_ids: [],
    });
    const frame = sentFrame(socket, -1);
    expect(frame.params).not.toHaveProperty("effort");
    expect(frame.params).toMatchObject({
      input: "Which survey?",
      grounding_mode: "strict_sources",
      source_ids: [],
    });
    reply(socket, frame.id, { session_id: "s1", turn_id: "remote" });
    await pending;
    client.disconnect();
  });

  it("negotiates lifecycle lookup and verifies the exact requested turn scope", async () => {
    expect(DEFAULT_UI_FEATURES).toContain("state.turn_state_get.v1");
    const { socket, client } = await connectClient();
    for (const result of [
      { session_id: "s1", turn_id: "t1", state: "unknown" },
      { session_id: "s2", turn_id: "t1", state: "completed" },
      { session_id: "s1", turn_id: "t2", state: "completed" },
      { session_id: "s1", turn_id: "t1", state: "future" },
    ]) {
      const pending = client.getTurnState({ session_id: "s1", turn_id: "t1" });
      const frame = sentFrame(socket, -1);
      expect(frame).toMatchObject({
        method: "turn/state/get",
        params: { session_id: "s1", turn_id: "t1" },
      });
      reply(socket, frame.id, result);
      if (result.state === "unknown")
        await expect(pending).resolves.toEqual({
          ...result,
          committed_seqs: [],
        });
      else await expect(pending).rejects.toThrow("returned an invalid result");
    }
    client.disconnect();
  });

  it("rejects connect when the socket closes before opening, carrying the close frame", async () => {
    const socket = createSocket();
    const client = clientOver([socket]);

    const connecting = client.connect();
    socket.onclose?.({ code: 1013, reason: "try later" } as CloseEvent);

    await expect(connecting).rejects.toMatchObject({
      name: "OctosUiConnectionClosedError",
      message: "Octos UI Protocol connection closed",
      code: 1013,
      closeReason: "try later",
    });
    expect(client.status).toBe("error");
  });

  it("rejects pending requests with the close frame of an open socket", async () => {
    const { socket, client } = await connectClient();

    const pending = client.resolveLaunch({ cwd: "/workspace/a" });
    socket.onclose?.({ code: 1008, reason: "auth_expired" } as CloseEvent);

    const error = await pending.catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(OctosUiConnectionClosedError);
    expect(error).toMatchObject({ code: 1008, closeReason: "auth_expired" });
    expect(client.status).toBe("disconnected");
  });

  it("bounds a silent handshake and ignores its late callbacks after retry", async () => {
    vi.useFakeTimers();
    try {
      const oldSocket = createSocket();
      const socket = createSocket();
      const client = clientOver([oldSocket, socket], { connectTimeoutMs: 100 });
      const errors = vi.fn();
      client.subscribeErrors(errors);
      const first = expect(client.connect()).rejects.toThrow(
        "Connection timed out",
      );
      await vi.advanceTimersByTimeAsync(100);
      await first;
      expect(client.status).toBe("error");
      expect(oldSocket.close).toHaveBeenCalledOnce();
      await connectSocket(client, socket);
      oldSocket.onopen?.({} as Event);
      oldSocket.onerror?.({} as Event);
      oldSocket.onclose?.({} as CloseEvent);
      await vi.advanceTimersByTimeAsync(200);
      expect(client.status).toBe("connected");
      expect(errors).toHaveBeenCalledOnce();
      expect(socket.close).not.toHaveBeenCalled();
      client.disconnect();
    } finally {
      vi.useRealTimers();
    }
  });

  // One guard for the family (T-0588 C6): a replaced socket's late callback
  // of ANY kind must never reach the live client — not as an error, not as
  // a notification, not as a resolution. Each event variant below replays
  // the same reconnect and asserts the same isolation, then the live socket
  // still resolves the pending request.
  it("ignores every late callback of a replaced socket", async () => {
    for (const event of ["open", "close", "error", "message"] as const) {
      const oldSocket = createSocket();
      const socket = createSocket();
      const client = clientOver([oldSocket, socket]);
      const errors = vi.fn();
      const notifications = vi.fn();
      client.subscribeErrors(errors);
      client.subscribeNotifications(notifications);
      await connectSocket(client, oldSocket);
      client.disconnect();
      await connectSocket(client, socket);
      const pending = client.startTurn({
        session_id: "s",
        turn_id: "t",
        input: [],
      });
      const outcome = pending.then(
        (value) => ({ value }),
        (error: unknown) => ({ error }),
      );
      const settled = vi.fn();
      void outcome.then(settled);
      const frame = sentFrame(socket, 0);
      if (event === "message") {
        receive(oldSocket, {
          jsonrpc: "2.0",
          method: "old/notification",
          params: {},
        });
        reply(oldSocket, frame.id, { stale: true });
      } else if (event === "close") oldSocket.onclose?.({} as CloseEvent);
      else if (event === "error") oldSocket.onerror?.({} as Event);
      else oldSocket.onopen?.({} as Event);
      await Promise.resolve();
      await Promise.resolve();

      expect(client.status).toBe("connected");
      expect(errors).not.toHaveBeenCalled();
      expect(notifications).not.toHaveBeenCalled();
      expect(settled).not.toHaveBeenCalled();
      reply(socket, frame.id, { current: true });
      await expect(outcome).resolves.toEqual({ value: { current: true } });
      client.disconnect();
    }
  });

  // A cancelled socket opening ahead of its replacement must not publish
  // connected — the same late-callback isolation as above, asserted on the
  // open event with the connect promise still pending (C6 fold).
  it("does not publish connected when a cancelled socket opens ahead of its replacement", async () => {
    const oldSocket = createSocket();
    const socket = createSocket();
    const client = clientOver([oldSocket, socket]);
    const first = client.connect();
    const rejected = expect(first).rejects.toThrow("connection replaced");
    client.disconnect();
    const second = client.connect();

    oldSocket.onopen?.({} as Event);

    await rejected;
    expect(client.status).toBe("connecting");
    openSocket(socket);
    await second;
    expect(client.status).toBe("connected");
    client.disconnect();
  });

  it("rejects a cancelled connection without poisoning its replacement when the old socket closes", async () => {
    const oldSocket = createSocket();
    const socket = createSocket();
    const client = clientOver([oldSocket, socket]);
    const first = client.connect();
    const rejected = expect(first).rejects.toThrow("connection closed");
    client.disconnect();
    await connectSocket(client, socket);

    oldSocket.onclose?.({} as CloseEvent);

    await rejected;
    expect(client.status).toBe("connected");
    client.disconnect();
  });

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

    const results = await Promise.allSettled(pending);
    expect(results.every(({ status }) => status === "rejected")).toBe(true);
    for (const result of results) {
      if (result.status === "rejected") {
        expect(result.reason).toBeInstanceOf(Error);
        expect(String(result.reason)).toContain("returned an invalid result");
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

  it("preserves JSON-RPC failures and rejects pending work on disconnect", async () => {
    const { socket, client } = await connectClient();

    const failed = client.startTurn({
      session_id: "s1",
      turn_id: "t1",
      input: [],
    });
    const failureFrame = sentFrame(socket, 0);
    receive(socket, {
      jsonrpc: "2.0",
      id: failureFrame.id,
      error: { code: -32000, message: "rejected", data: { safe: true } },
    });
    await expect(failed).rejects.toMatchObject({
      name: "OctosUiProtocolError",
      code: -32000,
      message: "rejected",
      data: { safe: true },
    });

    const interrupted = client.interruptTurn("s1", "t1");
    client.disconnect();
    await expect(interrupted).rejects.toThrow("disconnected");
  });

  it("rejects non-text frames and a second live connection", async () => {
    const { client, socket } = await connectClient();
    const errors: Error[] = [];
    client.subscribeErrors((error) => errors.push(error));

    await expect(client.connect()).rejects.toThrow("already connected");
    socket.onmessage?.({ data: new ArrayBuffer(1) } as MessageEvent);
    expect(errors.at(-1)?.message).toContain("non-text frame");
  });

  it("quarantines late responses after a request timeout", async () => {
    vi.useFakeTimers();
    try {
      const { client, socket } = await connectClient({ requestTimeoutMs: 50 });
      const errors: Error[] = [];
      client.subscribeErrors((error) => errors.push(error));

      const pending = client.startTurn({
        session_id: "s1",
        turn_id: "t1",
        input: [],
      });
      const frame = sentFrame(socket, 0);
      const rejection = expect(pending).rejects.toThrow(
        OctosUiRequestTimeoutError,
      );
      await vi.advanceTimersByTimeAsync(50);
      await rejection;
      await expect(pending).rejects.toMatchObject({
        message: "turn/start timed out",
        method: "turn/start",
      });

      reply(socket, frame.id, { ok: true });
      expect(errors).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("preserves slim v2 turn_id aliasing when turn/start times out locally and events or late replies arrive", async () => {
    vi.useFakeTimers();
    try {
      const { client, socket } = await connectClient({ requestTimeoutMs: 50 });
      client.seedCapabilities({ ...makeCaps(), version: UI_PROTOCOL_V2 });
      const errors: Error[] = [];
      const notifications: Array<{ method: string; params?: unknown }> = [];
      client.subscribeErrors((error) => errors.push(error));
      client.subscribeNotifications((event) => notifications.push(event));

      // Case 1: turn/start times out locally, then server emits events with trn_* id.
      const pending1 = client.startTurn({
        session_id: "s1",
        turn_id: "client-uuid-1",
        input: [{ kind: "text", text: "Briefing" }],
      });
      const frame1 = sentFrame(socket, 0);
      const rejection1 = expect(pending1).rejects.toThrow(
        OctosUiRequestTimeoutError,
      );
      await vi.advanceTimersByTimeAsync(50);
      await rejection1;

      receive(socket, {
        jsonrpc: "2.0",
        method: "turn/started",
        params: {
          session_id: "s1",
          turn_id: "trn_server_1",
          event_seq: 1,
          event_type: "turn/started",
          payload: {},
        },
      });
      receive(socket, {
        jsonrpc: "2.0",
        method: "turn/completed",
        params: {
          session_id: "s1",
          turn_id: "trn_server_1",
          event_seq: 2,
          event_type: "turn/completed",
          payload: {},
        },
      });
      // Late RPC reply after notifications must be quarantined silently.
      reply(socket, frame1.id, { session_id: "s1", turn_id: "trn_server_1" });
      expect(errors).toEqual([]);
      expect(notifications.map((n) => n.params)).toEqual([
        expect.objectContaining({ session_id: "s1", turn_id: "client-uuid-1" }),
        expect.objectContaining({ session_id: "s1", turn_id: "client-uuid-1" }),
      ]);

      // A later foreign turn on s1 must NOT inherit the already-bound alias.
      receive(socket, {
        jsonrpc: "2.0",
        method: "turn/started",
        params: {
          session_id: "s1",
          turn_id: "trn_foreign",
          event_seq: 3,
          event_type: "turn/started",
          payload: {},
        },
      });
      expect(notifications.at(-1)?.params).toMatchObject({
        session_id: "s1",
        turn_id: "trn_foreign",
      });

      // Case 2: turn/start times out; getTurnState sees idle -> "unknown" (not "completed"),
      // then sees running with trn_server_2 -> binds alias and reports "active".
      const pending2 = client.startTurn({
        session_id: "s2",
        turn_id: "client-uuid-2",
        input: [{ kind: "text", text: "Slow start" }],
      });
      const rejection2 = expect(pending2).rejects.toThrow(
        OctosUiRequestTimeoutError,
      );
      await vi.advanceTimersByTimeAsync(50);
      await rejection2;

      const checkIdle = client.getTurnState({
        session_id: "s2",
        turn_id: "client-uuid-2",
      });
      reply(socket, sentFrame(socket, -1).id, {
        session_id: "s2",
        running: false,
        active_turn_id: null,
      });
      await expect(checkIdle).resolves.toMatchObject({
        session_id: "s2",
        turn_id: "client-uuid-2",
        state: "unknown",
      });

      const checkRunning = client.getTurnState({
        session_id: "s2",
        turn_id: "client-uuid-2",
      });
      reply(socket, sentFrame(socket, -1).id, {
        session_id: "s2",
        running: true,
        active_turn_id: "trn_server_2",
      });
      await expect(checkRunning).resolves.toMatchObject({
        session_id: "s2",
        turn_id: "client-uuid-2",
        state: "active",
      });

      // Interrupt now translates client-uuid-2 -> trn_server_2 on the wire.
      const interrupt = client.interruptTurn("s2", "client-uuid-2");
      const interruptFrame = sentFrame(socket, -1);
      expect(interruptFrame.params).toEqual({
        session_id: "s2",
        turn_id: "trn_server_2",
      });
      reply(socket, interruptFrame.id, { ok: true });
      await interrupt;

      client.disconnect();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the actual start reply when recovery sees a stale or unrelated snapshot", async () => {
    vi.useFakeTimers();
    try {
      const { client, socket } = await connectClient({ requestTimeoutMs: 50 });
      client.seedCapabilities({ ...makeCaps(), version: UI_PROTOCOL_V2 });
      const turn = { session_id: "s1", turn_id: "client-id" };
      const start = client.startTurn({
        ...turn,
        input: [{ kind: "text", text: "Prepare the report" }],
      });
      const startFrame = sentFrame(socket, -1);
      const timedOut = expect(start).rejects.toThrow(
        OctosUiRequestTimeoutError,
      );
      await vi.advanceTimersByTimeAsync(50);
      await timedOut;

      const mismatch = client.getTurnState(turn);
      reply(socket, sentFrame(socket, -1).id, {
        session_id: "other",
        running: true,
        active_turn_id: "trn_other",
      });
      await expect(mismatch).rejects.toThrow("returned an invalid result");

      const idle = client.getTurnState(turn);
      reply(socket, sentFrame(socket, -1).id, {
        session_id: "s1",
        running: false,
      });
      await expect(idle).resolves.toMatchObject({ ...turn, state: "unknown" });

      const pending = client.getTurnState(turn);
      reply(socket, startFrame.id, { session_id: "s1", turn_id: "trn_actual" });
      reply(socket, sentFrame(socket, -1).id, {
        session_id: "s1",
        running: true,
        active_turn_id: "trn_previous",
      });
      await expect(pending).resolves.toMatchObject({
        ...turn,
        state: "unknown",
      });

      const interrupt = client.interruptTurn("s1", "client-id");
      const frame = sentFrame(socket, -1);
      expect(frame.params).toEqual({ session_id: "s1", turn_id: "trn_actual" });
      reply(socket, frame.id, { ok: true });
      await interrupt;
      client.disconnect();
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives LLM probe requests a longer timeout than the default", async () => {
    vi.useFakeTimers();
    try {
      const { client, socket } = await connectClient({ requestTimeoutMs: 50 });
      const route = {
        route_id: "llm_1",
        label: "",
        base_url: "",
        api_key_env: "",
        api_type: "",
      };
      const probe = client.testLlmProfile({
        profile_id: "coding",
        selection: { family_id: "openai", model_id: "gpt-x", route },
      });
      let settled = false;
      const rejection = expect(probe).rejects.toThrow(
        OctosUiRequestTimeoutError,
      );
      void probe.catch(() => (settled = true));
      // The saved route is read first, under the ordinary timeout.
      await vi.waitFor(() => expect(socket.send).toHaveBeenCalledTimes(1), {
        interval: 1,
      });
      reply(socket, sentFrame(socket, 0).id, { routes: [] });
      await vi.waitFor(() => expect(socket.send).toHaveBeenCalledTimes(2), {
        interval: 1,
      });
      expect(sentFrame(socket, 1).method).toBe("profile/llm/test");

      // A slow provider must not trip the ordinary request timeout.
      await vi.advanceTimersByTimeAsync(50);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(120_000);
      await rejection;
    } finally {
      vi.useRealTimers();
    }
  });

  it("dispatches session open immediately and delivers notifications while its response is decoded", async () => {
    const { socket, client } = await connectClient();
    const notifications = vi.fn();
    client.subscribeNotifications(notifications);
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
    const notification = {
      jsonrpc: "2.0",
      method: "progress/updated",
      params: { session_id: "s1", metadata: { kind: "status" } },
    };
    receive(socket, notification);
    expect(notifications).toHaveBeenCalledWith(notification);
    await expect(opened).resolves.toEqual(result);
    client.disconnect();
  });

  it("dispatches a cold-decoded mutation immediately and never replays it onto a replacement socket", async () => {
    const oldSocket = createSocket();
    const newSocket = createSocket();
    const client = clientOver([oldSocket, newSocket]);
    await connectSocket(client, oldSocket);

    const mutation = client.setPermissionProfile(
      fixture.permission_profile_set.request as PermissionProfileSetParams,
    );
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
      client.setPermissionProfile(
        fixture.permission_profile_set.request as PermissionProfileSetParams,
      ),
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
      [
        "profile/llm/select",
        { ...scope, model: "glm-5.3", route_id: saved.id },
      ],
    ]);
  });
});

import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_UI_FEATURES,
  OctosUiClient,
  OctosUiConnectionClosedError,
  OctosUiRequestTimeoutError,
} from "../src/client.ts";
import { type PermissionProfileSetParams } from "../src/types.ts";
import fixture from "./fixtures/ui-protocol-v1.json";
import {
  clientOver,
  connectClient,
  createSocket,
  sentFrame,
  reply,
  receive,
  sentFrames,
  openSocket,
} from "./fixtures/socket-client.ts";

describe("OctosUiClient", () => {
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

  // P2d: the Core driver family is STRICT OPT-IN (contract 2800 §1). Without
  // `external_driver_v1` in client_hello the Core never advertises
  // session/driver/*, peer/dispatch or peer/control to the web, so a cold
  // real Core can never reach the seat. The mock advertises regardless of
  // this list, which is why every mock run passed.
  it("negotiates the external-master control feature", () => {
    expect(DEFAULT_UI_FEATURES).toContain("external_driver_v1");
  });

  it("rejects connect when the socket closes before opening, carrying the close frame", async () => {
    const socket = createSocket();
    const client = new OctosUiClient({
      endpoint: "http://127.0.0.1:50080",
      webSocketFactory: () => socket as unknown as WebSocket,
    });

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
      const retry = client.connect();
      openSocket(socket);
      await retry;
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
      const first = client.connect();
      openSocket(oldSocket);
      await first;
      client.disconnect();
      const second = client.connect();
      openSocket(socket);
      await second;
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
    const second = client.connect();
    openSocket(socket);
    await second;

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
      families: { local: { env: "", models: [{ id: "local-model" }] } },
    });

    await expect(tasks).resolves.toEqual(fixture.task_list.result);
    await expect(catalog).resolves.toEqual({
      families: [
        {
          id: "local",
          env: "",
          models: [{ id: "local-model", endpoints: [] }],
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
    const socket = createSocket();
    const errors: Error[] = [];
    const client = new OctosUiClient({
      endpoint: "http://127.0.0.1:50080",
      webSocketFactory: () => socket as unknown as WebSocket,
    });
    client.subscribeErrors((error) => errors.push(error));
    const connecting = client.connect();
    openSocket(socket);
    await connecting;

    await expect(client.connect()).rejects.toThrow("already connected");
    socket.onmessage?.({ data: new ArrayBuffer(1) } as MessageEvent);
    expect(errors.at(-1)?.message).toContain("non-text frame");
  });

  it("quarantines late responses after a request timeout", async () => {
    vi.useFakeTimers();
    try {
      const socket = createSocket();
      const errors: Error[] = [];
      const client = new OctosUiClient({
        endpoint: "http://127.0.0.1:50080",
        requestTimeoutMs: 50,
        webSocketFactory: () => socket as unknown as WebSocket,
      });
      client.subscribeErrors((error) => errors.push(error));
      const connecting = client.connect();
      openSocket(socket);
      await connecting;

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

  it("gives LLM probe requests a longer timeout than the default", async () => {
    vi.useFakeTimers();
    try {
      const { client } = await connectClient({ requestTimeoutMs: 50 });

      const route = {
        route_id: "official",
        label: "Official",
        base_url: "https://api.z.ai/api/paas/v4",
        api_key_env: "ZAI_API_KEY",
        api_type: "openai",
      };
      const probe = client.testLlmProfile({
        profile_id: "coding",
        selection: { family_id: "zai", model_id: "glm-5.3-flash", route },
      });
      const models = client.fetchLlmModels({
        profile_id: "coding",
        selection: { family_id: "zai", route },
      });
      const settled = { probe: false, models: false };
      const probeRejection = expect(probe).rejects.toThrow(
        OctosUiRequestTimeoutError,
      );
      const modelsRejection = expect(models).rejects.toThrow(
        OctosUiRequestTimeoutError,
      );
      void probe.catch(() => {
        settled.probe = true;
      });
      void models.catch(() => {
        settled.models = true;
      });

      // A slow provider must not trip the ordinary request timeout.
      await vi.advanceTimersByTimeAsync(50);
      expect(settled).toEqual({ probe: false, models: false });

      await vi.advanceTimersByTimeAsync(120_000);
      await probeRejection;
      await modelsRejection;
      expect(settled).toEqual({ probe: true, models: true });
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
    const connecting = client.connect();
    openSocket(oldSocket);
    await connecting;

    const mutation = client.setPermissionProfile(
      fixture.permission_profile_set.request as PermissionProfileSetParams,
    );
    // An import may defer receipt decoding, never the authority-sensitive send.
    expect(oldSocket.send).toHaveBeenCalledTimes(1);
    const rejected = expect(mutation).rejects.toThrow();
    client.disconnect();
    const reconnecting = client.connect();
    openSocket(newSocket);
    await reconnecting;
    await rejected;
    expect(newSocket.send).not.toHaveBeenCalled();
    client.disconnect();
  });

  it("emits and validates authoritative product requests", async () => {
    const { socket, client } = await connectClient();

    const pending = [
      client.listPermissionProfiles(fixture.permission_profile_list.request),
      client.setPermissionProfile(
        fixture.permission_profile_set.request as PermissionProfileSetParams,
      ),
      client.getDiffPreview(fixture.diff_preview_get.request),
      client.getWorkspaceDiff({
        session_id: fixture.diff_preview_get.request.session_id,
        profile_id: "coding",
      }),
      client.listSessions(fixture.session_list.request),
      client.listSessionFiles(fixture.session_files_list.request),
      client.deleteSession(fixture.session_delete.request),
      client.listConfigCapabilities(),
      client.resolveLaunch(fixture.launch_resolve.request),
    ];
    const frames = sentFrames(socket);
    expect(frames).toMatchObject([
      {
        method: "permission/profile/list",
        params: fixture.permission_profile_list.request,
      },
      {
        method: "permission/profile/set",
        params: fixture.permission_profile_set.request,
      },
      {
        method: "diff/preview/get",
        params: fixture.diff_preview_get.request,
      },
      {
        method: "diff/workspace/get",
        params: {
          session_id: fixture.diff_preview_get.request.session_id,
          profile_id: "coding",
        },
      },
      {
        method: "session/list",
        params: fixture.session_list.request,
      },
      {
        method: "session/files.list",
        params: fixture.session_files_list.request,
      },
      {
        method: "session/delete",
        params: fixture.session_delete.request,
      },
      {
        method: "config/capabilities/list",
        params: {},
      },
      {
        method: "launch/resolve",
        params: fixture.launch_resolve.request,
      },
    ]);

    const results = [
      fixture.permission_profile_list.result,
      fixture.permission_profile_set.result,
      fixture.diff_preview_get.result,
      fixture.diff_preview_get.result,
      fixture.session_list.result,
      fixture.session_files_list.result,
      fixture.session_delete.result,
      fixture.config_capabilities_list.result,
      fixture.launch_resolve.results.resume,
    ];
    for (const [index, frame] of frames.entries()) {
      reply(socket, frame.id, results[index]);
    }
    await expect(Promise.all(pending)).resolves.toHaveLength(9);
  });

  it("renames a session with session/title.set and validates the echo", async () => {
    const { socket, client } = await connectClient();

    const renamed = client.setSessionTitle({
      session_id: "coding:api:web-1",
      title: "第44周周报",
    });
    const malformed = client.setSessionTitle({
      session_id: "coding:api:web-2",
      title: "x",
    });
    const frames = sentFrames(socket);
    expect(frames).toMatchObject([
      {
        method: "session/title.set",
        params: { session_id: "coding:api:web-1", title: "第44周周报" },
      },
      { method: "session/title.set" },
    ]);
    for (const [index, result] of [
      { session_id: "coding:api:web-1", title: "第44周周报" },
      { session_id: "coding:api:web-2" },
    ].entries()) {
      reply(socket, frames[index]!.id, result);
    }
    await expect(renamed).resolves.toEqual({
      session_id: "coding:api:web-1",
      title: "第44周周报",
    });
    await expect(malformed).rejects.toThrow();
    client.disconnect();
  });

  it("emits the exact profile model-management wire contract", async () => {
    const { socket, client } = await connectClient();

    const route = {
      route_id: "official",
      label: "Official",
      base_url: "https://api.z.ai/api/paas/v4",
      api_key_env: "ZAI_API_KEY",
      api_type: "openai",
    };
    const selection = {
      family_id: "zai",
      model_id: "glm-5.3-flash",
      route,
    };
    const pending = [
      client.readProfileLlmConfig({ profile_id: "coding" }),
      client.fetchLlmModels({
        profile_id: "coding",
        selection: { family_id: "zai", route },
      }),
      client.deleteProfileModel({
        profile_id: "coding",
        family_id: "zai",
        model_id: "glm-5.2",
        route_id: "official",
      }),
      client.testLlmProfile({ profile_id: "coding", selection }),
      client.upsertLlmProfile({
        profile_id: "coding",
        selection,
        set_primary: true,
      }),
    ];
    // Provisioning decoders are deferred; wire identity/order remains exact.
    await vi.waitFor(() => expect(socket.send).toHaveBeenCalledTimes(5));
    const frames = sentFrames(socket);

    expect(frames).toEqual([
      expect.objectContaining({
        method: "profile/llm/list",
        params: { profile_id: "coding" },
      }),
      expect.objectContaining({
        method: "profile/llm/fetch_models",
        params: {
          profile_id: "coding",
          selection: { family_id: "zai", route },
        },
      }),
      expect.objectContaining({
        method: "profile/llm/delete",
        params: {
          profile_id: "coding",
          family_id: "zai",
          model_id: "glm-5.2",
          route_id: "official",
        },
      }),
      expect.objectContaining({
        method: "profile/llm/test",
        params: { profile_id: "coding", selection },
      }),
      expect.objectContaining({
        method: "profile/llm/upsert",
        params: { profile_id: "coding", selection, set_primary: true },
      }),
    ]);

    const configured = {
      provider: "zai",
      model: "glm-5.3-flash",
      family_id: "zai",
      model_id: "glm-5.3-flash",
      route,
      route_id: "official",
      base_url: route.base_url,
      api_key_env: route.api_key_env,
      has_api_key: true,
      selected: true,
      available: true,
    };
    const results = [
      {
        profile_id: "coding",
        primary: configured,
        fallbacks: [],
      },
      {
        profile_id: "coding",
        family_id: "zai",
        models: ["glm-5.3-flash"],
      },
      {
        profile_id: "coding",
        primary: null,
        fallbacks: [],
        applied: true,
      },
      {
        profile_id: "coding",
        applied: true,
        message: "Provider connection verified",
      },
      { profile_id: "coding", applied: true },
    ];
    for (const [index, frame] of frames.entries()) {
      reply(socket, frame.id, results[index]);
    }
    await expect(Promise.all(pending)).resolves.toHaveLength(5);
  });
});

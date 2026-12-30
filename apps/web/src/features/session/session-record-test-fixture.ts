import { deferred } from "../../test-fixtures/deferred.ts";
import {
  ActiveSessionRuntime,
  type ActiveSessionRuntimeEvent,
} from "./active-session-runtime.ts";
import { historyTurn } from "../../../../../test-fixtures/hydrate.ts";
import { SessionTransport } from "./session-transport-fixture.ts";
import { expect } from "vitest";
import {
  CORE_UI_FEATURES,
  CORE_UI_METHODS,
  type ConfigCapabilitiesListResult,
  type RpcNotification,
  type SessionHydrateParams,
  type SessionHydrateResult,
  type SessionOpenParams,
  type SessionOpenResult,
  type SessionOpened,
  type TurnStartParams,
  type UiProtocolCapabilities,
} from "@octos-org/octospace-client";
import {
  SessionRecordManager,
  type SessionRecord,
} from "./session-record-manager.ts";
import type { SessionConnectionInput } from "./connection-lifecycle.ts";
import type { TimelineEntry } from "../timeline/model.ts";

/** Shared REAL manager/runtime harness; only the transport is a double. */
const caps: UiProtocolCapabilities = {
  version: { protocol: "octos-ui/v1alpha1", schema_version: 1, jsonrpc: "2.0" },
  capabilities_schema_version: 2,
  supported_methods: [
    CORE_UI_METHODS.SESSION_OPEN,
    CORE_UI_METHODS.SESSION_HYDRATE,
    CORE_UI_METHODS.TURN_START,
    CORE_UI_METHODS.TURN_INTERRUPT,
    CORE_UI_METHODS.APPROVAL_RESPOND,
    CORE_UI_METHODS.USER_QUESTION_RESPOND,
  ],
  supported_notifications: [],
  supported_features: [
    CORE_UI_FEATURES.PROJECTION_ENVELOPE_V2,
    CORE_UI_FEATURES.USER_QUESTION_V1,
  ],
};

export function requireCaps(value: UiProtocolCapabilities | undefined) {
  if (!value) throw new Error("missing capabilities");
}

export function hydrate(
  sessionId: string,
  over: Partial<SessionHydrateResult> = {},
): SessionHydrateResult {
  return {
    session_id: sessionId,
    cursor: { stream: sessionId, seq: 1 },
    turns: [],
    ...over,
  };
}

/** Stored history of one turn, including prompts interrupted before a reply. */
export function turnHistory(
  sessionId: string,
  seq: number,
  turn_id: string,
  prompt: string,
  reply?: string,
) {
  const { messages, turn } = historyTurn(turn_id, prompt, reply);
  return hydrate(sessionId, {
    cursor: { stream: sessionId, seq },
    turns: [turn],
    messages,
  });
}

export { deferred };

export class PooledClient extends SessionTransport {
  readonly calls: string[] = [];
  /** Proves records share ONE transport, never per-record sockets. */
  static constructed = 0;
  readonly starts: TurnStartParams[] = [];
  readonly opens: SessionOpenParams[] = [];
  readonly hydrates: SessionHydrateParams[] = [];
  readonly interrupts: Array<unknown[]> = [];
  readonly steers: Array<{
    session_id: string;
    expected_turn_id: string;
    text: string;
  }> = [];
  readonly responses: unknown[] = [];
  private readonly startEntered: Array<() => void> = [];
  startGate: ((params: TurnStartParams) => Promise<unknown>) | null = null;
  setHistory(
    session: string,
    history: SessionHydrateResult | Promise<SessionHydrateResult>,
  ) {
    this.hydratedFor = (id) => (id === session ? history : hydrate(id));
  }
  checkStart: (params: TurnStartParams) => void = () => undefined;
  openedFor: (sessionId: string, cwd?: string) => SessionOpened = (
    sessionId,
  ) => ({
    session_id: sessionId,
    active_profile_id: "coding",
    workspace_root: "/srv/project",
    capabilities: caps,
  });
  hydratedFor: (
    sessionId: string,
    sessionRef?: string,
  ) => SessionHydrateResult | Promise<SessionHydrateResult> = (sessionId) =>
    hydrate(sessionId);

  constructor(initial: "idle" | "connected" = "connected") {
    super(initial);
    PooledClient.constructed += 1;
  }

  override disconnect() {
    this.calls.push("disconnect");
    super.disconnect();
  }

  async connect() {
    this.calls.push("connect");
    this.setStatus("connecting");
    this.setStatus("connected");
  }

  async listConfigCapabilities(): Promise<ConfigCapabilitiesListResult> {
    this.calls.push("capabilities");
    return { capabilities: caps };
  }

  async openSession(params: SessionOpenParams): Promise<SessionOpenResult> {
    this.calls.push("open");
    this.opens.push(params);
    return { opened: this.openedFor(params.session_id, params.cwd) };
  }

  async hydrateSession(
    params: SessionHydrateParams,
  ): Promise<SessionHydrateResult> {
    this.calls.push("hydrate");
    this.hydrates.push(params);
    return this.hydratedFor(params.session_id, params.session_ref);
  }

  /** Subscribe before the terminal that advances the FIFO. */
  nextStart(): Promise<void> {
    return new Promise((resolve) => this.startEntered.push(resolve));
  }

  /** Register before the terminal event so synchronous FIFO advances are observed. */
  finishAndWaitForStart(sessionId: string, turnId: string, seq: number) {
    const entered = this.nextStart();
    this.emit(terminal(sessionId, turnId, seq));
    return boundedWait("next start after " + turnId, entered);
  }

  async startTurn(params: TurnStartParams): Promise<unknown> {
    this.checkStart(params);
    this.starts.push(structuredClone(params));
    for (const entered of this.startEntered.splice(0)) entered();
    return this.startGate ? this.startGate(params) : {};
  }

  async interruptTurn(...args: unknown[]): Promise<unknown> {
    this.interrupts.push(structuredClone(args));
    return {};
  }

  async steerCommands() {
    return {
      steer: async (expectedTurnId: string, _text: string) => ({
        turn_id: expectedTurnId,
        steered: true,
      }),
    };
  }

  async respondApproval(params: {
    approval_id: string;
    session_id?: string;
    decision?: string;
    approval_scope?: string;
  }): Promise<unknown> {
    this.responses.push(params);
    return {
      approval_id: params.approval_id,
      accepted: true,
      status: "resumed",
      runtime_resumed: true,
    };
  }

  async respondUserQuestion(params: { question_id: string }): Promise<unknown> {
    this.responses.push(params);
    return {
      question_id: params.question_id,
      accepted: true,
      runtime_resumed: true,
    };
  }
}

export function sessionConfig(sessionId: string): SessionConnectionInput {
  return {
    endpoint: "ws://server.test/ui",
    token: "",
    sessionId,
    profileId: "coding",
    cwd: "/srv/project",
  };
}

/** Authenticate with stale session hints, then adopt the confirmed candidate. */
export async function active(hydrated: SessionHydrateResult) {
  const { session_id } = hydrated;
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

export function lossy(session_id: string, dropped_count: number) {
  return {
    jsonrpc: "2.0" as const,
    method: CORE_UI_METHODS.REPLAY_LOSSY,
    params: { session_id, dropped_count },
  };
}

export async function replay(hydrated: SessionHydrateResult, dropped: number) {
  const session = await active(hydrated);
  const recovery = deferred<SessionHydrateResult>();
  session.candidate.hydratedFor = () => recovery.promise;
  session.candidate.emit(lossy(hydrated.session_id, dropped));
  return { ...session, recovery };
}

export function harness(
  options: {
    presentation?: boolean;
    permissionHeld?: (scope: { sessionId: string }) => boolean;
    isSessionRetired?: (sessionId: string) => boolean;
  } = {},
  client = new PooledClient(),
) {
  const pool = { client, epoch: 1, allowStart: true };
  const view = {
    timeline: [] as TimelineEntry[],
    events: [] as string[],
    errors: [] as string[],
  };
  let manager: SessionRecordManager<PooledClient>;
  const mirror = () => {
    view.timeline = [...(manager.selected()?.timeline ?? [])];
  };
  manager = new SessionRecordManager<PooledClient>({
    pooledClient: () => pool.client,
    authorityEpoch: () => pool.epoch,
    onSelectedEvent: (event) => {
      if (!options.presentation) return;
      view.events.push(event.type);
      mirror();
      if (event.type === "session-hydrate") {
        expect(manager.selected()?.runtime.getSnapshot().phase).toBe(
          "recovering",
        );
      }
    },
    onSelectedSnapshot: () => {
      if (options.presentation) mirror();
    },
    onBackgroundActivity: () => undefined,
    ...(options.permissionHeld
      ? { permissionHeld: options.permissionHeld }
      : {}),
    ...(options.isSessionRetired
      ? { isSessionRetired: options.isSessionRetired }
      : {}),
    cursorFor: (scope) =>
      manager.get(scope)?.runtime.getSnapshot().recovery.cursor,
    validateServerCapabilities: requireCaps,
    validateSessionCapabilities: requireCaps,
    controllerDependencies: (scope, recordClient) => {
      const ready = () => {
        const snapshot = manager.get(scope)?.runtime.getSnapshot();
        return (
          snapshot?.phase === "ready" &&
          snapshot.status === "connected" &&
          snapshot.recovery.phase === "healthy" &&
          recordClient()?.status === "connected"
        );
      };
      return {
        client: () => recordClient() as never,
        sessionId: () => scope.sessionId,
        canEnqueue: ready,
        canStart: () => ready() && pool.allowStart,
        canInterrupt: ready,
        setTimeline: () => {
          throw new Error("record timeline escaped into presentation");
        },
        setConnectionError: (error) => {
          if (options.presentation) view.errors.push(error);
        },
        steer: async (request: {
          sessionId: string;
          expectedTurnId: string;
          text: string;
          markSent(): void;
        }) => {
          const pooled = recordClient() as unknown as PooledClient;
          const commands = await pooled.steerCommands();
          request.markSent();
          const result = await commands.steer(
            request.expectedTurnId,
            request.text,
          );
          pooled.steers.push({
            session_id: request.sessionId,
            expected_turn_id: request.expectedTurnId,
            text: request.text,
          });
          return result;
        },
      };
    },
  });
  if (options.presentation) {
    client.checkStart = (params) => {
      const record = manager
        .records()
        .find((record) => record.scope.sessionId === params.session_id);
      expect(record?.runtime.getSnapshot()).toMatchObject({
        phase: "ready",
        status: "connected",
        recovery: { phase: "healthy" },
      });
    };
  }
  const recover = () => {
    client.setStatus("connected");
    return manager.recoverRecords(new AbortController().signal);
  };
  return { manager, pool, view, client, recover };
}

export type Harness = ReturnType<typeof harness>;

export async function open(
  h: Harness,
  sessionId: string,
  cwd = "/srv/project",
) {
  return h.manager.openOnRecord(
    { ...sessionConfig(sessionId), cwd },
    h.pool.client,
    new AbortController().signal,
  );
}

export function enqueue(
  record: SessionRecord<PooledClient>,
  ...turnIds: string[]
) {
  for (const turnId of turnIds)
    expect(record.controller.enqueueTurn({ turnId, text: turnId })).toBe(true);
}

export function delta(
  sessionId: string,
  turnId: string,
  seq: number,
  text: string,
  stream = sessionId,
) {
  return envelope(sessionId, turnId, seq, "assistant_delta", { text }, stream);
}

export function envelope(
  sessionId: string,
  turnId: string,
  seq: number,
  type: string,
  data: unknown,
  stream = sessionId,
) {
  return {
    jsonrpc: "2.0",
    method: CORE_UI_METHODS.PROJECTION_ENVELOPE,
    params: {
      session_id: sessionId,
      thread_id: sessionId,
      turn_id: turnId,
      seq,
      cursor: { stream, seq: seq + 1 },
      payload: { type, data },
    },
  } satisfies RpcNotification;
}

export function terminal(
  sessionId: string,
  turnId: string,
  seq = 1,
  outcome = "completed",
  stream = sessionId,
) {
  return envelope(sessionId, turnId, seq, "turn_terminal", { outcome }, stream);
}

export function approvalRequested(
  sessionId: string,
  turnId: string,
  approvalId: string,
) {
  return {
    jsonrpc: "2.0",
    method: CORE_UI_METHODS.APPROVAL_REQUESTED,
    params: {
      session_id: sessionId,
      turn_id: turnId,
      approval_id: approvalId,
      tool_name: "shell",
      title: "Run?",
      body: `body-${approvalId}`,
      typed_details: { command: `cmd-${approvalId}` },
    },
  } satisfies RpcNotification;
}

export async function boundedWait(label: string, wait: Promise<unknown>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      wait,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label}: bounded wait timed out`)),
          2000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function flush(rounds = 20) {
  for (let index = 0; index < rounds; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

export function starts(client: PooledClient) {
  return client.starts.map(({ session_id, turn_id }) => [session_id, turn_id]);
}

export function expectStarts(client: PooledClient, ...expected: string[]) {
  expect(
    starts(client).map(([sessionId, turnId]) => `${sessionId}/${turnId}`),
  ).toEqual(expected);
}

export function startsFor(client: PooledClient, sessionId: string) {
  return client.starts
    .filter((params) => params.session_id === sessionId)
    .map((params) => params.turn_id);
}

export function rows(record: SessionRecord<PooledClient>) {
  return record.timeline.map(({ id, body }) => [id, body]);
}

/** Core can also scope the projection stream by workspace. */
export function workspaceSessions() {
  const h = harness({ presentation: true });
  const defaults = h.client.openedFor;
  h.client.openedFor = (id, cwd = "") => ({
    ...defaults(id),
    workspace_root: cwd,
    session_ref: cwd,
    cursor: { stream: cwd, seq: 1 },
  });
  h.client.hydratedFor = (id, ref = "") =>
    hydrate(id, { cursor: { stream: ref, seq: 1 } });

  return h;
}
export function awaitingApproval(
  sessionId: string,
  turn_id: string,
  request: ReturnType<typeof approvalRequested>,
  seq: number,
) {
  return hydrate(sessionId, {
    cursor: { stream: sessionId, seq },
    turns: [{ turn_id, thread_id: turn_id, state: "active" }],
    pending_approvals: [request.params],
  });
}

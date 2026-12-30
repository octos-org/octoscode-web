import { deferred } from "./deferred.ts";
import type { TimelineEntry } from "../features/timeline/model.ts";
import {
  createQueueBackedTurnController,
  type TurnControllerDependencies,
} from "../features/composer/use-turn-controller.ts";
import { PromptTurnQueue } from "../features/composer/turn-queue.ts";
import { vi } from "vitest";
import {
  CORE_UI_FEATURES,
  CORE_UI_METHODS as methods,
  OctosUiClient,
  type RpcNotification,
  type SessionHydrateResult,
} from "@octos-org/octospace-client";
import {
  APPUI_SNAPSHOT_METHODS,
  createHistoryCommands,
} from "@octos-org/octospace-client/history";
import { SessionRecordManager } from "../features/session/session-record-manager.ts";
import { createHistoryBinding } from "../features/history/history-binding.ts";
import { appuiCaps } from "./caps.ts";
import { message } from "../../../../test-fixtures/hydrate.ts";

function turnClient(endpoint = "ws://server.test/ui") {
  const client = new OctosUiClient({ endpoint });
  const start = vi.spyOn(client, "startTurn").mockResolvedValue({});
  const interrupt = vi.spyOn(client, "interruptTurn").mockResolvedValue({});
  vi.spyOn(client, "getTurnState").mockImplementation(async (params) => ({
    ...params,
    state: "unknown" as const,
    committed_seqs: [],
  }));
  return { client, start, interrupt };
}

/** Exercise real record managers, queues, history decoders and authority checks.
 * Only the client transport is substituted. Each fixture owns its listeners. */
export function connectedRecords(review = false) {
  const capabilities = appuiCaps({
    methods: [
      methods.SESSION_OPEN,
      methods.SESSION_HYDRATE,
      methods.TURN_START,
      ...(review
        ? [methods.REVIEW_START]
        : [
            methods.SESSION_ROLLBACK,
            methods.SESSION_FORK,
            APPUI_SNAPSHOT_METHODS.LIST,
            APPUI_SNAPSHOT_METHODS.RESTORE,
          ]),
    ],
    features: review ? [CORE_UI_FEATURES.REVIEW_START_V1] : [],
  });
  const endpoint = "ws://server.test/ui";
  const { client, start } = turnClient(endpoint);
  const notifications = new Set<(event: RpcNotification) => void>();
  vi.spyOn(client, "status", "get").mockReturnValue("connected");
  vi.spyOn(client, "subscribeStatus").mockImplementation((listener) => {
    listener("connected");
    return () => undefined;
  });
  vi.spyOn(client, "subscribeErrors").mockReturnValue(() => undefined);
  vi.spyOn(client, "subscribeNotifications").mockImplementation((listener) => {
    notifications.add(listener);
    return () => {
      notifications.delete(listener);
    };
  });
  vi.spyOn(client, "listConfigCapabilities").mockResolvedValue({
    capabilities,
  });
  vi.spyOn(client, "openSession").mockImplementation(async (params) => ({
    opened: {
      session_id: params.session_id,
      active_profile_id: params.profile_id ?? "coding",
      workspace_root: params.cwd ?? "/srv/project",
      capabilities,
    },
  }));

  const history = (session_id: string): SessionHydrateResult => ({
    session_id,
    cursor: { stream: session_id, seq: 10 },
    turns: [],
    messages: review
      ? []
      : ["earlier", "target"].map((content, index) =>
          message(index, "user", content, {
            thread_id: "thread-" + index,
            message_id: "message-" + index,
          }),
        ),
  });
  const hydrate = vi
    .spyOn(client, "hydrateSession")
    .mockImplementation(async ({ session_id }) => history(session_id));
  const request =
    vi.fn<(method: string, params: unknown) => Promise<unknown>>();
  const factory = vi
    .spyOn(client, "historyCommands")
    .mockImplementation(async (id, caps) =>
      createHistoryCommands({ request }, id, caps),
    );
  const pool = { allowStart: true };
  const manager: SessionRecordManager<OctosUiClient> = new SessionRecordManager(
    {
      pooledClient: () => client,
      authorityEpoch: () => 1,
      onSelectedEvent: () => undefined,
      onSelectedSnapshot: () => undefined,
      onBackgroundActivity: () => undefined,
      cursorFor: () => undefined,
      validateServerCapabilities: () => undefined,
      validateSessionCapabilities: () => undefined,

      controllerDependencies: (scope, recordClient) => {
        const ready = () =>
          manager.get(scope)?.runtime.getSnapshot().phase === "ready";
        return {
          client: recordClient,
          sessionId: () => scope.sessionId,
          canEnqueue: ready,
          canStart: () => ready() && pool.allowStart,
          canInterrupt: ready,
          setTimeline: () => {
            throw new Error("Escaped record reducer");
          },
          setConnectionError: () => undefined,
          async startReview(request) {
            const record = manager.get(scope);
            const authority = record?.runtime.currentAuthority();
            if (
              !record ||
              !authority?.capabilities ||
              authority.client !== request.client ||
              scope.sessionId !== request.sessionId
            )
              throw new Error("Review record unavailable");
            const commands = await request.client.historyCommands(
              request.sessionId,
              authority.capabilities,
            );
            if (
              !request.isCurrent() ||
              !record.runtime.isCurrent(authority) ||
              manager.get(scope) !== record
            )
              throw new Error("Review authority changed");
            request.markSent();
            return commands.startReview(request.turnId, request.prompt);
          },
        };
      },
    },
  );
  const open = (sessionId: string) =>
    manager.openOnRecord(
      {
        endpoint,
        token: "",
        sessionId,
        profileId: "coding",
        cwd: "/srv/project",
      },
      client,
      new AbortController().signal,
    );
  return {
    manager,
    request,
    start,
    notifications,
    open,
    pool,
    factory,
    hydrate,
  };
}

/** History mutations act on a confirmed record, including refresh after timeout. */
export async function historySession() {
  const h = connectedRecords();
  const record = await h.open("coding:local:A");
  const binding = createHistoryBinding({ manager: h.manager, record });
  return { ...h, record, binding, session_id: record.scope.sessionId };
}

/** A controller attached to a session with a recording transport. */
export function renderController(
  overrides: Partial<TurnControllerDependencies> = {},
) {
  const { client, start, interrupt } = turnClient();
  const restore = vi.fn();
  let timeline: TimelineEntry[] = [];
  const states: string[] = [];
  const current: TurnControllerDependencies = {
    client: () => client,
    sessionId: () => "session-a",
    canEnqueue: () => true,
    canStart: () => true,
    canInterrupt: () => true,
    canGetTurnState: () => true,
    setTimeline: (update) => {
      timeline = typeof update === "function" ? update(timeline) : update;
    },
    setConnectionError: vi.fn(),
    onTurnNotSentRestore: restore,
    onDispatchState: ({ state }) => states.push(state),
    ...overrides,
  };
  const controller = createQueueBackedTurnController({
    queueRef: { current: new PromptTurnQueue() },
    dependenciesRef: { current },
  });
  return {
    controller,
    start,
    interrupt,
    states,
    restore,
    notices: () =>
      timeline.filter((e) => e.kind === "system").map((e) => e.title),
    pending: () => controller.snapshot().pending.map((p) => p.text),
    activeTurnId: () => controller.snapshot().active!.turnId,
  };
}

export function delayedStart(prompt: string) {
  const start = deferred<void>();
  const harness = renderController();
  harness.start.mockReturnValueOnce(start.promise);
  harness.controller.enqueuePrompt(prompt);
  return { start, harness };
}

/** A queued question with active-only steering and follow-up transports. */
export async function liveQuestion(
  overrides: Partial<TurnControllerDependencies> = {},
) {
  const received: string[] = [];
  const h = renderController({
    canSteerActiveOnly: () => true,
    steer: async ({ expectedTurnId, text, markSent }) => {
      markSent();
      received.push(text);
      return { steered: true, turn_id: expectedTurnId };
    },
    followUp: async ({ expectedTurnId, text, markSent }) => {
      markSent();
      received.push(text);
      return { queued: true, turn_id: expectedTurnId };
    },
    ...overrides,
  });
  h.controller.enqueuePrompt("question");
  await Promise.resolve();
  return { ...h, received };
}

import { teamManagementCommands } from "./team-management.ts";
import {
  CONNECTOR_FORM_FEATURE,
  CONNECTOR_FORM_RESPOND,
  type ConnectorResponse,
} from "./connector-elicitation.ts";
import { TEAM_FEATURE, teamCommands as teamCommandsRef } from "./team.ts";
import {
  SESSION_HISTORY_SEARCH,
  parseHistoryPage,
  type HistorySearchParams,
} from "./session-search.ts";
import {
  INSTRUCTIONS_READ,
  INSTRUCTIONS_UPDATE,
  type InstructionScope,
  parseInstructionSource,
  parseInstructionSources,
} from "./session-instructions.ts";
import { LOCAL_MODELS_METHOD } from "./onboarding-methods.ts";
import {
  bindDeliveredText,
  DELIVERED_TEXT_EDIT_FEATURE,
  DELIVERED_HTML_FEATURE,
} from "./delivered-text.ts";
import { bindTurnCommit, TURN_COMMIT_FEATURE } from "./turn-commit.ts";
import {
  SESSION_EXECUTION_ENVIRONMENT_FEATURE,
  SESSION_EXECUTION_ENVIRONMENT_READ,
  type ExecutionEnvironmentReadParams,
  type ExecutionEnvironmentResult,
} from "./execution-environment.ts";
import { DIFF_WORKSPACE_GET } from "./diff-methods.ts";
import {
  SKILL_ACTIONS_UI_FEATURE,
  SKILL_ACTION_JOBS_UI_FEATURE,
  SKILLS_REVIEWED_INSTALL_FEATURE,
} from "./skill-methods.ts";
import { MCP_CONNECTOR_MANAGE_V1 } from "./inventory-methods.ts";
import { NOTEBOOK_METHODS, NOTEBOOK_UI_FEATURE } from "./notebook.ts";
import { createRequest, isRecord, parseIncomingFrame } from "./rpc.ts";
import { UI_PROTOCOL_V2 } from "./contract.ts";
import { slimPermissionProfileId } from "./permission-profiles.ts";
import {
  normalizeSlimApprovalPayload,
  normalizeSlimUserQuestionPayload,
  supportsFeature,
  TURN_STEER_ACTIVE_ONLY,
} from "./interaction.ts";
import {
  CORE_UI_FEATURES,
  CORE_UI_METHODS,
} from "./generated/core-contract.ts";
import type { RpcNotification } from "./rpc.ts";
import type {
  ApprovalRespondParams,
  ApprovalRespondResult,
  ConnectionStatus,
  DiffPreviewGetParams,
  DiffPreviewGetResult,
  ConfigCapabilitiesListResult,
  LaunchResolveParams,
  LaunchResolveResult,
  PermissionProfileListParams,
  PermissionProfileListResult,
  PermissionProfileSetParams,
  PermissionProfileSetResult,
  SessionHydrateParams,
  SessionHydrateResult,
  SessionOpenParams,
  SessionOpenResult,
  SessionDeleteParams,
  ChatCreateParams,
  ChatCreateResult,
  SessionDeleteResult,
  SessionTitleSetParams,
  SessionTitleSetResult,
  SessionFileReadParams,
  SessionFileReadResult,
  SessionFilesListParams,
  SessionFilesListResult,
  SessionListParams,
  SessionListResult,
  SessionStatusReadResult,
  TaskArtifactListParams,
  TaskArtifactListResult,
  TaskArtifactReadParams,
  TaskArtifactReadResult,
  TaskCancelParams,
  TaskCancelResult,
  TaskListParams,
  TaskListResult,
  TaskOutputReadParams,
  TaskOutputReadResult,
  TurnStartParams,
  TurnStateGetParams,
  TurnStateGetResult,
  UserQuestionRespondParams,
  UserQuestionRespondResult,
  UiProtocolCapabilities,
} from "./types.ts";
import { buildUiProtocolUrl } from "./url.ts";
import { CHAT_CREATE_METHOD } from "./work-mode.ts";
import { APPUI_SERVER_METHODS } from "./server-methods.ts";
import {
  APPUI_ONBOARDING_METHODS,
  APPUI_WORKSPACE_BROWSE_METHODS,
} from "./onboarding-methods.ts";
import type {
  LlmCatalogResult,
  LlmFetchModelsParams,
  LlmFetchModelsResult,
  LlmProvisionParams,
  ProfileLlmConfigReadParams,
  ProfileLlmConfigResult,
  ProfileLlmDeleteParams,
  ProfileLlmDeleteResult,
  ProfileLlmListParams,
  ProfileLlmListResult,
  ProfileLlmSelectParams,
  ProfileLlmSelectResult,
  LlmTestResult,
  LlmUpsertResult,
  LocalProfileCreateParams,
  LocalProfileCreateResult,
} from "./onboarding.ts";
import type {
  WorkspaceCreateParams,
  WorkspaceCreateResult,
  WorkspaceListParams,
  WorkspaceListResult,
} from "./workspace-browse.ts";

// Reuse each loader so production builds emit one preload closure per family.
const loadCodingResponses = () => import("./coding.ts");
const loadTaskResults = () => import("./task-results.ts");
const loadSessionStatus = () => import("./session-status-result.ts");
const loadOnboardingResponses = () => import("./onboarding.ts");
const loadNextLlm = () => import("./next-llm.ts");
const loadWorkspaceResponses = () => import("./workspace.ts");
const loadWorkspaceBrowseResponses = () => import("./workspace-browse.ts");
const loadWorkspaceResults = () => import("./workspace-results.ts");
const loadInteractionResponses = () => import("./interaction-responses.ts");
const TURN_EFFORT_DEFAULT = "turn.effort_default.v1";
// octos_ui_protocol::MAX_TEXT_FRAME_BYTES. Exceeding it closes the socket.
const MAX_V2_TEXT_FRAME_BYTES = 1024 * 1024;

/**
 * Core feature that OPTS a connection into the whole external-driver family
 * (`session/driver/*`, `peer/dispatch`, `peer/control`). The Core gate is a
 * STRICT opt-in (contract 2800 §1): nothing in that family is advertised to the
 * web until client_hello negotiates this feature, so a real Core stayed
 * unreachable while every mock run passed (the mock advertises regardless).
 *
 * Narrow vertical-slice guard: the PINNED Core contract revision
 * (`generated/core-contract.ts`) predates this feature, so it is deliberately
 * NOT part of the generated `CORE_UI_FEATURES` index. The identical wire string
 * is owned by `external-driver.ts` (`EXTERNAL_DRIVER_V1_FEATURE`); it is
 * duplicated here as a literal ONLY to keep `client.ts` free of a static import
 * cycle into that module (which imports `OctosUiProtocolError` from here).
 * Delete this constant once `contract:update` carries the feature.
 */
export const DEFAULT_UI_FEATURES = [
  TEAM_FEATURE,
  CONNECTOR_FORM_FEATURE,
  "catalog.bootstrap.v1",
  DELIVERED_TEXT_EDIT_FEATURE,
  DELIVERED_HTML_FEATURE,
  TURN_COMMIT_FEATURE,
  CORE_UI_FEATURES.APPROVAL_TYPED_V1,
  CORE_UI_FEATURES.PANE_SNAPSHOTS_V1,
  CORE_UI_FEATURES.SESSION_WORKSPACE_CWD_V1,
  CORE_UI_FEATURES.SESSION_FILES_READ_V1,
  CORE_UI_FEATURES.AUXILIARY_REST_TO_WS_V1,
  CORE_UI_FEATURES.SESSION_HYDRATE_V1,
  CORE_UI_FEATURES.THREAD_GRAPH_V1,
  CORE_UI_FEATURES.TURN_STATE_GET_V1,
  TURN_EFFORT_DEFAULT,
  TURN_STEER_ACTIVE_ONLY,
  CORE_UI_FEATURES.TURN_STEER_DROPPED_V1,
  CORE_UI_FEATURES.USER_QUESTION_V1,
  CORE_UI_FEATURES.PLAN_TODOS_V1,
  CORE_UI_FEATURES.PROJECTION_ENVELOPE_V2,
  CORE_UI_FEATURES.HARNESS_TASK_CONTROL_V1,
  CORE_UI_FEATURES.HARNESS_TASK_ARTIFACTS_V1,
  CORE_UI_FEATURES.CONTEXT_LIFECYCLE_V1,
  CORE_UI_FEATURES.CONTEXT_STATE_V1,
  CORE_UI_FEATURES.REVIEW_START_V1,
  SKILL_ACTIONS_UI_FEATURE,
  SKILL_ACTION_JOBS_UI_FEATURE,
  SKILLS_REVIEWED_INSTALL_FEATURE,
  MCP_CONNECTOR_MANAGE_V1,
  SESSION_EXECUTION_ENVIRONMENT_FEATURE,
  NOTEBOOK_UI_FEATURE,
  "workspace.session_refs.v1",
] as const;

export type WebSocketFactory = (url: string) => WebSocket;

/**
 * LLM probes round-trip a live provider (list models, run a test completion);
 * a slow provider needs far more headroom than an in-process Core call.
 */
const LLM_PROBE_TIMEOUT_MS = 120_000;

export interface OctosUiClientOptions {
  endpoint: string;
  token?: string;
  features?: readonly string[];
  requestTimeoutMs?: number;
  connectTimeoutMs?: number;
  webSocketFactory?: WebSocketFactory;
}

interface PendingRequest {
  method: string;
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
  turnStart?: { sessionId: string; clientTurnId: string };
}

/**
 * A request that received no response within its timeout. Distinct from a
 * server-side rejection: the server may still have accepted the request, so
 * callers must not report it as a failure or invite a retry blindly.
 */
export class OctosUiRequestTimeoutError extends Error {
  readonly method: string;

  constructor(method: string) {
    super(`${method} timed out`);
    this.name = "OctosUiRequestTimeoutError";
    this.method = method;
  }
}

/**
 * The socket closed under a handshake or open connection. Carries the close
 * frame so a caller can tell a policy close (1008) from a dropped connection;
 * it says nothing about whether the token is still valid.
 */
export class OctosUiConnectionClosedError extends Error {
  readonly code: number | undefined;
  readonly closeReason: string | undefined;

  constructor(close: { code?: number; reason?: string }) {
    super("Octos UI Protocol connection closed");
    this.name = "OctosUiConnectionClosedError";
    this.code = close.code;
    this.closeReason = close.reason;
  }
}

export class OctosUiClient {
  private readonly options: Required<
    Pick<OctosUiClientOptions, "requestTimeoutMs">
  > &
    OctosUiClientOptions;
  private readonly statusListeners = new Set<
    (status: ConnectionStatus) => void
  >();
  private readonly notificationListeners = new Set<
    (event: RpcNotification) => void
  >();
  private readonly errorListeners = new Set<(error: Error) => void>();
  private readonly pending = new Map<string, PendingRequest>();
  private readonly settledRequestIds = new Set<string>();
  private readonly settledRequestOrder: string[] = [];
  private socket: WebSocket | null = null;
  private nextRequestId = 1;
  private currentStatus: ConnectionStatus = "idle";
  private isSlimServer = false;
  private lastCapabilities: UiProtocolCapabilities | null = null;
  private readonly turnIdAliases = new Map<string, string>();
  /** Octos 3.0 reports usage per turn; the composer shows the session's sum. */
  private readonly sessionTokens = new Map<string, Record<string, number>>();
  private readonly clientToServerTurnId = new Map<string, string>();
  private readonly pendingTurnAliases = new Map<string, string>();
  private readonly timedOutTurnStarts = new Map<
    string,
    { sessionId: string; clientTurnId: string }
  >();

  /**
   * Shared command adapter. Command factories receive this ONE adapter instead
   * of each allocating its own identical closure; it is bound to this client's
   * live transport authority (it defers to `this.request` per call) and is
   * never shared across clients.
   */
  private readonly invoke = {
    request: (method: string, params: unknown, timeoutMs?: number) =>
      this.request(method, params, timeoutMs),
  };

  constructor(options: OctosUiClientOptions) {
    this.options = { requestTimeoutMs: 30_000, ...options };
  }

  get status(): ConnectionStatus {
    return this.currentStatus;
  }

  get isSlim(): boolean {
    return this.isSlimServer;
  }

  /** Restore negotiated capabilities on a reconnected transport before `session/open`. */
  seedCapabilities(capabilities: UiProtocolCapabilities | undefined): void {
    if (!capabilities) return;
    this.lastCapabilities = capabilities;
    if (capabilities.version.protocol === UI_PROTOCOL_V2.protocol) {
      this.isSlimServer = true;
    }
  }

  deliveredTextCommands(
    sessionId: string,
    capabilities: UiProtocolCapabilities,
  ) {
    return bindDeliveredText(this.invoke.request, sessionId, capabilities);
  }

  turnCommitCommands(
    sessionId: string,
    turnId: string,
    capabilities: UiProtocolCapabilities | undefined,
  ) {
    return bindTurnCommit(this.invoke, sessionId, turnId, capabilities);
  }

  async contextCommands(
    sessionId: string,
    capabilities: UiProtocolCapabilities,
  ) {
    const { createContextCommands } = await import("./context-commands.ts");
    return createContextCommands(this.invoke, sessionId, capabilities);
  }

  async historyCommands(
    sessionId: string,
    capabilities: UiProtocolCapabilities,
  ) {
    const { createHistoryCommands } = await import("./history.ts");
    return createHistoryCommands(
      this.invoke,
      sessionId,
      capabilities,
      this.isSlimServer,
    );
  }

  async steerCommands(sessionId: string, capabilities: UiProtocolCapabilities) {
    const { createSteerCommands } = await import("./steer.ts");
    return createSteerCommands(
      this.invoke,
      sessionId,
      capabilities,
      this.clientToServerTurnId,
    );
  }

  async skillCommands(profileId: string, capabilities: UiProtocolCapabilities) {
    const { createSkillCommands } = await import("./skills.ts");
    return createSkillCommands(this.invoke, profileId, capabilities);
  }

  async skillActionCommands(
    profileId: string,
    sessionId: string,
    capabilities: UiProtocolCapabilities,
  ) {
    const { createSkillActionCommands } = await import("./skill-actions.ts");
    return createSkillActionCommands(
      this.invoke,
      profileId,
      sessionId,
      capabilities,
    );
  }

  teamManagementCommands() {
    return teamManagementCommands(this.invoke);
  }

  teamCommands() {
    return teamCommandsRef(this.invoke);
  }

  subscribeStatus(listener: (status: ConnectionStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.currentStatus);
    return () => this.statusListeners.delete(listener);
  }

  async goalCommands() {
    const { createGoalCommands } = await import("./goals.ts");
    return createGoalCommands(this.invoke);
  }

  async collabCommands() {
    const { createCollabCommands } = await import("./collab.ts");
    return createCollabCommands(
      {
        request: <T = unknown>(
          method: string,
          params?: Record<string, unknown>,
        ) => this.request(method, params) as Promise<T>,
      },
      this.clientToServerTurnId,
    );
  }

  getCapabilities(): UiProtocolCapabilities | undefined {
    return this.lastCapabilities ?? undefined;
  }

  async inventoryCommands(
    sessionId: string,
    profileId: string,
    capabilities: UiProtocolCapabilities,
  ) {
    const { createInventoryCommands } = await import("./inventory.ts");
    return createInventoryCommands(
      this.invoke,
      sessionId,
      profileId,
      capabilities,
      this.isSlimServer,
    );
  }

  subscribeNotifications(
    listener: (event: RpcNotification) => void,
  ): () => void {
    this.notificationListeners.add(listener);
    return () => this.notificationListeners.delete(listener);
  }

  subscribeErrors(listener: (error: Error) => void): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  async connect(): Promise<void> {
    if (this.socket !== null)
      throw new Error("Octos UI client is already connected");
    this.setStatus("connecting");

    const url = buildUiProtocolUrl({
      endpoint: this.options.endpoint,
      ...(this.options.token === undefined
        ? {}
        : { token: this.options.token }),
      features: this.options.features ?? DEFAULT_UI_FEATURES,
    });
    const wsToken = this.options.token?.trim();
    const protocols =
      wsToken && /^[A-Za-z0-9._~+-]+$/.test(wsToken)
        ? ["octos.bearer", wsToken]
        : undefined;
    const factory =
      this.options.webSocketFactory ??
      ((target: string) =>
        protocols ? new WebSocket(target, protocols) : new WebSocket(target));
    let socket: WebSocket;
    try {
      socket = factory(url);
    } catch (reason) {
      const error =
        reason instanceof Error ? reason : new Error(String(reason));
      this.setStatus("error");
      this.emitError(error);
      throw error;
    }
    this.socket = socket;

    socket.onmessage = (event) => {
      if (this.socket === socket) this.handleMessage(event.data);
    };

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        const error = new Error(
          "Connection timed out. Check that Octos is running and the server address is reachable.",
        );
        reject(error);
        if (this.socket !== socket) return;
        this.socket = null;
        this.emitError(error);
        this.setStatus("error");
        try {
          socket.close(1000, "connection timeout");
        } catch {
          /* Already closed. */
        }
      }, this.options.connectTimeoutMs ?? 15_000);
      socket.onopen = () => {
        clearTimeout(timeout);
        if (settled) return;
        if (this.socket !== socket) {
          if (!settled)
            reject(new Error("Octos UI Protocol connection replaced"));
          settled = true;
          return;
        }
        settled = true;
        this.setStatus("connected");
        resolve();
      };
      socket.onerror = () => {
        clearTimeout(timeout);
        const error = new Error(
          "Could not open the Octos UI Protocol connection",
        );
        if (this.socket !== socket) {
          if (!settled) reject(error);
          settled = true;
          return;
        }
        this.emitError(error);
        this.setStatus("error");
        if (!settled) {
          settled = true;
          reject(error);
        }
      };
      socket.onclose = (event) => {
        clearTimeout(timeout);
        const error = new OctosUiConnectionClosedError(event);
        // disconnect() may already have started another connection on this
        // client. The old close still rejects its own pending connect, but
        // cannot reject RPCs or change state on the replacement transport.
        if (this.socket !== socket) {
          if (!settled) reject(error);
          settled = true;
          return;
        }
        this.socket = null;
        this.rejectPending(error);
        if (!settled) {
          settled = true;
          this.setStatus("error");
          reject(error);
        } else if (this.currentStatus !== "error") {
          this.setStatus("disconnected");
        }
      };
    });
  }

  disconnect(): void {
    const socket = this.socket;
    this.socket = null;
    this.rejectPending(new Error("Octos UI Protocol client disconnected"));
    if (socket && socket.readyState < 2)
      socket.close(1000, "client disconnect");
    this.setStatus("disconnected");
  }

  private request(
    method: string,
    params: unknown,
    timeoutMs = this.options.requestTimeoutMs,
    turnStart?: { sessionId: string; clientTurnId: string },
  ): Promise<unknown> {
    const socket = this.socket;
    if (
      this.currentStatus !== "connected" ||
      socket === null ||
      socket.readyState !== 1
    ) {
      return Promise.reject(
        new Error("Octos UI Protocol connection is not ready"),
      );
    }

    const id = String(this.nextRequestId++);
    return new Promise<unknown>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        if (turnStart) this.timedOutTurnStarts.set(id, turnStart);
        this.markRequestSettled(id);
        reject(new OctosUiRequestTimeoutError(method));
      }, timeoutMs);

      this.pending.set(id, {
        method,
        resolve,
        reject,
        timeout,
        ...(turnStart ? { turnStart } : {}),
      });

      try {
        const frame = JSON.stringify(createRequest(id, method, params));
        if (
          this.isSlimServer &&
          method === NOTEBOOK_METHODS.SOURCE_ADD &&
          new TextEncoder().encode(frame).byteLength > MAX_V2_TEXT_FRAME_BYTES
        ) {
          throw new Error(
            "The extracted source exceeds the server’s 1 MiB message limit. Split the document and import each part separately.",
          );
        }
        socket.send(frame);
      } catch (reason) {
        clearTimeout(timeout);
        this.pending.delete(id);
        reject(reason instanceof Error ? reason : new Error(String(reason)));
      }
    });
  }

  private recordTurnIdAlias(
    sessionId: string,
    clientTurnId: string,
    serverTurnId: string,
  ): void {
    this.turnIdAliases.set(serverTurnId, clientTurnId);
    this.clientToServerTurnId.set(clientTurnId, serverTurnId);
    if (this.pendingTurnAliases.get(sessionId) === clientTurnId) {
      this.pendingTurnAliases.delete(sessionId);
    }
  }

  openSession(params: SessionOpenParams): Promise<SessionOpenResult> {
    const wireParams =
      this.isSlimServer && params.cwd
        ? {
            ...params,
            workspace_root: params.cwd,
          }
        : params;
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_OPEN,
      wireParams,
      async (value) => {
        const parsed = (await import("./session.ts")).parseSessionOpenResult(
          value,
          this.lastCapabilities ?? undefined,
        );
        if (
          parsed?.opened.capabilities?.version.protocol ===
          UI_PROTOCOL_V2.protocol
        ) {
          this.isSlimServer = true;
        }
        return parsed;
      },
    );
  }

  async hydrateSession(
    params: SessionHydrateParams,
  ): Promise<SessionHydrateResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_HYDRATE,
      params,
      async (value) => {
        if (
          this.isSlimServer &&
          isRecord(value) &&
          Array.isArray(value.messages)
        ) {
          this.sessionTokens.delete(params.session_id);
          this.addSessionTokens(
            params.session_id,
            value.messages.map((message) =>
              isRecord(message) ? message.usage : undefined,
            ),
          );
        }
        return (await import("./hydrate.ts")).parseSessionHydrateResult(value);
      },
    );
  }

  /**
   * Adds turn usage to the session's sum and announces it the way 2.x Core
   * did (`progress/updated` token_cost_update). Octos 3.0 counts cached
   * prompt tokens apart from input; the composer counts them as input.
   */
  private addSessionTokens(sessionId: string, usages: unknown[]): void {
    const sum = this.sessionTokens.get(sessionId) ?? {};
    let changed = false;
    for (const usage of usages) {
      if (!isRecord(usage)) continue;
      for (const key of [
        "input_tokens",
        "output_tokens",
        "cache_read_tokens",
        "cache_write_tokens",
      ])
        if (typeof usage[key] === "number")
          sum[key] = (sum[key] ?? 0) + usage[key];
      changed = true;
    }
    if (!changed) return;
    this.sessionTokens.set(sessionId, sum);
    const notification = this.sessionTokenCost(sessionId)!;
    for (const listener of this.notificationListeners) listener(notification);
  }

  /**
   * The session's token sum so far, as 2.x announced it. A session that is
   * still opening drops the announcement, so it reads this once hydrated.
   */
  sessionTokenCost(sessionId: string) {
    const sum = this.sessionTokens.get(sessionId);
    if (!sum) return null;
    return {
      jsonrpc: "2.0" as const,
      method: CORE_UI_METHODS.PROGRESS_UPDATED,
      params: {
        session_id: sessionId,
        metadata: {
          kind: "token_cost_update",
          token_cost: {
            ...sum,
            input_tokens:
              (sum.input_tokens ?? 0) + (sum.cache_read_tokens ?? 0),
          },
        },
      },
    };
  }

  async startTurn(params: TurnStartParams): Promise<unknown> {
    if (!this.isSlimServer) {
      return this.request(CORE_UI_METHODS.TURN_START, params);
    }
    const text = Array.isArray(params.input)
      ? params.input
          .map((item) => (typeof item.text === "string" ? item.text : ""))
          .join("\n")
      : String(params.input ?? "");
    const media = (params.media ?? []).map((item) => {
      const rec = item as unknown as Record<string, unknown>;
      const handle =
        typeof rec.handle === "string"
          ? rec.handle
          : typeof rec.path === "string"
            ? rec.path
            : "";
      const filename =
        typeof rec.filename === "string"
          ? rec.filename
          : handle.split("/").pop() || "file";
      const mimeType =
        typeof rec.mime_type === "string" && rec.mime_type
          ? rec.mime_type
          : typeof rec.mime === "string" && rec.mime
            ? rec.mime
            : undefined;
      const sizeBytes =
        typeof rec.size_bytes === "number" &&
        Number.isSafeInteger(rec.size_bytes) &&
        rec.size_bytes >= 0
          ? rec.size_bytes
          : undefined;
      return {
        handle,
        filename,
        ...(mimeType ? { mime_type: mimeType } : {}),
        ...(sizeBytes !== undefined ? { size_bytes: sizeBytes } : {}),
      };
    });
    // An omitted composer selection means profile default. On v2 the wire
    // must reset explicitly or a previous session override stays in force.
    const effort =
      params.reasoning_effort ??
      (supportsFeature(this.lastCapabilities ?? undefined, TURN_EFFORT_DEFAULT)
        ? "default"
        : undefined);
    this.pendingTurnAliases.set(params.session_id, params.turn_id);
    try {
      const result = await this.request(
        CORE_UI_METHODS.TURN_START,
        {
          session_id: params.session_id,
          input: text,
          ...(effort ? { effort } : {}),
          ...(media.length ? { media } : {}),
          ...(params.grounding_mode
            ? { grounding_mode: params.grounding_mode }
            : {}),
          ...(params.source_ids ? { source_ids: [...params.source_ids] } : {}),
        },
        this.options.requestTimeoutMs,
        { sessionId: params.session_id, clientTurnId: params.turn_id },
      );
      if (isRecord(result) && typeof result.turn_id === "string") {
        this.recordTurnIdAlias(
          params.session_id,
          params.turn_id,
          result.turn_id,
        );
      } else if (
        this.pendingTurnAliases.get(params.session_id) === params.turn_id
      ) {
        this.pendingTurnAliases.delete(params.session_id);
      }
      return result;
    } catch (error) {
      // A local timeout does not prove rejection: the server may still emit
      // notifications or a late turn/start reply for this turn, so keep the
      // pending alias until the server binds or rejects it, or the socket closes.
      if (
        !(error instanceof OctosUiRequestTimeoutError) &&
        this.pendingTurnAliases.get(params.session_id) === params.turn_id
      ) {
        this.pendingTurnAliases.delete(params.session_id);
      }
      throw error;
    }
  }

  getTurnState(params: TurnStateGetParams): Promise<TurnStateGetResult> {
    const slim = this.isSlimServer;
    const waitingForStart =
      slim && this.pendingTurnAliases.get(params.session_id) === params.turn_id;
    return this.validatedRequest(
      CORE_UI_METHODS.TURN_STATE_GET,
      slim ? { session_id: params.session_id } : params,
      async (value) => {
        const { parseTurnStateGetResult } = await import("./turn-state.ts");
        let serverTurnId = this.clientToServerTurnId.get(params.turn_id);
        if (
          waitingForStart &&
          isRecord(value) &&
          value.state === undefined &&
          typeof value.running === "boolean"
        ) {
          if (value.session_id !== params.session_id) return null;
          const active =
            value.running && typeof value.active_turn_id === "string"
              ? value.active_turn_id
              : undefined;
          // A start reply or event can arrive while this snapshot is in flight.
          // A stale snapshot cannot replace that binding or declare it complete.
          if (
            !serverTurnId &&
            active &&
            this.pendingTurnAliases.get(params.session_id) === params.turn_id &&
            !this.turnIdAliases.has(active)
          ) {
            this.recordTurnIdAlias(params.session_id, params.turn_id, active);
            serverTurnId = active;
          }
          if (!serverTurnId || serverTurnId !== active) {
            return {
              session_id: params.session_id,
              turn_id: params.turn_id,
              state: "unknown",
              committed_seqs: [],
            };
          }
        }
        const result = parseTurnStateGetResult(
          value,
          slim ? (serverTurnId ?? params.turn_id) : undefined,
        );
        if (!result || result.session_id !== params.session_id) return null;
        if (slim) {
          const normalizedTurnId =
            result.turn_id === serverTurnId ? params.turn_id : result.turn_id;
          return normalizedTurnId === params.turn_id
            ? { ...result, turn_id: params.turn_id }
            : null;
        }
        return result.turn_id === params.turn_id ? result : null;
      },
    );
  }

  async snapshotShares(
    sessionId: string,
    capabilities: UiProtocolCapabilities,
  ) {
    const { snapshotShareCommands } = await import("./snapshot-shares.ts");
    return snapshotShareCommands(
      this.invoke,
      sessionId,
      capabilities,
      this.options.endpoint,
    );
  }

  /** Authenticated blob transfer stays separate from the WebSocket RPC wire. */
  async mediaCommands(
    sessionId: string,
    profileId: string,
    capabilities: UiProtocolCapabilities,
  ) {
    const { createMediaCommands } = await import("./media.ts");
    return createMediaCommands({
      endpoint: this.options.endpoint,
      ...(this.options.token === undefined
        ? {}
        : { token: this.options.token }),
      sessionId,
      profileId,
      capabilities,
      isSlimServer: this.isSlimServer,
    });
  }

  /** Core #1376 usage ledger: authenticated REST beside the RPC wire. */
  /** The workspace file tree (T-0416's session/files.list tree fields). */
  async sessionFilesCommands(sessionId: string) {
    const { listWorkspaceTree } = await import("./session-files.ts");
    return {
      list: (prefix: string, cursor?: string) =>
        listWorkspaceTree(
          (method, params) => this.request(method, params),
          sessionId,
          {
            prefix,
            ...(this.isSlimServer && prefix ? { path: prefix } : {}),
            ...(cursor ? { cursor } : {}),
          },
        ),
    };
  }

  /** Authenticated multimodal proxy (ASR, TTS, voice cloning, podcast, image gen). */
  async mediaProxyCommands() {
    const { createMediaProxyCommands } = await import("./media-proxy.ts");
    return createMediaProxyCommands({
      endpoint: this.options.endpoint,
      ...(this.options.token === undefined
        ? {}
        : { token: this.options.token }),
    });
  }

  /** Native IM channel bridge management (Feishu, WeCom, Slack, Telegram). */
  async imChannelCommands() {
    const { createImChannelCommands } = await import("./im-channels.ts");
    return createImChannelCommands({
      endpoint: this.options.endpoint,
      ...(this.options.token === undefined
        ? {}
        : { token: this.options.token }),
    });
  }

  /** Official opt-in extension management (`octos ext list/install/remove`). */
  async extensionCommands() {
    const { createExtensionCommands } = await import("./extensions.ts");
    return createExtensionCommands({
      endpoint: this.options.endpoint,
      ...(this.options.token === undefined
        ? {}
        : { token: this.options.token }),
    });
  }

  /** Session-scoped OASP v0.3.0 semantic KV & anchor management (`oasp.semantic.v1`). */
  async oaspAnchorCommands() {
    const { createOaspAnchorCommands } = await import("./oasp-anchors.ts");
    return createOaspAnchorCommands({
      endpoint: this.options.endpoint,
      ...(this.options.token === undefined
        ? {}
        : { token: this.options.token }),
    });
  }

  /** Session-scoped Notebook sources, retrieval, and notes (`notebook.v1`). */
  async notebookCommands(sessionId: string) {
    const { createNotebookCommands } = await import("./notebook.ts");
    return createNotebookCommands(this.invoke, sessionId);
  }

  /** Core's administration routes, beside the RPC wire (RFC octos#3456). */
  async adminCommands() {
    const { createAdminCommands } = await import("./admin.ts");
    return createAdminCommands({
      endpoint: this.options.endpoint,
      ...(this.options.token === undefined
        ? {}
        : { token: this.options.token }),
    });
  }

  interruptTurn(sessionId: string, turnId: string): Promise<unknown> {
    const serverTurnId = this.clientToServerTurnId.get(turnId) ?? turnId;
    return this.request(CORE_UI_METHODS.TURN_INTERRUPT, {
      session_id: sessionId,
      turn_id: serverTurnId,
    });
  }

  respondApproval(
    params: ApprovalRespondParams,
  ): Promise<ApprovalRespondResult> {
    if (this.isSlimServer) {
      const decision =
        params.decision === "approve"
          ? params.approval_scope === "session"
            ? "allow_session"
            : "allow_once"
          : "deny";
      return this.validatedRequest(
        CORE_UI_METHODS.APPROVAL_RESPOND,
        {
          session_id: params.session_id,
          request_id: params.approval_id,
          decision,
          ...(params.scope ? { scope: params.scope } : {}),
        },
        (value) =>
          isRecord(value) && value.ok === true
            ? {
                approval_id: params.approval_id,
                accepted: true,
                status: decision === "deny" ? "denied" : "approved",
                runtime_resumed: true,
              }
            : null,
      );
    }
    return this.validatedRequest(
      CORE_UI_METHODS.APPROVAL_RESPOND,
      params,
      async (value) =>
        (await loadInteractionResponses()).parseApprovalRespondResult(value),
    );
  }

  async respondConnectorField(params: ConnectorResponse): Promise<void> {
    const reply = await this.request(CONNECTOR_FORM_RESPOND, params);
    if (
      !isRecord(reply) ||
      reply.request_id !== params.request_id ||
      reply.status !== (params.action === "accept" ? "submitted" : "cancelled")
    ) {
      throw new Error("Unrecognized connector response receipt");
    }
  }

  respondUserQuestion(
    params: UserQuestionRespondParams,
  ): Promise<UserQuestionRespondResult> {
    if (this.isSlimServer) {
      return this.validatedRequest(
        CORE_UI_METHODS.USER_QUESTION_RESPOND,
        {
          session_id: params.session_id,
          request_id: params.question_id,
          answers: params.answers,
        },
        (value) =>
          isRecord(value) && value.ok === true
            ? {
                question_id: params.question_id,
                accepted: true,
                runtime_resumed: true,
              }
            : null,
      );
    }
    return this.validatedRequest(
      CORE_UI_METHODS.USER_QUESTION_RESPOND,
      params,
      async (value) =>
        (await loadInteractionResponses()).parseUserQuestionRespondResult(
          value,
        ),
    );
  }

  async listPermissionProfiles(
    params: PermissionProfileListParams,
  ): Promise<PermissionProfileListResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.PERMISSION_PROFILE_LIST,
      params,
      async (value) =>
        (await loadCodingResponses()).parsePermissionProfileListResult(
          value,
          params.session_id,
        ),
    );
  }

  async setPermissionProfile(
    params: PermissionProfileSetParams,
  ): Promise<PermissionProfileSetResult> {
    const wireParams = this.isSlimServer
      ? {
          session_id: params.session_id,
          profile: slimPermissionProfileId(params.update),
        }
      : params;
    return this.validatedRequest(
      CORE_UI_METHODS.PERMISSION_PROFILE_SET,
      wireParams,
      async (value) =>
        (await loadCodingResponses()).parsePermissionProfileSetResult(
          value,
          params.session_id,
        ),
    );
  }

  async getWorkspaceDiff(params: {
    session_id: string;
    session_ref?: string;
    profile_id?: string;
  }): Promise<DiffPreviewGetResult> {
    return this.validatedRequest(DIFF_WORKSPACE_GET, params, async (value) =>
      (await loadCodingResponses()).parseDiffPreviewGetResult(
        value,
        params.session_id,
      ),
    );
  }

  async getDiffPreview(
    params: DiffPreviewGetParams,
  ): Promise<DiffPreviewGetResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.DIFF_PREVIEW_GET,
      params,
      async (value) =>
        (await loadCodingResponses()).parseDiffPreviewGetResult(
          value,
          params.session_id,
          params.preview_id,
        ),
    );
  }

  async listTasks(params: TaskListParams): Promise<TaskListResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.TASK_LIST,
      params,
      async (value) => (await loadTaskResults()).parseTaskListResult(value),
    );
  }

  async cancelTask(params: TaskCancelParams): Promise<TaskCancelResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.TASK_CANCEL,
      params,
      async (value) => (await loadTaskResults()).parseTaskCancelResult(value),
    );
  }

  async readTaskOutput(
    params: TaskOutputReadParams,
  ): Promise<TaskOutputReadResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.TASK_OUTPUT_READ,
      params,
      async (value) =>
        (await loadTaskResults()).parseTaskOutputReadResult(value),
    );
  }

  async listTaskArtifacts(
    params: TaskArtifactListParams,
  ): Promise<TaskArtifactListResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.TASK_ARTIFACT_LIST,
      params,
      async (value) =>
        (await loadTaskResults()).parseTaskArtifactListResult(value),
    );
  }

  async readTaskArtifact(
    params: TaskArtifactReadParams,
  ): Promise<TaskArtifactReadResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.TASK_ARTIFACT_READ,
      params,
      async (value) =>
        (await loadTaskResults()).parseTaskArtifactReadResult(value),
    );
  }

  async readSessionStatus(sessionId: string): Promise<SessionStatusReadResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_STATUS_READ,
      { session_id: sessionId },
      async (value) =>
        (await loadSessionStatus()).parseSessionStatusReadResult(value),
    );
  }

  async readExecutionEnvironment(
    params: ExecutionEnvironmentReadParams,
  ): Promise<ExecutionEnvironmentResult> {
    return this.validatedRequest(
      SESSION_EXECUTION_ENVIRONMENT_READ,
      params,
      async (value) =>
        (
          await import("./execution-environment.ts")
        ).parseExecutionEnvironmentResult(value),
    );
  }

  /** Octos 3.0 `session/search`: title and message text across the profile's sessions. */
  async searchSessions(query: string, limit = 20) {
    const value = await this.request("session/search", { query, limit });
    const hits = isRecord(value) && Array.isArray(value.hits) ? value.hits : [];
    return hits.filter(isRecord).flatMap((hit) =>
      typeof hit.session_id === "string" && typeof hit.snippet === "string"
        ? [
            {
              sessionId: hit.session_id,
              inMessage: hit.matched_in === "message",
              // The server marks the matched words **like this**.
              snippet: hit.snippet.replaceAll("**", ""),
            },
          ]
        : [],
    );
  }

  async searchSessionHistory(params: HistorySearchParams) {
    return this.validatedRequest(SESSION_HISTORY_SEARCH, params, (value) =>
      parseHistoryPage(value, params),
    );
  }

  async listSessions(
    params: SessionListParams = {},
  ): Promise<SessionListResult> {
    const { cwd, profile_id } = params;
    // Octos 3.0 lists by `workspace_root` and returns every profile's
    // sessions, opened-but-empty ones too; keeping this profile's sessions
    // that have messages attests the scope 2.x Core attested.
    const scoped = this.isSlimServer && cwd && profile_id;
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_LIST,
      scoped ? { workspace_root: cwd } : params,
      async (value) =>
        (await loadWorkspaceResults()).parseSessionListResult(
          scoped && isRecord(value) && Array.isArray(value.sessions)
            ? {
                sessions: value.sessions.filter(
                  (row) =>
                    isRecord(row) &&
                    row.profile_id === profile_id &&
                    row.message_count !== 0,
                ),
                workspace_root: cwd,
                profile_id,
              }
            : value,
        ),
    );
  }

  async listConfigCapabilities(): Promise<ConfigCapabilitiesListResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.CONFIG_CAPABILITIES_LIST,
      {},
      async (value) => {
        const parsed = (
          await loadWorkspaceResponses()
        ).parseConfigCapabilitiesListResult(value);
        if (parsed) {
          this.lastCapabilities = parsed.capabilities;
          const isFlatSlimPayload =
            isRecord(value) &&
            isRecord(value.capabilities) &&
            value.capabilities.version === undefined &&
            typeof value.capabilities.protocol === "string";
          this.isSlimServer =
            parsed.capabilities.version.protocol === UI_PROTOCOL_V2.protocol ||
            isFlatSlimPayload;
        }
        return parsed;
      },
    );
  }

  async createLocalProfile(
    params: LocalProfileCreateParams,
  ): Promise<LocalProfileCreateResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LOCAL_CREATE,
      params,
      async (value) =>
        (await loadOnboardingResponses()).parseLocalProfileCreateResult(value),
    );
  }

  /**
   * Stop the connected `octos serve`, exactly as Ctrl+C would — for every
   * client connected to it, cancelling their running turns. Resolves once the
   * server has acknowledged; the connection then closes as it shuts down.
   * Only a local `--solo` HTTP server offers this: check
   * `supportsMethod(capabilities, APPUI_SERVER_METHODS.SHUTDOWN)` first.
   */
  async stopServer(): Promise<{ stopping: true }> {
    return this.validatedRequest(APPUI_SERVER_METHODS.SHUTDOWN, {}, (value) =>
      isRecord(value) && (value.stopping === true || value.ok === true)
        ? { stopping: true as const }
        : null,
    );
  }

  /**
   * The connected Core's own version (`system/status.get`), or null when it
   * does not report one. Check `supportsMethod(capabilities,
   * CORE_UI_METHODS.SYSTEM_STATUS_GET)` first.
   */
  async readServerVersion(): Promise<string | null> {
    return this.validatedRequest(
      CORE_UI_METHODS.SYSTEM_STATUS_GET,
      {},
      (value) => {
        if (!isRecord(value)) return null;
        const status = isRecord(value.status) ? value.status : {};
        const version =
          typeof status.version === "string" ? status.version.trim() : "";
        return { version: version || null };
      },
    ).then((result) => result.version);
  }

  readSessionInstructions(sessionId: string) {
    return this.validatedRequest(
      INSTRUCTIONS_READ,
      { session_id: sessionId },
      parseInstructionSources,
    );
  }

  async resolveSessionCatalogReference(reference: string, signal: AbortSignal) {
    if (!reference || reference.length > 256) return null;
    const seen = new Set<string>();
    let cursor: string | undefined;
    do {
      signal.throwIfAborted();
      const page = await this.request("catalog/bootstrap", {
        limit: 100,
        cursor,
      });
      if (!isRecord(page) || !Array.isArray(page.sessions)) return null;
      const row = page.sessions.find(
        (item: unknown) => isRecord(item) && item.session_ref === reference,
      );
      if (isRecord(row) && isRecord(row.workspace)) {
        return [row.workspace.canonical_path, row.profile_id, row.session_id];
      }
      if (typeof page.next_cursor !== "string" || seen.has(page.next_cursor))
        return null;
      cursor = page.next_cursor;
      seen.add(cursor);
    } while (cursor);
    return null;
  }

  updateSessionInstructions(
    sessionId: string,
    scope: InstructionScope,
    expectedRevision: string,
    content: string,
  ) {
    return this.validatedRequest(
      INSTRUCTIONS_UPDATE,
      {
        session_id: sessionId,
        scope,
        expected_revision: expectedRevision,
        content,
      },
      (value) => {
        const source = isRecord(value)
          ? parseInstructionSource(value.source)
          : null;
        return source?.scope === scope && source.content === content
          ? source
          : null;
      },
    );
  }

  async listLocalModels() {
    return this.validatedRequest(LOCAL_MODELS_METHOD, {}, async (value) =>
      (await loadOnboardingResponses()).parseLocalModelInventory(value),
    );
  }

  async getLlmCatalog(): Promise<LlmCatalogResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_CATALOG,
      {},
      async (value) => (await loadNextLlm()).catalogFromNext(value),
    );
  }

  async listProfileModels(
    params: ProfileLlmListParams,
  ): Promise<ProfileLlmListResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_LIST,
      params.profile_id ? { profile_id: params.profile_id } : {},
      async (value) =>
        (await loadNextLlm()).sessionModelsFromNext(value, params.session_id),
    );
  }

  async readProfileLlmConfig(
    params: ProfileLlmConfigReadParams = {},
  ): Promise<ProfileLlmConfigResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_LIST,
      params.profile_id ? { profile_id: params.profile_id } : {},
      async (value) =>
        (await loadNextLlm()).configFromNext(value, params.profile_id ?? ""),
    );
  }

  /** Octos 3.0 has one default model per profile; the session follows it. */
  async selectProfileModel(
    params: ProfileLlmSelectParams,
  ): Promise<ProfileLlmSelectResult> {
    await this.request(APPUI_ONBOARDING_METHODS.PROFILE_LLM_SELECT, {
      ...(params.profile_id ? { profile_id: params.profile_id } : {}),
      model: params.model_id,
      ...(params.route_id ? { route_id: params.route_id } : {}),
    });
    return {
      session_id: params.session_id,
      selected: {
        model: params.model_id,
        provider: params.family_id,
        title: params.model_id,
        family: params.family_id,
        ...(params.route_id ? { route: params.route_id } : {}),
        selected: true,
        available: true,
      },
      applied: true,
    };
  }

  /** Drops one model from its route, and the route once it has none left. */
  async deleteProfileModel(
    params: ProfileLlmDeleteParams,
  ): Promise<ProfileLlmDeleteResult> {
    const next = await loadNextLlm();
    const route = next.savedRoute(
      await this.nextProfileModels(params.profile_id),
      params.route_id,
    );
    if (!route) throw new Error("That model is no longer configured.");
    const models = route.models.filter((model) => model !== params.model_id);
    if (models.length)
      await this.request(APPUI_ONBOARDING_METHODS.PROFILE_LLM_UPSERT, {
        ...route,
        ...(params.profile_id ? { profile_id: params.profile_id } : {}),
        models,
      });
    else
      await this.request(APPUI_ONBOARDING_METHODS.PROFILE_LLM_DELETE, {
        id: route.id,
        ...(params.profile_id ? { profile_id: params.profile_id } : {}),
      });
    const config = await this.readProfileLlmConfig(
      params.profile_id ? { profile_id: params.profile_id } : {},
    );
    return { ...config, applied: true };
  }

  async fetchLlmModels(
    params: LlmFetchModelsParams,
  ): Promise<LlmFetchModelsResult> {
    const next = await loadNextLlm();
    const saved = next.savedRoute(
      await this.nextProfileModels(params.profile_id),
      params.selection.route.route_id,
    );
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_FETCH_MODELS,
      next.probeParams(params, saved),
      (value) => next.fetchFromNext(value, params),
      LLM_PROBE_TIMEOUT_MS,
    );
  }

  async testLlmProfile(params: LlmProvisionParams): Promise<LlmTestResult> {
    const next = await loadNextLlm();
    const saved = next.savedRoute(
      await this.nextProfileModels(params.profile_id),
      params.selection.route.route_id,
    );
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_TEST,
      next.probeParams(params, saved),
      (value) => next.testFromNext(value, params.profile_id ?? ""),
      LLM_PROBE_TIMEOUT_MS,
    );
  }

  /** Adds the model to its saved route (or a new one), then makes it the default when asked. */
  async upsertLlmProfile(params: LlmProvisionParams): Promise<LlmUpsertResult> {
    const next = await loadNextLlm();
    const saved = next.savedRoute(
      await this.nextProfileModels(params.profile_id),
      params.selection.route.route_id,
      {
        provider: params.selection.route.api_type || params.selection.family_id,
        ...(params.selection.route.label
          ? { label: params.selection.route.label }
          : {}),
        ...(params.selection.route.base_url
          ? { baseUrl: params.selection.route.base_url }
          : {}),
      },
    );
    const model = params.selection.model_id;
    const models = saved?.models.includes(model)
      ? saved.models
      : [...(saved?.models ?? []), model];
    const result = await this.request(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_UPSERT,
      next.upsertParams(params, saved, models),
    );
    if (
      !isRecord(result) ||
      !isRecord(result.route) ||
      typeof result.route.id !== "string" ||
      !result.route.id
    ) {
      throw new Error("Octos did not return the saved model route.");
    }
    if (params.set_primary !== false)
      await this.request(APPUI_ONBOARDING_METHODS.PROFILE_LLM_SELECT, {
        ...(params.profile_id ? { profile_id: params.profile_id } : {}),
        model,
        route_id: result.route.id,
      });
    return { profile_id: params.profile_id ?? "", applied: true };
  }

  private async nextProfileModels(profileId: string | undefined) {
    return (await loadNextLlm()).readNextProfileModels(
      await this.request(
        APPUI_ONBOARDING_METHODS.PROFILE_LLM_LIST,
        profileId ? { profile_id: profileId } : {},
      ),
    );
  }

  /**
   * WEB-WORKSPACE-BROWSER-CONTRACT-5000 §1. `path: null` (or an empty path)
   * asks about the server's own working directory.
   */
  async listWorkspaceFolders(
    params: WorkspaceListParams,
  ): Promise<WorkspaceListResult> {
    return this.validatedRequest(
      APPUI_WORKSPACE_BROWSE_METHODS.WORKSPACE_LIST,
      params,
      async (value) =>
        (await loadWorkspaceBrowseResponses()).parseWorkspaceListResult(value),
    );
  }

  /**
   * WEB-WORKSPACE-BROWSER-CONTRACT-5000 §2. `created: false` is an idempotent
   * success — a directory of that name already existed.
   */
  async createWorkspaceFolder(
    params: WorkspaceCreateParams,
  ): Promise<WorkspaceCreateResult> {
    const wireParams = this.isSlimServer
      ? {
          path: `${params.parent.replace(/\/+$/, "")}/${params.name.replace(/^\/+/, "")}`,
        }
      : params;
    return this.validatedRequest(
      APPUI_WORKSPACE_BROWSE_METHODS.WORKSPACE_CREATE,
      wireParams,
      async (value) =>
        (await loadWorkspaceBrowseResponses()).parseWorkspaceCreateResult(
          value,
        ),
    );
  }

  async resolveLaunch(
    params: LaunchResolveParams,
  ): Promise<LaunchResolveResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.LAUNCH_RESOLVE,
      params,
      async (value) =>
        (await loadWorkspaceResults()).parseLaunchResolveResult(value),
    );
  }

  /** Provisional two-modes chat creation; see `CHAT_CREATE_METHOD`. */
  async createChat(params: ChatCreateParams): Promise<ChatCreateResult> {
    return this.validatedRequest(CHAT_CREATE_METHOD, params, async (value) =>
      (await loadWorkspaceResults()).parseChatCreateResult(value),
    );
  }

  async deleteSession(
    params: SessionDeleteParams,
  ): Promise<SessionDeleteResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_DELETE,
      params,
      async (value) =>
        (await loadWorkspaceResults()).parseSessionDeleteResult(value),
    );
  }

  async setSessionTitle(
    params: SessionTitleSetParams,
  ): Promise<SessionTitleSetResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_TITLE_SET,
      params,
      async (value) =>
        (await loadWorkspaceResults()).parseSessionTitleSetResult(value),
    );
  }

  async listSessionFiles(
    params: SessionFilesListParams,
  ): Promise<SessionFilesListResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_FILES_LIST,
      params,
      async (value) =>
        (await loadWorkspaceResults()).parseSessionFilesListResult(value),
    );
  }

  async readSessionFile(
    params: SessionFileReadParams,
  ): Promise<SessionFileReadResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_FILES_READ,
      params,
      async (value) =>
        (await import("./session.ts")).parseSessionFileReadResult(
          value,
          params.session_id,
        ),
    );
  }

  private async validatedRequest<Result>(
    method: string,
    params: unknown,
    parse: (value: unknown) => Result | null | Promise<Result | null>,
    timeoutMs?: number,
  ): Promise<Result> {
    // Dispatch NOW, before any decoder import resolves: request() sends
    // synchronously, so a mutation is never deferred across a module await
    // onto a later transport authority. The decoder loads after dispatch.
    const result = await this.request(method, params, timeoutMs);
    const parsed = await parse(result);
    if (!parsed) throw new Error(`${method} returned an invalid result`);
    return parsed;
  }

  private handleMessage(data: unknown): void {
    if (typeof data !== "string") {
      this.emitError(new Error("Octos UI Protocol sent a non-text frame"));
      return;
    }

    const frame = parseIncomingFrame(data);
    if (frame.kind === "invalid") {
      this.emitError(new Error(`Rejected protocol frame: ${frame.reason}`));
      return;
    }
    if (frame.kind === "notification") {
      const normalized = this.normalizeNotification(frame.value);
      for (const listener of this.notificationListeners) listener(normalized);
      const params = frame.value.params;
      if (
        this.isSlimServer &&
        (frame.value.method === CORE_UI_METHODS.TURN_COMPLETED ||
          frame.value.method === CORE_UI_METHODS.TURN_ERROR) &&
        isRecord(params) &&
        typeof params.session_id === "string" &&
        isRecord(params.payload)
      )
        this.addSessionTokens(params.session_id, [params.payload.usage]);
      return;
    }

    const id = frame.value.id;
    if (typeof id !== "string") {
      const message =
        frame.kind === "failure"
          ? frame.value.error.message
          : "Protocol response is missing a request id";
      this.emitError(new Error(message));
      return;
    }
    const pending = this.pending.get(id);
    if (!pending) {
      const timedOutStart = this.timedOutTurnStarts.get(id);
      if (timedOutStart) {
        this.timedOutTurnStarts.delete(id);
        if (
          frame.kind === "success" &&
          isRecord(frame.value.result) &&
          typeof frame.value.result.turn_id === "string"
        ) {
          this.recordTurnIdAlias(
            timedOutStart.sessionId,
            timedOutStart.clientTurnId,
            frame.value.result.turn_id,
          );
        } else if (
          frame.kind === "failure" &&
          this.pendingTurnAliases.get(timedOutStart.sessionId) ===
            timedOutStart.clientTurnId
        ) {
          this.pendingTurnAliases.delete(timedOutStart.sessionId);
        }
      }
      if (this.settledRequestIds.delete(id)) return;
      this.emitError(new Error(`Received response for unknown request ${id}`));
      return;
    }

    clearTimeout(pending.timeout);
    this.pending.delete(id);
    if (frame.kind === "success") pending.resolve(frame.value.result);
    else {
      pending.reject(
        new OctosUiProtocolError(
          frame.value.error.code,
          frame.value.error.message,
          frame.value.error.data,
          { method: pending.method, id },
        ),
      );
    }
  }

  private normalizeNotification(
    notification: RpcNotification,
  ): RpcNotification {
    const raw = notification.params;
    if (
      !isRecord(raw) ||
      typeof raw.event_type !== "string" ||
      !isRecord(raw.payload) ||
      typeof raw.session_id !== "string"
    ) {
      return notification;
    }
    const sessionId = raw.session_id;
    const rawTurnId = typeof raw.turn_id === "string" ? raw.turn_id : undefined;
    let turnId = rawTurnId;
    if (rawTurnId) {
      const aliased = this.turnIdAliases.get(rawTurnId);
      if (aliased) {
        turnId = aliased;
      } else {
        const pending = this.pendingTurnAliases.get(sessionId);
        if (pending) {
          this.recordTurnIdAlias(sessionId, pending, rawTurnId);
          turnId = pending;
        }
      }
    }
    const payload = raw.payload;
    const base: Record<string, unknown> = {
      session_id: sessionId,
      ...(turnId ? { turn_id: turnId } : {}),
    };
    switch (notification.method) {
      case CORE_UI_METHODS.MESSAGE_DELTA:
      case CORE_UI_METHODS.MESSAGE_REASONING_DELTA:
        return {
          ...notification,
          params: {
            ...base,
            text: typeof payload.delta === "string" ? payload.delta : "",
          },
        };
      case CORE_UI_METHODS.TOOL_STARTED:
        return {
          ...notification,
          params: {
            ...base,
            tool_call_id: payload.tool_call_id,
            tool_name: payload.name,
            arguments: payload.arguments,
          },
        };
      case CORE_UI_METHODS.TOOL_PROGRESS:
        return {
          ...notification,
          params: {
            ...base,
            tool_call_id: payload.tool_call_id,
            message: payload.output,
          },
        };
      case CORE_UI_METHODS.TOOL_COMPLETED:
        return {
          ...notification,
          params: {
            ...base,
            tool_call_id: payload.tool_call_id,
            tool_name: payload.name,
            output_preview: payload.output,
            success: payload.is_error !== true,
          },
        };
      case CORE_UI_METHODS.TURN_STARTED:
        return {
          ...notification,
          params: {
            ...base,
            timestamp: new Date().toISOString(),
          },
        };
      case CORE_UI_METHODS.TURN_COMPLETED: {
        const usage = isRecord(payload.usage) ? payload.usage : undefined;
        const totalIn = usage
          ? Number(usage.input_tokens ?? 0) +
            Number(usage.cache_read_tokens ?? 0)
          : undefined;
        return {
          ...notification,
          params: {
            ...base,
            ...(Array.isArray(payload.citations)
              ? { citations: payload.citations }
              : {}),
            ...(Array.isArray(payload.media) ? { media: payload.media } : {}),
            ...(usage
              ? {
                  // Cached prompt tokens are part of the input here, as in 2.x.
                  input_tokens: totalIn,
                  output_tokens: usage.output_tokens,
                  tokens_in: totalIn,
                  tokens_out: usage.output_tokens,
                  cache_read_tokens: usage.cache_read_tokens,
                  // Preserve raw OUP v2 usage (uncached input + semantic KV telemetry)
                  // so live TurnSummary matches hydrated session telemetry without
                  // double-counting cache_read_tokens.
                  usage,
                }
              : {}),
          },
        };
      }
      case CORE_UI_METHODS.TURN_ERROR: {
        const message =
          typeof payload.message === "string"
            ? payload.message
            : "Unknown server error";
        const bracketCode = /^\[([^\]]+)\]/.exec(message)?.[1]?.toLowerCase();
        const rawCode =
          typeof payload.code === "string"
            ? payload.code.toLowerCase()
            : bracketCode;
        const code =
          rawCode === "cancelled" ||
          rawCode === "canceled" ||
          rawCode === "interrupted"
            ? "interrupted"
            : rawCode;
        return {
          ...notification,
          params: {
            ...base,
            message,
            ...(code ? { code } : {}),
          },
        };
      }
      case CORE_UI_METHODS.APPROVAL_REQUESTED:
        return {
          ...notification,
          params: normalizeSlimApprovalPayload(payload, base) ?? {
            ...base,
            approval_id: payload.request_id,
            tool_name: payload.tool_name,
            title: payload.tool_name,
            body:
              typeof payload.summary === "string"
                ? payload.summary
                : String(payload.tool_name ?? "Approval"),
            typed_details: payload.input,
          },
        };
      case CORE_UI_METHODS.APPROVAL_DECIDED:
      case CORE_UI_METHODS.APPROVAL_AUTO_RESOLVED:
      case CORE_UI_METHODS.APPROVAL_CANCELLED:
        return {
          ...notification,
          params: {
            ...base,
            ...payload,
            approval_id: payload.request_id ?? payload.approval_id,
          },
        };
      case CORE_UI_METHODS.USER_QUESTION_REQUESTED:
        return {
          ...notification,
          params: normalizeSlimUserQuestionPayload(payload, base) ?? {
            ...base,
            ...payload,
          },
        };
      case "user_question/answered":
      case "user_question/cancelled":
        return {
          ...notification,
          params: {
            ...base,
            ...payload,
            question_id: payload.request_id ?? payload.question_id,
          },
        };
      case CORE_UI_METHODS.PLAN_UPDATED:
        return {
          ...notification,
          params: {
            ...base,
            items: Array.isArray(payload.steps) ? payload.steps : [],
          },
        };
      default:
        return {
          ...notification,
          params: { ...base, ...payload },
        };
    }
  }

  private rejectPending(error: Error): void {
    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timeout);
      this.markRequestSettled(id);
      pending.reject(error);
    }
    this.pending.clear();
    this.pendingTurnAliases.clear();
    this.timedOutTurnStarts.clear();
  }

  private markRequestSettled(id: string): void {
    this.settledRequestIds.add(id);
    this.settledRequestOrder.push(id);
    while (this.settledRequestOrder.length > 128) {
      const expired = this.settledRequestOrder.shift();
      if (expired) {
        this.settledRequestIds.delete(expired);
        this.timedOutTurnStarts.delete(expired);
      }
    }
  }

  private setStatus(status: ConnectionStatus): void {
    if (status === this.currentStatus) return;
    this.currentStatus = status;
    for (const listener of this.statusListeners) listener(status);
  }

  private emitError(error: Error): void {
    for (const listener of this.errorListeners) listener(error);
  }
}
import { OctosUiProtocolError } from "./protocol-error.ts";
export { OctosUiProtocolError } from "./protocol-error.ts";

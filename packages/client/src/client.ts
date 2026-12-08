import { teamManagementCommands } from "./team-management.ts";
import { createTeamSpendCommands } from "./team-spend.ts";
import {
  BACKGROUND_RUNS_FEATURE,
  BACKGROUND_RUN_LIST,
  BACKGROUND_RUN_RESUME,
  parseBackgroundRun,
  parseBackgroundRunPage,
  supportsBackgroundRuns,
} from "./background-runs.ts";
import {
  CONNECTOR_FORM_FEATURE,
  CONNECTOR_FORM_RESPOND,
  type ConnectorResponse,
} from "./connector-elicitation.ts";
import { supportsMethod } from "./interaction.ts";
import { RULES_FEATURE } from "./approval-rules.ts";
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
import * as bh from "./session-browser-handoff.ts";
import {
  SESSION_BROWSER_READ,
  SESSION_BROWSER_UNWATCH,
  SESSION_BROWSER_VIEW_FEATURE,
  SESSION_BROWSER_WATCH,
  parseSessionBrowserState,
  parseSessionBrowserUnwatchResult,
  parseSessionBrowserWatchResult,
  resolveSessionBrowserRef,
} from "./session-browser.ts";
import {
  STORAGE_CLEANUP_APPLY_METHOD,
  STORAGE_CLEANUP_FEATURE,
  STORAGE_CLEANUP_PREVIEW_METHOD,
  STORAGE_USAGE_FEATURE,
  STORAGE_USAGE_METHOD,
  parseStorageCleanupApplyResult,
  parseStorageCleanupPreviewResult,
  parseStorageUsageResult,
  type StorageCleanupPreviewParams,
  type StorageUsageParams,
} from "./storage.ts";
import { SESSION_BROWSER_AGENT_INPUT_FEATURE } from "./session-browser-agent-input.ts";
import { LOCAL_MODELS_METHOD } from "./onboarding-methods.ts";
import {
  bindDeliveredText,
  DELIVERED_TEXT_EDIT_FEATURE,
  DELIVERED_HTML_FEATURE,
} from "./delivered-text.ts";
import { bindTurnCommit, TURN_COMMIT_FEATURE } from "./turn-commit.ts";
import { APPUI_MEMORY_SESSION_SCOPE_FEATURE } from "./memory-methods.ts";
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
import { createRequest, isRecord, parseIncomingFrame } from "./rpc.ts";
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
import {
  SAMPLE_WORKSPACE_PREPARE,
  sampleWorkspaceReceipt,
  type SampleWorkspaceParams,
} from "./sample-workspace.ts";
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
const loadWorkspaceResponses = () => import("./workspace.ts");
const loadWorkspaceBrowseResponses = () => import("./workspace-browse.ts");
const loadWorkspaceResults = () => import("./workspace-results.ts");
const loadInteractionResponses = () => import("./interaction-responses.ts");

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
export const EXTERNAL_DRIVER_V1_UI_FEATURE = "external_driver_v1";

export const DEFAULT_UI_FEATURES = [
  TEAM_FEATURE,
  RULES_FEATURE,
  "spend.limits.v1",
  CONNECTOR_FORM_FEATURE,
  "catalog.bootstrap.v1",
  DELIVERED_TEXT_EDIT_FEATURE,
  DELIVERED_HTML_FEATURE,
  "cron.management.v1",
  TURN_COMMIT_FEATURE,
  CORE_UI_FEATURES.APPROVAL_TYPED_V1,
  CORE_UI_FEATURES.PANE_SNAPSHOTS_V1,
  CORE_UI_FEATURES.SESSION_WORKSPACE_CWD_V1,
  CORE_UI_FEATURES.SESSION_FILES_READ_V1,
  CORE_UI_FEATURES.AUXILIARY_REST_TO_WS_V1,
  APPUI_MEMORY_SESSION_SCOPE_FEATURE,
  CORE_UI_FEATURES.SESSION_HYDRATE_V1,
  CORE_UI_FEATURES.THREAD_GRAPH_V1,
  CORE_UI_FEATURES.TURN_STATE_GET_V1,
  CORE_UI_FEATURES.TURN_STEER_DROPPED_V1,
  CORE_UI_FEATURES.USER_QUESTION_V1,
  CORE_UI_FEATURES.PLAN_TODOS_V1,
  CORE_UI_FEATURES.PROJECTION_ENVELOPE_V2,
  CORE_UI_FEATURES.HARNESS_TASK_CONTROL_V1,
  CORE_UI_FEATURES.HARNESS_TASK_ARTIFACTS_V1,
  CORE_UI_FEATURES.CONTEXT_LIFECYCLE_V1,
  // Live `context/state_reported`: the prompt size the model is about to get
  // and the server's own compaction threshold, instead of the open-time value.
  CORE_UI_FEATURES.CONTEXT_STATE_V1,
  CORE_UI_FEATURES.REVIEW_START_V1,
  CORE_UI_FEATURES.CODING_AUTONOMY_V1,
  CORE_UI_FEATURES.CODING_AGENT_CONTROL_V1,
  CORE_UI_FEATURES.CODING_GOAL_RUNTIME_V1,
  CORE_UI_FEATURES.CODING_LOOP_RUNTIME_V1,
  CORE_UI_FEATURES.CODING_MONITOR_RUNTIME_V1,
  SKILL_ACTIONS_UI_FEATURE,
  SKILL_ACTION_JOBS_UI_FEATURE,
  SKILLS_REVIEWED_INSTALL_FEATURE,
  EXTERNAL_DRIVER_V1_UI_FEATURE,
  MCP_CONNECTOR_MANAGE_V1,
  SESSION_EXECUTION_ENVIRONMENT_FEATURE,
  "workspace.session_refs.v1",
  BACKGROUND_RUNS_FEATURE,
  SESSION_BROWSER_VIEW_FEATURE,
  bh.SESSION_BROWSER_HANDOFF_FEATURE,
  bh.SESSION_BROWSER_EFFECTS_FEATURE,
  SESSION_BROWSER_AGENT_INPUT_FEATURE,
  STORAGE_USAGE_FEATURE,
  STORAGE_CLEANUP_FEATURE,
  "snapshot.toggle.v1",
  "session.pending.v1",
  "server.doctor.v1",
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
    return createHistoryCommands(this.invoke, sessionId, capabilities);
  }

  async inspectionCommands(
    sessionId: string,
    profileId: string,
    capabilities: UiProtocolCapabilities,
    authority: object = this,
  ) {
    const { createInspectionCommands } = await import("./inspection.ts");
    return createInspectionCommands(
      this.invoke,
      { sessionId, profileId, authority },
      capabilities,
    );
  }

  async btwCommands(sessionId: string, capabilities: UiProtocolCapabilities) {
    const { createBtwCommands } = await import("./btw.ts");
    return createBtwCommands(this.invoke, sessionId, capabilities);
  }

  async steerCommands(sessionId: string, capabilities: UiProtocolCapabilities) {
    const { createSteerCommands } = await import("./steer.ts");
    return createSteerCommands(this.invoke, sessionId, capabilities);
  }

  async autonomyCommands(
    sessionId: string,
    capabilities: UiProtocolCapabilities,
  ) {
    const { createSessionAutonomyCommands } = await import("./autonomy.ts");
    return createSessionAutonomyCommands(this.invoke, sessionId, capabilities);
  }

  async externalDriverCommands(
    sessionId: string,
    profileId: string,
    capabilities: UiProtocolCapabilities,
    topic?: string,
  ) {
    const { createExternalDriverCommands } =
      await import("./external-driver.ts");
    return createExternalDriverCommands(this.invoke, sessionId, capabilities, {
      profileId,
      ...(topic === undefined ? {} : { topic }),
    });
  }

  async skillCommands(profileId: string, capabilities: UiProtocolCapabilities) {
    const { createSkillCommands } = await import("./skills.ts");
    return createSkillCommands(this.invoke, profileId, capabilities);
  }

  async skillActionCommands(
    profileId: string,
    sessionId: string,
    capabilities: UiProtocolCapabilities,
    sessionRef?: string,
  ) {
    const { createSkillActionCommands } = await import("./skill-actions.ts");
    return createSkillActionCommands(
      this.invoke,
      profileId,
      sessionId,
      capabilities,
      sessionRef,
    );
  }

  async memoryCommands(
    capabilities: UiProtocolCapabilities,
    sessionId?: string,
  ) {
    const { createMemoryCommands } = await import("./memory.ts");
    return createMemoryCommands(this.invoke, capabilities, sessionId);
  }

  teamManagementCommands() {
    return teamManagementCommands(this.invoke);
  }

  teamSpendCommands() {
    return createTeamSpendCommands((method, params) =>
      this.invoke.request(method, params),
    );
  }

  teamCommands() {
    return teamCommandsRef(this.invoke);
  }

  async approvalRuleCommands(
    sessionId: string,
    capabilities: UiProtocolCapabilities,
    sessionRef?: string,
  ) {
    const { createRuleCommands } = await import("./approval-rules.ts");
    return createRuleCommands(this.invoke, sessionId, capabilities, sessionRef);
  }

  readImStatus() {
    return this.validatedRequest("im/status/get", {}, async (value) =>
      (await import("./im-status.ts")).parseImStatus(value),
    );
  }

  async notificationCommands(capabilities: UiProtocolCapabilities) {
    const { createNotificationCommands } =
      await import("./notification-subscriptions.ts");
    return createNotificationCommands(this.invoke, capabilities);
  }

  /** Everything waiting on a person, across sessions (`session.pending.v1`). */
  async pendingSessions() {
    const { listPendingSessions } = await import("./pending-inbox.ts");
    return listPendingSessions(this.invoke);
  }

  /** `octos doctor --json` run by the server (admin only; can take ~2 min). */
  async runDoctor() {
    const { SERVER_DOCTOR_RUN, parseDoctorReport } =
      await import("./doctor.ts");
    return this.validatedRequest(
      SERVER_DOCTOR_RUN,
      {},
      parseDoctorReport,
      130_000,
    );
  }

  async groupBindingCommands(capabilities: UiProtocolCapabilities) {
    const { createGroupBindingCommands } =
      await import("./im-group-bindings.ts");
    return createGroupBindingCommands(this.invoke, capabilities);
  }

  async sessionRemoteCommands(sessionId: string, sessionRef?: string) {
    const { createSessionRemoteCommands } = await import("./remote-pr.ts");
    return createSessionRemoteCommands(this.invoke, sessionId, sessionRef);
  }

  async cronCommands(capabilities: UiProtocolCapabilities) {
    const { createCronCommands } = await import("./cron.ts");
    return createCronCommands(this.invoke, capabilities);
  }

  async researchCommands(
    profileId: string,
    capabilities: UiProtocolCapabilities,
  ) {
    const { createResearchCommands } = await import("./research.ts");
    return createResearchCommands(this.invoke, profileId, capabilities);
  }

  subscribeStatus(listener: (status: ConnectionStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.currentStatus);
    return () => this.statusListeners.delete(listener);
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
    const factory =
      this.options.webSocketFactory ??
      ((target: string) => new WebSocket(target));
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
        this.markRequestSettled(id);
        reject(new OctosUiRequestTimeoutError(method));
      }, timeoutMs);

      this.pending.set(id, {
        method,
        resolve,
        reject,
        timeout,
      });

      try {
        socket.send(JSON.stringify(createRequest(id, method, params)));
      } catch (reason) {
        clearTimeout(timeout);
        this.pending.delete(id);
        reject(reason instanceof Error ? reason : new Error(String(reason)));
      }
    });
  }

  openSession(params: SessionOpenParams): Promise<SessionOpenResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_OPEN,
      params,
      async (value) =>
        (await import("./session.ts")).parseSessionOpenResult(value),
    );
  }

  async hydrateSession(
    params: SessionHydrateParams,
  ): Promise<SessionHydrateResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_HYDRATE,
      params,
      async (value) =>
        (await import("./hydrate.ts")).parseSessionHydrateResult(value),
    );
  }

  startTurn(params: TurnStartParams): Promise<unknown> {
    return this.request(CORE_UI_METHODS.TURN_START, params);
  }

  getTurnState(params: TurnStateGetParams): Promise<TurnStateGetResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.TURN_STATE_GET,
      params,
      async (value) => {
        const result = (
          await import("./turn-state.ts")
        ).parseTurnStateGetResult(value);
        return result?.session_id === params.session_id &&
          result.turn_id === params.turn_id
          ? result
          : null;
      },
    );
  }

  /** Narrow, captured-owner peer commands; no public raw RPC surface. */
  async peerCommands(
    sessionId: string,
    profileId: string,
    capabilities: UiProtocolCapabilities,
    authority: object = this,
  ) {
    const { createPeerCommands } = await import("./peer-commands.ts");
    return createPeerCommands(
      this.invoke,
      { sessionId, profileId, authority },
      capabilities,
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
          { prefix, ...(cursor ? { cursor } : {}) },
        ),
    };
  }

  getProfileSpendLimits() {
    return this.validatedRequest(
      "spend/limits/get",
      { target: { kind: "profile" } },
      async (value) => (await import("./usage.ts")).readProfileLimits(value),
    );
  }

  setProfileSpendLimits(
    revision: number,
    limits: import("./usage.ts").ProfileSpendLimits,
  ) {
    return this.validatedRequest(
      "spend/limits/set",
      {
        target: { kind: "profile" },
        expected_revision: revision,
        limits,
      },
      async (value) => {
        const receipt = (await import("./usage.ts")).readProfileLimits(value);
        return receipt && receipt.revision >= revision ? receipt : null;
      },
    );
  }

  async usageCommands(profileId: string) {
    const { createUsageCommands } = await import("./usage.ts");
    return createUsageCommands({
      endpoint: this.options.endpoint,
      ...(this.options.token === undefined
        ? {}
        : { token: this.options.token }),
      profileId,
    });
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
    return this.request(CORE_UI_METHODS.TURN_INTERRUPT, {
      session_id: sessionId,
      turn_id: turnId,
    });
  }

  respondApproval(
    params: ApprovalRespondParams,
  ): Promise<ApprovalRespondResult> {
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
        (await loadCodingResponses()).parsePermissionProfileListResult(value),
    );
  }

  async setPermissionProfile(
    params: PermissionProfileSetParams,
  ): Promise<PermissionProfileSetResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.PERMISSION_PROFILE_SET,
      params,
      async (value) =>
        (await loadCodingResponses()).parsePermissionProfileSetResult(value),
    );
  }

  async getWorkspaceDiff(params: {
    session_id: string;
    session_ref?: string;
    profile_id?: string;
  }): Promise<DiffPreviewGetResult> {
    return this.validatedRequest(DIFF_WORKSPACE_GET, params, async (value) =>
      (await loadCodingResponses()).parseDiffPreviewGetResult(value),
    );
  }

  async createSessionWorktree(params: {
    session_id: string;
    session_ref?: string;
    branch?: string;
  }) {
    const wt = await import("./worktree.ts");
    return this.validatedRequest(wt.SESSION_WORKTREE_CREATE, params, (value) =>
      wt.parseSessionWorktreeStatusResult(value),
    );
  }

  async getSessionWorktreeStatus(params: {
    session_id: string;
    session_ref?: string;
  }) {
    const wt = await import("./worktree.ts");
    return this.validatedRequest(wt.SESSION_WORKTREE_STATUS, params, (value) =>
      wt.parseSessionWorktreeStatusResult(value),
    );
  }

  async handoffSessionWorktree(params: {
    session_id: string;
    session_ref?: string;
    mode: "merge" | "keep_branch";
    commit_message?: string;
    cleanup?: boolean;
  }) {
    const wt = await import("./worktree.ts");
    return this.validatedRequest(wt.SESSION_WORKTREE_HANDOFF, params, (value) =>
      wt.parseSessionWorktreeHandoffResult(value),
    );
  }

  async cleanupSessionWorktree(params: {
    session_id: string;
    session_ref?: string;
    force?: boolean;
    delete_branch?: boolean;
  }) {
    const wt = await import("./worktree.ts");
    return this.validatedRequest(wt.SESSION_WORKTREE_CLEANUP, params, (value) =>
      wt.parseSessionWorktreeCleanupResult(value),
    );
  }

  async estimateSnapshot(params: { session_id: string; session_ref?: string }) {
    const mod = await import("./snapshot-toggle.ts");
    return this.validatedRequest(
      mod.SNAPSHOT_ESTIMATE_METHOD,
      params,
      (value) => mod.parseSnapshotEstimateResult(value),
    );
  }

  async configureSnapshot(params: {
    session_id: string;
    session_ref?: string;
    enabled: boolean;
    take_initial?: boolean;
    max_bytes?: number;
  }) {
    const mod = await import("./snapshot-toggle.ts");
    return this.validatedRequest(
      mod.SNAPSHOT_CONFIGURE_METHOD,
      params,
      (value) => mod.parseSnapshotConfigureResult(value),
      120_000,
    );
  }

  async cancelSnapshot(params: { session_id: string; session_ref?: string }) {
    const mod = await import("./snapshot-toggle.ts");
    return this.validatedRequest(mod.SNAPSHOT_CANCEL_METHOD, params, (value) =>
      mod.parseSnapshotCancelResult(value),
    );
  }

  async getDiffPreview(
    params: DiffPreviewGetParams,
  ): Promise<DiffPreviewGetResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.DIFF_PREVIEW_GET,
      params,
      async (value) =>
        (await loadCodingResponses()).parseDiffPreviewGetResult(value),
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

  async searchSessionHistory(params: HistorySearchParams) {
    return this.validatedRequest(SESSION_HISTORY_SEARCH, params, (value) =>
      parseHistoryPage(value, params),
    );
  }

  async listSessions(
    params: SessionListParams = {},
  ): Promise<SessionListResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.SESSION_LIST,
      params,
      async (value) =>
        (await loadWorkspaceResults()).parseSessionListResult(value),
    );
  }

  async listConfigCapabilities(): Promise<ConfigCapabilitiesListResult> {
    return this.validatedRequest(
      CORE_UI_METHODS.CONFIG_CAPABILITIES_LIST,
      {},
      async (value) =>
        (await loadWorkspaceResponses()).parseConfigCapabilitiesListResult(
          value,
        ),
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
      isRecord(value) && value.stopping === true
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

  listBackgroundRuns(
    capabilities: UiProtocolCapabilities,
    sessionRef: string,
    cursor?: string,
  ) {
    if (!supportsBackgroundRuns(capabilities) || !sessionRef)
      throw new Error("Background runs are unavailable for this session");
    return this.validatedRequest(
      BACKGROUND_RUN_LIST,
      { session_ref: sessionRef, ...(cursor ? { cursor } : {}) },
      (value) => parseBackgroundRunPage(value, sessionRef),
    );
  }

  resumeBackgroundRun(
    capabilities: UiProtocolCapabilities,
    sessionRef: string,
    runId: string,
    revision: number,
    requestId: string,
  ) {
    if (
      !supportsBackgroundRuns(capabilities) ||
      !sessionRef ||
      !supportsMethod(capabilities, BACKGROUND_RUN_RESUME)
    )
      throw new Error("Background run resume is unavailable for this session");
    return this.validatedRequest(
      BACKGROUND_RUN_RESUME,
      {
        session_ref: sessionRef,
        run_id: runId,
        expected_revision: revision,
        request_id: requestId,
      },
      (value) => {
        const run = parseBackgroundRun(value, sessionRef);
        return run?.id === runId ? run : null;
      },
    );
  }

  readSessionInstructions(sessionId: string) {
    return this.validatedRequest(
      INSTRUCTIONS_READ,
      { session_id: sessionId },
      parseInstructionSources,
    );
  }

  resolveSessionBrowserRef(
    capabilities: UiProtocolCapabilities | null | undefined,
    params: {
      openedSessionRef?: string | undefined;
      profileId?: string | undefined;
      sessionId: string;
      cwd?: string | undefined;
    },
    signal?: AbortSignal,
  ) {
    return resolveSessionBrowserRef(
      { request: (method, body) => this.request(method, body) },
      capabilities,
      params,
      signal,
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

  readSessionBrowser(sessionRef: string) {
    return this.validatedRequest(
      SESSION_BROWSER_READ,
      { session_ref: sessionRef },
      (value) => parseSessionBrowserState(value, sessionRef),
    );
  }

  watchSessionBrowser(sessionRef: string) {
    return this.validatedRequest(
      SESSION_BROWSER_WATCH,
      { session_ref: sessionRef },
      (value) => parseSessionBrowserWatchResult(value, sessionRef),
    );
  }

  unwatchSessionBrowser(watchId: string) {
    return this.validatedRequest(
      SESSION_BROWSER_UNWATCH,
      { watch_id: watchId },
      (value) => parseSessionBrowserUnwatchResult(value, watchId),
    );
  }

  takeSessionBrowserControl(
    sessionRef: string,
    opts?: { private?: boolean; confirmedOrigin?: string | null },
  ) {
    return this.validatedRequest(
      bh.SESSION_BROWSER_CONTROL_TAKE,
      {
        session_ref: sessionRef,
        ...(opts?.private !== undefined ? { private: opts.private } : {}),
        ...(opts?.confirmedOrigin
          ? { confirmed_origin: opts.confirmedOrigin }
          : {}),
      },
      (v) => bh.parseSessionBrowserTakeResult(v, sessionRef),
    );
  }

  heartbeatSessionBrowserControl(sessionRef: string, leaseId: string) {
    return this.validatedRequest(
      bh.SESSION_BROWSER_CONTROL_HEARTBEAT,
      { session_ref: sessionRef, lease_id: leaseId },
      (v) => bh.parseSessionBrowserHeartbeatResult(v),
    );
  }

  returnSessionBrowserControl(
    sessionRef: string,
    leaseId: string,
    opts?: { resume?: boolean; confirmedOrigin?: string | null },
  ) {
    return this.validatedRequest(
      bh.SESSION_BROWSER_CONTROL_RETURN,
      {
        session_ref: sessionRef,
        lease_id: leaseId,
        ...(opts?.resume !== undefined ? { resume: opts.resume } : {}),
        ...(opts?.confirmedOrigin
          ? { confirmed_origin: opts.confirmedOrigin }
          : {}),
      },
      (v) => bh.parseSessionBrowserReturnResult(v, sessionRef),
    );
  }

  resumeSessionBrowserControl(
    sessionRef: string,
    opts?: { confirmedOrigin?: string | null },
  ) {
    return this.validatedRequest(
      bh.SESSION_BROWSER_CONTROL_RESUME,
      {
        session_ref: sessionRef,
        ...(opts?.confirmedOrigin
          ? { confirmed_origin: opts.confirmedOrigin }
          : {}),
      },
      (v) => bh.parseSessionBrowserResumeResult(v, sessionRef),
    );
  }

  sendSessionBrowserInput(p: bh.SessionBrowserInputParams) {
    return this.request(bh.SESSION_BROWSER_INPUT, {
      session_ref: p.sessionRef,
      lease_id: p.leaseId,
      browser_generation: p.browserGeneration,
      page_generation: p.pageGeneration,
      viewport: p.viewport,
      event: p.event,
    });
  }

  setSessionBrowserRememberLogin(sessionRef: string, remember: boolean) {
    return this.validatedRequest(
      bh.SESSION_BROWSER_LOGIN_SET,
      { session_ref: sessionRef, remember },
      (v) => bh.parseSessionBrowserLoginResult(v, sessionRef),
    );
  }

  forgetSessionBrowser(sessionRef: string) {
    return this.validatedRequest(
      bh.SESSION_BROWSER_FORGET,
      { session_ref: sessionRef },
      (v) => bh.parseSessionBrowserForgetResult(v, sessionRef),
    );
  }

  checkSessionBrowserEffect(sessionRef: string) {
    return this.validatedRequest(
      bh.SESSION_BROWSER_EFFECT_CHECK,
      { session_ref: sessionRef },
      (v) => bh.parseSessionBrowserEffectCheckResult(v, sessionRef),
    );
  }

  readStorageUsage(params: StorageUsageParams = {}) {
    const body: Record<string, string> = {};
    if (params.profile_id) body.profile_id = params.profile_id;
    if (params.session_id) body.session_id = params.session_id;
    return this.validatedRequest(STORAGE_USAGE_METHOD, body, (value) =>
      parseStorageUsageResult(value),
    );
  }

  previewStorageCleanup(params: StorageCleanupPreviewParams) {
    const body: Record<string, string> = { target: params.target };
    if (params.profile_id) body.profile_id = params.profile_id;
    if (params.session_id) body.session_id = params.session_id;
    return this.validatedRequest(
      STORAGE_CLEANUP_PREVIEW_METHOD,
      body,
      (value) => parseStorageCleanupPreviewResult(value),
    );
  }

  applyStorageCleanup(planId: string) {
    return this.validatedRequest(
      STORAGE_CLEANUP_APPLY_METHOD,
      { plan_id: planId },
      (value) => parseStorageCleanupApplyResult(value),
    );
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
      async (value) =>
        (await loadOnboardingResponses()).parseLlmCatalogResult(value),
    );
  }

  async listProfileModels(
    params: ProfileLlmListParams,
  ): Promise<ProfileLlmListResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_LIST,
      params,
      async (value) =>
        (await loadOnboardingResponses()).parseProfileLlmListResult(value),
    );
  }

  async readProfileLlmConfig(
    params: ProfileLlmConfigReadParams = {},
  ): Promise<ProfileLlmConfigResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_LIST,
      params,
      async (value) =>
        (await loadOnboardingResponses()).parseProfileLlmConfigResult(value),
    );
  }

  async selectProfileModel(
    params: ProfileLlmSelectParams,
  ): Promise<ProfileLlmSelectResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_SELECT,
      params,
      async (value) =>
        (await loadOnboardingResponses()).parseProfileLlmSelectResult(value),
    );
  }

  async deleteProfileModel(
    params: ProfileLlmDeleteParams,
  ): Promise<ProfileLlmDeleteResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_DELETE,
      params,
      async (value) =>
        (await loadOnboardingResponses()).parseProfileLlmDeleteResult(value),
    );
  }

  async fetchLlmModels(
    params: LlmFetchModelsParams,
  ): Promise<LlmFetchModelsResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_FETCH_MODELS,
      params,
      async (value) =>
        (await loadOnboardingResponses()).parseLlmFetchModelsResult(value),
      LLM_PROBE_TIMEOUT_MS,
    );
  }

  async testLlmProfile(params: LlmProvisionParams): Promise<LlmTestResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_TEST,
      params,
      async (value) =>
        (await loadOnboardingResponses()).parseLlmTestResult(value),
      LLM_PROBE_TIMEOUT_MS,
    );
  }

  async upsertLlmProfile(params: LlmProvisionParams): Promise<LlmUpsertResult> {
    return this.validatedRequest(
      APPUI_ONBOARDING_METHODS.PROFILE_LLM_UPSERT,
      params,
      async (value) =>
        (await loadOnboardingResponses()).parseLlmUpsertResult(value),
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
    return this.validatedRequest(
      APPUI_WORKSPACE_BROWSE_METHODS.WORKSPACE_CREATE,
      params,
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

  async prepareSampleWorkspace(params: SampleWorkspaceParams) {
    return this.validatedRequest(SAMPLE_WORKSPACE_PREPARE, params, (value) =>
      sampleWorkspaceReceipt(value, params),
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
        (await import("./session.ts")).parseSessionFileReadResult(value),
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
      for (const listener of this.notificationListeners) listener(frame.value);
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

  private rejectPending(error: Error): void {
    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timeout);
      this.markRequestSettled(id);
      pending.reject(error);
    }
    this.pending.clear();
  }

  private markRequestSettled(id: string): void {
    this.settledRequestIds.add(id);
    this.settledRequestOrder.push(id);
    while (this.settledRequestOrder.length > 128) {
      const expired = this.settledRequestOrder.shift();
      if (expired) this.settledRequestIds.delete(expired);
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

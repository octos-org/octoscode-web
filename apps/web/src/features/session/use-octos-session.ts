import { MCP_CHAT_CONSENT_FEATURE } from "@octos-org/octospace-client/inventory";
import {
  browserStorage,
  rememberTabTurn,
  wasTurnSentFromTab,
} from "../connection/preferences.ts";
import { OctosUiProtocolError } from "@octos-org/octospace-client";
import { isRecord } from "@octos-org/octospace-client/protocol";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";
import { type SessionConnectionInput } from "./connection-lifecycle.ts";
import { missingCodingSessionRequirements } from "./coding-capabilities.ts";
import {
  LaunchTransitionCoordinator,
  type LaunchTransitionLease,
} from "./launch-transition.ts";
import {
  isChatWorkspaceReservedError,
  launchFailureMessage,
  launchFailureNeedsModel,
} from "./launch-failure.ts";
import { bindWebSessionIdToProfile } from "./session-identity.ts";
import { findExistingWorkspaceSession } from "./workspace-recovery.ts";
import { SessionDeletionFence } from "./session-deletion-fence.ts";
import type {
  ActiveSessionAuthority,
  ActiveSessionDiagnostic,
  ActiveSessionRuntimeEvent,
  ActiveSessionRuntimeSnapshot,
} from "./active-session-runtime.ts";
import {
  foregroundAttentionTurns,
  type BackgroundTurnSnapshot,
} from "../attention/model.ts";
import type {
  SessionRecordManager,
  SessionRecord,
} from "./session-record-manager.ts";
import { isStudioAgentSessionId } from "../podcast/studio-session-id.ts";
import { LazySessionRecordManager } from "./lazy-session-record-manager.ts";
import {
  backgroundSessionState,
  type BackgroundSessionState,
} from "./background-session-status.ts";
import { sessionRuntimeScopeKey } from "./session-scope.ts";
import type {
  SessionInteractionRecord,
  SessionInteractionSnapshot,
} from "./session-interaction-ledger.ts";
import {
  SessionComposerDrafts,
  type ComposerRestore,
} from "./session-composer-drafts.ts";
import type { AttachmentDraftStore } from "../media/attachment-drafts.ts";
import type { ReasoningEffort } from "../reasoning/model.ts";
import type {
  HistoryBinding,
  HistoryBindingOptions,
} from "../history/history-binding.ts";
import type { NativeReviewBinding } from "../review/native-review.ts";
import type { ResumeBinding } from "../resume/resume-binding.ts";
import { useServerConnection } from "./use-server-connection.ts";
import {
  coreProtocolCompatibilityError,
  APPUI_ONBOARDING_METHODS,
  CORE_UI_FEATURES,
  CORE_UI_METHODS,
  type OctosUiClient,
  parseTokenCostUpdate,
  supportsFeature,
  supportsMethod,
  supportsTurnFollowUp,
  TURN_QUEUE_METHODS,
  TURN_STEER_ACTIVE_ONLY,
  type ApprovalDecision,
  type ApprovalRequested,
  type ApprovalScope,
  type ConnectionStatus,
  type LaunchResolveResult,
  type PermissionProfileUpdate,
  type PlanUpdated,
  type ProfileLlmModel,
  type RpcNotification,
  type SessionOpened,
  type SessionListEntry,
  type UiProtocolCapabilities,
  type UserQuestionAnswer,
  type UserQuestionRequested,
  type TurnMedia,
  WORK_MODE_UI_FEATURES,
} from "@octos-org/octospace-client/protocol";
import {
  useCodingSafety,
  type DiffReviewRuntimeState,
  type PermissionRuntimeState,
} from "../review/use-coding-safety.ts";
import {
  openPermissionChannel,
  PermissionTransitions,
} from "../review/permission-transitions.ts";
import type { TurnRecoveryState } from "../composer/use-turn-controller.ts";
import type {
  PromptTurn,
  PromptTurnQueueSnapshot,
} from "../composer/turn-queue.ts";
import type { NotebookTurnSelection } from "../notebook/use-notebook.ts";
import type { TimelineEntry } from "../timeline/model.ts";
import type { SessionRecoverySnapshot } from "./durable-session.ts";
import type { SessionRecordRecoveryResult } from "./session-record-manager.ts";
import { type WorkspaceProductState } from "../workspace/model.ts";
import {
  useWorkspaceProduct,
  type SessionMutationOutcome,
} from "../workspace/use-workspace-product.ts";
import {
  EMPTY_LAUNCH_RUNTIME,
  type LaunchRuntimeState,
} from "../workspace/launch-model.ts";
import {
  useOnboarding,
  type OnboardingRuntimeState,
  type OnboardingSubmission,
} from "../onboarding/use-onboarding.ts";
import {
  useModelSelection,
  type ModelSelectionRuntimeState,
} from "../models/use-model-selection.ts";
import type { ModelSettingsClient } from "../models/model-settings.ts";
import { errorMessage } from "../../shared/errors.ts";

import type { SessionFileChange } from "../side-panel/session-changes.ts";

const TURN_RECOVERY_NAVIGATION_MESSAGE =
  "Check the current turn status before switching Sessions, or disconnect in Settings.";

interface WorkspaceSessionOpenInput {
  sessionId: string;
  cwd: string;
  profileId?: string;
  resolveLaunch?: boolean;
  requireExactWorkspace?: boolean;
  /** When true and `launch/resolve` reports `resume`, open the newest existing session instead of creating a new empty one. */
  preferExisting?: boolean;
}

interface PendingWorkspaceNavigation {
  kind: "new-session" | "session";
  cwd: string;
  phase: "starting" | "restoring";
}

/**
 * A persistent background Session's visible state: its own queue is still
 * executable (a terminal event advances its FIFO while another Session is
 * selected) and it may hold an unread terminal/waiting signal.
 */
export interface BackgroundSessionSnapshot {
  sessionId: string;
  profileId: string;
  workspaceRoot: string;
  /** Background work state derived from the record's own live queue. */
  state: BackgroundSessionState;
  /** The retained record's own first prompt, used only for display naming. */
  firstPrompt: string | null;
  activeTurnId: string | null;
  queuedCount: number;
  unread: boolean;
  waiting: boolean;
  /** What the record is waiting on, for overviews that never select it. */
  waitingFor: BackgroundWaitingFor | null;
}

export interface BackgroundWaitingFor {
  kind: "approval" | "question";
  title: string;
  toolName: string | null;
}

/** A catalog session to keep live in the background (see watchSessions). */
export interface WatchedSessionRef {
  sessionId: string;
  profileId: string;
  workspaceRoot: string;
}

export interface ManagedBackgroundSessionHost {
  /**
   * Open or reuse a non-selected SessionRecord on the shared pooled transport
   * via the exact same `recordManager.openOnRecord` binding, hydrate, and
   * reconnect-recovery pipeline used by main conversations.
   */
  openSession(input: {
    sessionId: string;
    cwd: string;
    profileId?: string | undefined;
    signal?: AbortSignal | undefined;
  }): Promise<SessionRecord<OctosUiClient>>;
  /** Look up an already-retained SessionRecord by sessionId under the current authority. */
  getRecord(sessionId: string): SessionRecord<OctosUiClient> | null;
  /** Subscribe to SessionRecordManager and pooled-transport updates. */
  subscribe(listener: () => void): () => void;
  /** Evict one background SessionRecord cleanly without touching the pooled socket or selected Session. */
  evictSession(record: SessionRecord<OctosUiClient>): void;
  /** Current pooled transport status (`connected`, `reconnecting`, `disconnected`, etc.). */
  connectionStatus(): ConnectionStatus;
  /** Current authenticated scope tuple for isolating persisted Studio drafts. */
  scopeIdentity(): {
    endpoint: string;
    profileId: string;
    authorityEpoch: number;
  };
}

export interface PromptSubmissionOptions {
  queueOnly?: boolean;
  expectedSteerTurn?: string;
  onCompleted?: PromptTurn["onCompleted"];
}

export interface OctosSessionRuntime {
  connection: {
    status: ConnectionStatus;
    error: string | null;
    opened: SessionOpened | null;
    recovery: SessionRecoverySnapshot;
    diagnostics: readonly ActiveSessionDiagnostic[];
    capabilities: UiProtocolCapabilities | undefined;
    authenticated: boolean;
    restoreRejected: boolean;
    /**
     * T-0707: the startup restore target answered `unknown_session` — the
     * Session is gone. The App clears the stale persisted selection, forgets
     * the id, and reloads the listing, then acknowledges via the clear call.
     */
    restoreGoneSessionId: string | null;
    clearRestoreGone(): void;
    connected: boolean;
    closed: boolean;
    /**
     * The shared server transport itself, independent of any selected
     * Session: what an overview with nothing open reports as online/offline.
     */
    server: Pick<ActiveSessionRuntimeSnapshot, "phase" | "status" | "recovery">;
    /**
     * Non-fatal recovery notice for Sessions that failed while the live
     * Session survived. Null once dismissed or when nothing failed.
     */
    recoveryNotice: { message: string; failedSessionIds: string[] } | null;
    dismissRecoveryNotice: () => void;
    recoveryPending: boolean;
    retryRecovery: () => void;
    /** N90: clear a failed request's error once its notice was read. */
    dismissError: () => void;
    connect: (input: SessionConnectionInput) => void;
    restore: (input: SessionConnectionInput) => void;
    disconnect: () => void;
  };
  conversation: {
    timeline: TimelineEntry[];
    setTimeline: Dispatch<SetStateAction<TimelineEntry[]>>;
    queue: PromptTurnQueueSnapshot;
    dispatchingTurnId: string | null;
    turnRecovery: TurnRecoveryState | null;
    retryTurnRecovery: () => Promise<void>;
    continueWithoutTurn: () => void;
    interruptible: boolean;
    interruptingTurnId: string | null;
    enqueuePrompt: (text: string, options?: PromptSubmissionOptions) => boolean;
    redoRequest: (text: string, media: readonly TurnMedia[]) => boolean;
    canSendPendingNow: boolean;
    sendPendingNow: () => Promise<void>;
    cancelQueuedPrompt: (turnId: string) => boolean;
    canSteerQueued: (turn: PromptTurn) => boolean;
    steerQueued: (turnId: string, expectedTurnId: string) => boolean;
    canFollowUpQueued: (turn: PromptTurn) => boolean;
    followUpQueued: (turnId: string, expectedTurnId: string) => boolean;
    steeringEnabled: boolean;
    steerUnknown: boolean;
    retrySteerDelivery: () => void;
    canSteerInput: boolean;
    setSteeringEnabled(value: boolean | "toggle"): void;
    inputError: string | null;
    reasoningEffort: ReasoningEffort | undefined;
    setReasoningEffort(value: ReasoningEffort | undefined): void;
    showReasoning: boolean;
    setShowReasoning(value: boolean): void;
    attachments: AttachmentDraftStore | null;
    prepareAttachments(): Promise<AttachmentDraftStore | null>;
    /** An interrupted or unsent input for the selected Session. */
    interruptedPrompt: ComposerRestore | null;
    /** Drain it exactly once; null when nothing is pending. */
    takeInterruptedPrompt(): string | null;
    serverResuming: boolean;
    interrupt: () => Promise<void>;
  };
  interactions: {
    approval: ApprovalRequested | null;
    question: UserQuestionRequested | null;
    busy: boolean;
    error: string | null;
    respondApproval: (
      decision: ApprovalDecision,
      scope: ApprovalScope,
      scopeOverride?: string,
    ) => Promise<void>;
    respondQuestion: (answers: UserQuestionAnswer[]) => Promise<void>;
  };
  safety: {
    permission: PermissionRuntimeState;
    diffReview: DiffReviewRuntimeState;
    /** Files this Session's tools touched since this view opened it. */
    changes: readonly SessionFileChange[];
    turnChanges:
      ReadonlyMap<string, ReadonlyMap<string, string | null>> | undefined;
    refreshPermission: () => Promise<void>;
    /** The user asked: may also settle an unconfirmed change (T-0666). */
    rereadPermission: () => Promise<void>;
    /** Resolves whether the server confirmed it (receipt and readback). */
    updatePermission: (update: PermissionProfileUpdate) => Promise<boolean>;
    /** Any other SET for the open Session goes through the same gate. */
    gatePermissionSet: (
      client: OctosUiClient,
      sessionId: string,
      apply: () => Promise<void>,
    ) => Promise<boolean>;
    /** Live: the Session's permission change is not confirmed yet. */
    permissionHeld: (sessionId: string) => boolean;
    openDiffReview: (
      previewId?: string,
      scope?: "turn" | "workspace",
    ) => Promise<void>;
    closeDiffReview: () => void;
  };
  models: {
    state: ModelSelectionRuntimeState;
    refresh: () => Promise<void>;
    select: (model: ProfileLlmModel) => Promise<void>;
    management: {
      client: ModelSettingsClient | null;
      profileId: string;
      authorityKey: string;
      capabilities: UiProtocolCapabilities | undefined;
      available: boolean;
    };
  };
  work: {
    planAvailable: boolean;
    plan: PlanUpdated | null;
    finishedPlan: PlanUpdated | null;
  };
  workspaceProduct: {
    state: WorkspaceProductState;
    launch: LaunchRuntimeState;
    transitioning: boolean;
    openingSession: Pick<
      SessionConnectionInput,
      "cwd" | "profileId" | "sessionId"
    > | null;
    /**
     * Always null: selecting a persistent Session record never defers
     * navigation behind another Session's in-flight dispatch.
     */
    pendingNavigation: PendingWorkspaceNavigation | null;
    /** No-op: navigation is never deferred (see pendingNavigation). */
    cancelPendingNavigation: () => void;
    backgroundTurns: readonly BackgroundSessionSnapshot[];
    /**
     * Background (non-selected) records' live and last-terminal turns in the
     * attention tracker's shape; a turn whose outcome recovery could not
     * prove is reported failed.
     */
    attentionTurns: readonly BackgroundTurnSnapshot[];
    onboarding: OnboardingRuntimeState;
    refresh: () => Promise<void>;
    listWorkspaceSessions: (cwd: string) => Promise<SessionListEntry[]>;
    /**
     * Open the given catalog sessions as background records without selecting
     * them, so their approvals, questions and terminals are observed live
     * (the phone overview). Already-retained sessions are left alone; at most
     * MAX_WATCHED_SESSIONS are opened per call.
     */
    watchSessions: (refs: readonly WatchedSessionRef[]) => Promise<void>;
    switchSession: (sessionId: string) => Promise<WorkspaceOpenOutcome>;
    openSession: (
      input: WorkspaceSessionOpenInput,
    ) => Promise<WorkspaceOpenOutcome>;
    deleteSession: (sessionId: string) => Promise<SessionMutationOutcome>;
    evictSession: (sessionId: string) => void;
    renameSession: (
      sessionId: string,
      title: string,
    ) => Promise<SessionMutationOutcome>;
    chooseLaunchProfile: (profileId: string) => Promise<void>;
    cancelLaunch: () => void;
    retryOnboarding: () => Promise<void>;
    submitOnboarding: (submission: OnboardingSubmission) => Promise<void>;
  };
  /**
   * Scoped protocol access for feature modules (Context/Autonomy consume this
   * instead of `models.management.client`). The client is the CURRENT shared
   * transport; `authorityKey` pins the owning transport generation plus the
   * confirmed session/profile identity so async consumers can detect a
   * reconnect before acting.
   */
  protocol: {
    client: OctosUiClient | null;
    /** Local editor state follows the selected session across transport reconnects. */
    sessionScopeKey: string | undefined;
    authorityKey: string;
    sessionId: string;
    profileId: string;
    isCurrent(): boolean;
    currentTurnId(): string | null;
    claimConnectorRequest(turnId: string, id: string): boolean;
    refreshCapabilities(): Promise<void>;
    rehydrateActiveSession(): Promise<void>;
    historyBinding(
      applyPrefill?: HistoryBindingOptions["applyPrefill"],
      onForkOpened?: HistoryBindingOptions["onForkOpened"],
    ): Promise<HistoryBinding>;
    reviewBinding(): Promise<NativeReviewBinding>;
    resumeBinding(): Promise<ResumeBinding>;
    selectResumed(record: SessionRecord<OctosUiClient>): boolean;
    /** Shared SessionRecordManager host for non-selected Studio Agent sessions. */
    backgroundSessions: ManagedBackgroundSessionHost;
  };
}

export type WorkspaceOpenOutcome =
  | "opened"
  | "awaiting_choice"
  | "failed"
  // T-0707 (r9 F-01): the server answered `unknown_session` — the Session is
  // gone (its delete raced this tab's reload, or another tab deleted it).
  // Callers clear the stale persisted selection and reload the authoritative
  // listing instead of parking on the error.
  | "gone";

/** Empty FIFO mirror shown before any Session record is selected. */
const EMPTY_QUEUE: PromptTurnQueueSnapshot = {
  active: null,
  pending: [],
};
const EMPTY_INTERACTIONS: SessionInteractionSnapshot = {
  approval: null,
  question: null,
  busy: false,
  error: null,
};
const subscribeNone = () => () => undefined;

/** Background overviews open at most this many sessions per watch. */
const MAX_WATCHED_SESSIONS = 8;

function backgroundWaitingFor(
  record: SessionInteractionRecord | null,
): BackgroundWaitingFor | null {
  if (!record) return null;
  if (record.approval)
    return {
      kind: "approval",
      title: record.approval.title || record.title,
      toolName: record.approval.toolName || null,
    };
  if (record.question)
    return { kind: "question", title: record.title, toolName: null };
  return null;
}

function noopCancelPendingNavigation(): void {}

export function useOctosSession({
  twoModes = false,
  getNotebookGrounding,
}: {
  twoModes?: boolean;
  getNotebookGrounding?: (sessionId: string) => NotebookTurnSelection | null;
} = {}): OctosSessionRuntime {
  const notebookGroundingRef = useRef(getNotebookGrounding);
  notebookGroundingRef.current = getNotebookGrounding;
  const runtimeEventSinkRef = useRef<
    (event: ActiveSessionRuntimeEvent<OctosUiClient>) => void
  >(() => undefined);
  const serverConnection = useServerConnection({
    loadClientFactory: async () => {
      const { DEFAULT_UI_FEATURES, OctosUiClient } =
        await import("@octos-org/octospace-client/transport");
      // Core reports only the features a connection asks for, so the
      // two-modes flag also asks for the work mode and a folder per chat.
      // Without the flag the request list stays the client default.
      const features = twoModes
        ? [
            ...DEFAULT_UI_FEATURES,
            ...WORK_MODE_UI_FEATURES,
            MCP_CHAT_CONSENT_FEATURE,
          ]
        : undefined;
      return (config) =>
        new OctosUiClient({
          endpoint: config.endpoint,
          token: config.token,
          ...(features ? { features } : {}),
        });
    },
    validateServerCapabilities: assertCompatibleProtocol,
    validateSessionCapabilities: (capabilities) => {
      assertCompatibleProtocol(capabilities);
      assertCodingSessionContract(capabilities);
    },
    isFatalSessionError: (reason) =>
      isFatalSessionContractError(errorMessage(reason)),
    onEvent: (event) => runtimeEventSinkRef.current(event),
  });
  const activeRuntime = serverConnection.runtime;
  const candidateAbortRef = useRef<AbortController | null>(null);
  const candidateFailureRef = useRef<unknown>(null);
  const recoveryAbortRef = useRef<AbortController | null>(null);
  const [recoveryPending, setRecoveryPending] = useState(false);
  // The fatal message recovery put in `state.error`, so a later healthy recovery
  // can retire exactly that one.
  const recoveryErrorRef = useRef<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<{
    message: string;
    failedSessionIds: string[];
  } | null>(null);
  // The ownership authority: one persistent record per Session scope (managed
  // runtime + its own live queue + executable controller). Switching selects a
  // record; the previous record keeps running in the background. The pool
  // (useServerConnection's runtime) owns the single physical socket.
  const recordManagerRef =
    useRef<LazySessionRecordManager<OctosUiClient> | null>(null);
  // T-0666: a Session whose permission change is unconfirmed starts nothing.
  const [permissionTransitions] = useState(() => new PermissionTransitions());
  useEffect(
    () => permissionTransitions.connect(openPermissionChannel()),
    [permissionTransitions],
  );
  useEffect(
    () =>
      permissionTransitions.subscribe((sessionId) => {
        if (!permissionTransitions.blocked(sessionId))
          recordManagerRef.current?.releasePermissionHold(sessionId);
      }),
    [permissionTransitions],
  );
  // Stable AUTHENTICATED-scope epoch: bumped ONLY when the endpoint or auth
  // identity changes, NOT on a transport reconnect. Records keep this epoch so
  // an ordinary socket reconnect never invalidates their recovery.
  const authEpochRef = useRef(0);
  const watchAbortRef = useRef<AbortController | null>(null);
  const candidateSessionIdRef = useRef<string | null>(null);
  const deletionFenceRef = useRef(new SessionDeletionFence());
  const launchTransitionRef = useRef(
    new LaunchTransitionCoordinator<
      SessionConnectionInput,
      LaunchResolveResult
    >(),
  );
  const pendingRestoreConfigRef = useRef<SessionConnectionInput | null>(null);
  const resumeHydrateRef = useRef(false);
  const [restoreRejected, setRestoreRejected] = useState(false);
  // T-0707 (r9 F-01): the remembered Session answered `unknown_session` on
  // startup restore (its delete raced this tab's reload). App clears the
  // persisted selection and reloads the authoritative listing; the hook only
  // reports it.
  const [restoreGoneSessionId, setRestoreGoneSessionId] = useState<
    string | null
  >(null);
  const [transitioning, setTransitioning] = useState(false);
  const [backgroundTurns, setBackgroundTurns] = useState<
    readonly BackgroundSessionSnapshot[]
  >([]);
  const [attentionTurns, setAttentionTurns] = useState<
    readonly BackgroundTurnSnapshot[]
  >([]);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  // The POOL is the single physical socket (useServerConnection's runtime).
  // The SELECTED record supplies the product identity (Session id + workspace).
  // Before any Session is opened the pool's own authority is the fallback.
  const selectedRecord = () => recordManagerRef.current?.selected() ?? null;
  const currentAuthority = () => {
    const record = selectedRecord();
    return record
      ? record.runtime.currentAuthority()
      : activeRuntime.currentAuthority();
  };
  const currentClient = () => activeRuntime.currentAuthority()?.client ?? null;
  const currentSessionId = () =>
    selectedRecord()?.scope.sessionId ?? currentAuthority()?.sessionId ?? "";
  const activeReadSessionId = () => {
    const id = currentSessionId();
    return deletionFenceRef.current.isRetired(id) ? "" : id;
  };
  const currentCapabilities = () => currentAuthority()?.capabilities;
  // Turn receipts live in the tab envelope, keyed by the credential this tab
  // signed in with. A record's config never carries it (a record recovered
  // after a transport reconnect has an empty token), so use the pool's.
  const tabIdentity = (authorityEpoch: number) =>
    authorityEpoch === authEpochRef.current
      ? (activeRuntime.currentAuthority()?.config ?? null)
      : null;

  // Lazily built once. The record manager owns every Session record; the pool
  // (useServerConnection's runtime) owns the one physical socket it shares.
  if (!recordManagerRef.current) {
    recordManagerRef.current = new LazySessionRecordManager<OctosUiClient>({
      pooledClient: () => activeRuntime.currentAuthority()?.client ?? null,
      authorityEpoch: () => authEpochRef.current,
      onSelectedEvent: (event) => runtimeEventSinkRef.current(event),
      onSelectedSnapshot: () => publishBackgroundTurns(),
      onBackgroundActivity: () => publishBackgroundTurns(),
      cursorFor: (scope) =>
        recordManagerRef.current?.get(scope)?.runtime.getSnapshot().recovery
          .cursor,
      validateServerCapabilities: assertCompatibleProtocol,
      validateSessionCapabilities: (capabilities) => {
        assertCompatibleProtocol(capabilities);
        assertCodingSessionContract(capabilities);
      },
      isFatalSessionError: (reason) =>
        isFatalSessionContractError(errorMessage(reason)),
      permissionHeld: (scope) => permissionTransitions.blocked(scope.sessionId),
      isSessionRetired: (sessionId) =>
        deletionFenceRef.current.isRetired(sessionId),
      controllerDependencies: (scope, recordClient) => ({
        notebookGrounding: () =>
          notebookGroundingRef.current?.(scope.sessionId) ?? null,
        onTurnSent: (turnId) => {
          const record = recordManagerRef.current?.get(scope);
          const identity = tabIdentity(scope.authorityEpoch);
          if (!record?.runtime.currentAuthority() || !identity) return;
          if (
            !rememberTabTurn(browserStorage("sessionStorage"), identity, {
              sessionId: scope.sessionId,
              profileId: scope.profileId,
              cwd: scope.workspaceRoot,
              turnId,
            })
          ) {
            record.runtime.reportError(
              "This tab could not save the turn's origin. After a refresh, it may appear as another client's turn.",
            );
          }
        },
        wasTurnSentHere: (turnId) => {
          const identity = tabIdentity(scope.authorityEpoch);
          return identity &&
            recordManagerRef.current?.get(scope)?.runtime.currentAuthority()
            ? wasTurnSentFromTab(browserStorage("sessionStorage"), identity, {
                sessionId: scope.sessionId,
                profileId: scope.profileId,
                cwd: scope.workspaceRoot,
                turnId,
              })
            : null;
        },
        canSteer: () => {
          const capabilities = recordManagerRef.current
            ?.get(scope)
            ?.runtime.currentAuthority()?.capabilities;
          return (
            supportsMethod(capabilities, "turn/steer") &&
            supportsFeature(
              capabilities,
              CORE_UI_FEATURES.TURN_STEER_DROPPED_V1,
            )
          );
        },
        canSteerActiveOnly: () =>
          supportsFeature(
            recordManagerRef.current?.get(scope)?.runtime.currentAuthority()
              ?.capabilities,
            TURN_STEER_ACTIVE_ONLY,
          ),
        canFollowUp: () => {
          const caps = recordManagerRef.current
            ?.get(scope)
            ?.runtime.currentAuthority()?.capabilities;
          return (
            supportsTurnFollowUp(caps) &&
            supportsMethod(caps, TURN_QUEUE_METHODS.FOLLOW_UP) &&
            supportsFeature(caps, CORE_UI_FEATURES.TURN_STEER_DROPPED_V1)
          );
        },
        followUp: async (request) => {
          const record = recordManagerRef.current?.get(scope);
          const authority = record?.runtime.currentAuthority();
          if (
            !record ||
            !authority ||
            record.closed ||
            !record.runtime.isCurrent(authority) ||
            authority.client !== request.client ||
            !request.isCurrent()
          ) {
            throw new Error("Follow-up authority changed before dispatch.");
          }
          const commands = await authority.client.collabCommands();
          if (
            recordManagerRef.current?.get(scope) !== record ||
            !record.runtime.isCurrent(authority) ||
            activeRuntime.currentAuthority()?.client !== request.client ||
            !request.isCurrent()
          ) {
            throw new Error("Follow-up authority changed before dispatch.");
          }
          request.markSent();
          return commands.turnFollowUp({
            session_id: scope.sessionId,
            expected_turn_id: request.expectedTurnId,
            require_active: true,
            text: request.text,
          });
        },
        steer: async (request) => {
          const record = recordManagerRef.current?.get(scope);
          const authority = record?.runtime.currentAuthority();
          const epoch = authEpochRef.current;
          const current = () =>
            Boolean(
              record &&
              authority &&
              authEpochRef.current === epoch &&
              recordManagerRef.current?.get(scope) === record &&
              !record.closed &&
              record.runtime.isCurrent(authority) &&
              record.runtime.currentAuthority()?.capabilities ===
                authority.capabilities &&
              authority.sessionId === scope.sessionId &&
              authority.profileId === scope.profileId &&
              authority.cwd === scope.workspaceRoot &&
              authority.config.endpoint === scope.endpoint &&
              authority.client === request.client &&
              activeRuntime.currentAuthority()?.client === request.client &&
              request.isCurrent(),
            );
          if (!authority?.capabilities || !current())
            throw new Error("Steering authority changed before dispatch.");
          const commands = await authority.client.steerCommands(
            scope.sessionId,
            authority.capabilities,
          );
          if (!current())
            throw new Error("Steering authority changed before dispatch.");
          request.markSent();
          return commands.steer(request.expectedTurnId, request.text);
        },
        startReview: async (request) => {
          const record = recordManagerRef.current?.get(scope);
          const authority = record?.runtime.currentAuthority();
          const current = () =>
            Boolean(
              record &&
              authority &&
              recordManagerRef.current?.get(scope) === record &&
              record.runtime.isCurrent(authority) &&
              record.runtime.currentAuthority()?.capabilities ===
                authority.capabilities &&
              authority.sessionId === scope.sessionId &&
              authority.profileId === scope.profileId &&
              authority.cwd === scope.workspaceRoot &&
              authority.config.endpoint === scope.endpoint &&
              authority.client === request.client &&
              request.isCurrent(),
            );
          if (!authority?.capabilities || !current())
            throw new Error("Native review authority changed before dispatch.");
          const commands = await authority.client.historyCommands(
            scope.sessionId,
            authority.capabilities,
          );
          if (!current())
            throw new Error("Native review authority changed before dispatch.");
          request.markSent();
          return commands.startReview(request.turnId, request.prompt);
        },
        client: () => recordClient(),
        sessionId: () => scope.sessionId,
        // §6 kept-column: park a gate-refused prompt back on the OWNING record.
        onTurnNotSentRestore: (turn) => {
          const owner = recordManagerRef.current?.get(scope);
          if (owner) composerDraftsRef.current?.restoreUnsentTurn(owner, turn);
        },
        // Gate on the RECORD's own runtime snapshot, never the pool's: the pool
        // only authenticates (idle) while the record owns opened/healthy.
        canEnqueue: () => {
          const snapshot = recordManagerRef.current
            ?.get(scope)
            ?.runtime.getSnapshot();
          if (!snapshot || snapshot.session === null) return false;
          return (
            snapshot.status === "connected" &&
            snapshot.recovery.phase === "healthy" &&
            supportsMethod(
              snapshot.session.capabilities,
              CORE_UI_METHODS.TURN_START,
            )
          );
        },
        canStart: () => {
          const snapshot = recordManagerRef.current
            ?.get(scope)
            ?.runtime.getSnapshot();
          if (!snapshot || snapshot.session === null) return false;
          // recovery.phase becomes healthy in commitHydrate BEFORE the runtime
          // is ready, and a managed socket close keeps projection healthy — so
          // dispatch authority requires BOTH runtime ready AND a live socket.
          return (
            snapshot.phase === "ready" &&
            snapshot.status === "connected" &&
            supportsMethod(
              snapshot.session.capabilities,
              CORE_UI_METHODS.TURN_START,
            )
          );
        },
        canInterrupt: () => {
          const record = recordManagerRef.current?.get(scope);
          return supportsMethod(
            record?.runtime.getSnapshot().session?.capabilities,
            CORE_UI_METHODS.TURN_INTERRUPT,
          );
        },
        canGetTurnState: () => {
          const capabilities = recordManagerRef.current
            ?.get(scope)
            ?.runtime.getSnapshot().session?.capabilities;
          return (
            supportsMethod(capabilities, CORE_UI_METHODS.TURN_STATE_GET) &&
            supportsFeature(capabilities, CORE_UI_FEATURES.TURN_STATE_GET_V1)
          );
        },
        // A lifecycle lookup proved the turn terminal: settle the record's own
        // pending approvals/questions for it, as a terminal notification would.
        onRecoveredTerminal: (turnId) => {
          const record = recordManagerRef.current?.get(scope);
          record?.interactions.settleTurn(record.scope, turnId);
        },
        setConnectionError: (message) =>
          recordManagerRef.current?.get(scope)?.runtime.reportError(message),
        // Gap 9: the controller reports an interrupted turn's stashed prompt
        // back when ITS terminal lands. Park it on the OWNING record (resolved
        // by session id, not by current selection) for the composer to pick up.
        onInterruptPromptRestore: (prompt, _sessionId, media) => {
          const owner = recordManagerRef.current?.get(scope);
          if (owner)
            composerDraftsRef.current?.restoreInterruptPrompt(
              owner,
              prompt,
              media,
            );
        },
      }),
    });
  }
  const recordManager = recordManagerRef.current;
  const [, setDraftRevision] = useState(0);
  const composerDraftsRef = useRef<SessionComposerDrafts | null>(null);
  if (!composerDraftsRef.current)
    composerDraftsRef.current = new SessionComposerDrafts({
      isRetained: (record) => recordManager.get(record.scope) === record,
      changed: () => setDraftRevision((revision) => revision + 1),
    });
  const composerDrafts = composerDraftsRef.current;
  useEffect(() => {
    let source: OctosUiClient | null = null;
    const syncTransport = () => {
      const authority = activeRuntime.currentAuthority();
      const client =
        authority?.client.status === "connected" ? authority.client : null;
      if (client === source) return;
      source = client;
      if (!client) {
        composerDrafts.suspendTransfers();
        recordManager.suspendRecords();
      }
    };
    const unsubscribePool = activeRuntime.subscribe(syncTransport);
    syncTransport();
    return () => {
      unsubscribePool();
    };
  }, [activeRuntime, recordManager, composerDrafts]);
  // P1: the ACTIVE UI reads the SELECTED RECORD's runtime snapshot (opened /
  // healthy / capabilities), never the pool's — the pool only authenticates
  // (its session projection stays null). Subscribe to the selected record's
  // runtime; the subscription target changes when the selection changes.
  // Capture the rendered owner. Interaction callbacks and draft edits must not
  // look up a newly selected Session after the user's original click.
  const viewRecord = recordManager.selected();
  const sessionScopeKey =
    viewRecord && sessionRuntimeScopeKey(viewRecord.scope);
  const viewAuthority = viewRecord?.runtime.currentAuthority();
  const viewEpoch = authEpochRef.current;
  const viewDraft = viewRecord ? composerDrafts.get(viewRecord) : null;
  const selectedRuntime = viewRecord?.runtime ?? null;
  const selectedSnapshot = useSyncExternalStore(
    selectedRuntime ? selectedRuntime.subscribe : subscribeNone,
    () => selectedRuntime?.getSnapshot() ?? null,
    () => null,
  );
  const connectionSnapshot = selectedSnapshot ?? serverConnection.snapshot;
  // A lost transport detaches every record until the pool reconnects. The
  // selected one keeps its last hydrate on screen, read-only, as reconnecting:
  // its authority stays null, so nothing can be sent until it is resumed.
  const viewSuspended = Boolean(
    viewRecord &&
    !viewRecord.closed &&
    viewRecord.payload &&
    viewRecord.runtime.isSuspended(),
  );
  // A detached record keeps its own cursor, but it cannot see a failed
  // handshake or schedule retries. Those belong to the shared transport.
  const transport = viewSuspended
    ? serverConnection.snapshot
    : connectionSnapshot;
  const interactionLedger = viewRecord?.interactions ?? null;
  const interactionSnapshot = useSyncExternalStore(
    interactionLedger?.subscribe ?? subscribeNone,
    interactionLedger?.getSnapshot ?? (() => EMPTY_INTERACTIONS),
    () => EMPTY_INTERACTIONS,
  );

  // ONE controller per Session record (record.controller). The product does
  // NOT hold a second controller that shares the FIFO; the UI delegates
  // submit/interrupt to the SELECTED record's own controller, which owns that
  // Session's start-pending request/acceptedOwner leases. A rejected A start
  // unsticks A even while B is selected because A's controller owns A's gate.
  const [selectedQueue, setSelectedQueue] = useState<PromptTurnQueueSnapshot>(
    () => recordManager.selected()?.controller.queueSnapshot() ?? EMPTY_QUEUE,
  );
  const [selectedDispatching, setSelectedDispatching] = useState<string | null>(
    null,
  );
  const [selectedInterrupting, setSelectedInterrupting] = useState<
    string | null
  >(null);
  const [selectedRecovery, setSelectedRecovery] =
    useState<TurnRecoveryState | null>(null);
  // Re-publish the selected record's controller state whenever the selection or
  // the record's queue changes. The controller is the source of truth; this is
  // only a React mirror. The manager notifies on selection change and on any
  // record's queue/terminal/background activity.
  useEffect(() => {
    const publish = () => {
      const record = recordManager.selected();
      setTimeline(record?.timeline ?? []);
      setSelectedQueue(record?.controller.queueSnapshot() ?? EMPTY_QUEUE);
      setSelectedDispatching(record?.controller.dispatchingTurnIdNow() ?? null);
      setSelectedInterrupting(
        record?.controller.interruptingTurnIdNow() ?? null,
      );
      setSelectedRecovery(record?.controller.turnRecoveryNow() ?? null);
    };
    publish();
    return recordManager.subscribe(publish);
  }, [recordManager]);
  const canSteerInputNow = () =>
    Boolean(
      viewRecord?.controller.canSteerText(viewDraft?.effort) &&
      !viewDraft?.images?.getSnapshot().entries.length,
    );
  const turnController = {
    queue: selectedQueue,
    dispatchingTurnId: selectedDispatching,
    interruptingTurnId: selectedInterrupting,
    turnRecovery: selectedRecovery,
    retryTurnRecovery: () =>
      viewRecord?.controller.retryTurnRecovery() ?? Promise.resolve(),
    continueWithoutTurn: () => viewRecord?.controller.continueWithoutTurn(),
    cancelQueuedPrompt: (turnId: string) =>
      viewRecord?.controller.cancelQueuedPrompt(turnId) ?? false,
    interruptible: Boolean(
      selectedQueue.active &&
      !selectedRecovery &&
      selectedDispatching !== selectedQueue.active.turnId &&
      selectedRecord()?.controller.interruptibleNow(),
    ),
    enqueuePrompt: (
      text: string,
      {
        queueOnly,
        expectedSteerTurn,
        onCompleted,
      }: PromptSubmissionOptions = {},
    ) => {
      // A confirmation can outlive the turn shown on the composer button.
      if (
        expectedSteerTurn &&
        (viewRecord?.controller.queueSnapshot().active?.turnId !==
          expectedSteerTurn ||
          !canSteerInputNow())
      )
        return false;
      return viewRecord
        ? composerDrafts.enqueue(viewRecord, text, queueOnly, onCompleted)
        : false;
    },
    redoRequest: (text: string, media: readonly TurnMedia[]) =>
      viewRecord ? composerDrafts.redoRequest(viewRecord, text, media) : false,
    interrupt: () => viewRecord?.controller.interrupt() ?? Promise.resolve(),
  };
  const [planState, setPlanState] = useState<{
    available: boolean;
    plan: PlanUpdated | null;
    finishedPlan: PlanUpdated | null;
  }>({ available: false, plan: null, finishedPlan: null });
  const resetPlan = () =>
    setPlanState((current) => ({ ...current, plan: null, finishedPlan: null }));
  const codingSafetyController = useCodingSafety({
    client: currentClient,
    sessionId: activeReadSessionId,
    sessionRef: () =>
      currentAuthority()?.opened?.session_ref ||
      connectionSnapshot.session?.opened.session_ref,
    profileId: () => activeProfileId(),
    capabilities: currentCapabilities,
    onPermissionApplied: (client, sessionId) => {
      void selectedRecord()?.runtime.refreshSessionCapabilities(
        client,
        sessionId,
      );
    },
    transitions: permissionTransitions,
  });
  const permission = codingSafetyController.permission;
  const diffReview = codingSafetyController.diffReview;
  const workspaceController = useWorkspaceProduct({
    client: currentClient,
    sessionId: currentSessionId,
    capabilities: currentCapabilities,
    connectionConfig: () => currentAuthority()?.config ?? null,
  });
  const workspace = workspaceController.state;
  // T-0924: a "profile_unconfigured" launch failure names its profile in
  // the error data; pre-session it is the only handle the Models recovery
  // surface can edit.
  const [modelRecoveryProfileId, setModelRecoveryProfileId] = useState("");
  const activeProfileId = () =>
    currentAuthority()?.profileId?.trim() ||
    connectionSnapshot.session?.opened.active_profile_id?.trim() ||
    modelRecoveryProfileId;
  const modelController = useModelSelection({
    client: currentClient,
    sessionId: activeReadSessionId,
    profileId: activeProfileId,
    capabilities: currentCapabilities,
  });
  const [launch, setLaunch] =
    useState<LaunchRuntimeState>(EMPTY_LAUNCH_RUNTIME);
  const onboardingController = useOnboarding({
    client: currentClient,
    capabilities: currentCapabilities,
    onConfigured: async (profileId, client) => {
      const transition = launchTransitionRef.current.current();
      const authority = currentAuthority();
      if (!transition || !authority || authority.client !== client) {
        throw new Error("The server connection changed during onboarding.");
      }
      const { config, lease } = transition;
      setLaunch((current) => ({ ...current, phase: "opening" }));
      const opening = openCandidateSession(
        launchProfileConfig(config, profileId),
        lease,
      );
      try {
        const outcome = await opening;
        if (!launchTransitionRef.current.isCurrent(lease)) return;
        if (outcome !== "opened") {
          // Surface the typed refusal (e.g. chat_workspace_reserved) so the
          // wizard shows the real reason and its recovery, not a generic
          // dead end. Carry the typed kind on the thrown Error so the wizard
          // can also show the folder-swap recovery (T-0740).
          const stored = candidateFailureRef.current;
          const message =
            stored !== null
              ? launchFailureMessage(stored)
              : "The new coding session could not be opened.";
          const thrown = new Error(message) as Error & {
            data?: { kind: string };
          };
          if (isChatWorkspaceReservedError(stored))
            thrown.data = { kind: "chat_workspace_reserved" };
          throw thrown;
        }
        onboardingController.reset();
      } catch (reason) {
        failLaunchTransition(lease, reason);
        throw reason;
      }
    },
  });

  runtimeEventSinkRef.current = handleRuntimeEvent;

  useEffect(() => {
    return () => {
      candidateAbortRef.current?.abort();
      candidateSessionIdRef.current = null;
      watchAbortRef.current?.abort();
      recoveryAbortRef.current?.abort();
      deletionFenceRef.current.clear();
      composerDrafts.clear();
      recordManager.retireAll();
      launchTransitionRef.current.cancel();
    };
  }, []);

  const markTransitioning = (next: boolean) => {
    setTransitioning(next);
  };

  /**
   * Keep catalog sessions live in the background without selecting them: the
   * same `openOnRecord` path a peer uses, on the pooled transport. A session
   * whose record is already retained is skipped, so this never reopens (and
   * never resends into) a Session the tab already holds.
   */
  async function watchSessions(
    refs: readonly WatchedSessionRef[],
  ): Promise<void> {
    const authority = activeRuntime.currentAuthority();
    const client = authority?.client ?? null;
    if (!authority || !client || client.status !== "connected") return;
    if (missingCodingSessionRequirements(authority.capabilities).length) return;
    const retained = recordManager
      .records()
      .filter((record) => !record.closed)
      .map(
        (record) =>
          `${record.scope.workspaceRoot}\n${record.scope.profileId}\n${record.scope.sessionId}`,
      );
    const pending = refs
      .filter(
        (ref) =>
          !deletionFenceRef.current.isRetired(ref.sessionId) &&
          !retained.includes(
            `${ref.workspaceRoot}\n${ref.profileId}\n${ref.sessionId}`,
          ),
      )
      .slice(0, MAX_WATCHED_SESSIONS);
    if (!pending.length) return;
    watchAbortRef.current?.abort();
    const abort = new AbortController();
    watchAbortRef.current = abort;
    for (const ref of pending) {
      if (abort.signal.aborted) return;
      if (deletionFenceRef.current.isRetired(ref.sessionId)) continue;
      try {
        const record = await recordManager.openOnRecord(
          {
            ...authority.config,
            sessionId: ref.sessionId,
            profileId: ref.profileId,
            cwd: ref.workspaceRoot,
          },
          client,
          abort.signal,
        );
        if (deletionFenceRef.current.isRetired(record.scope.sessionId)) {
          recordManager.evict(record.scope);
          continue;
        }
      } catch {
        // An overview row that cannot be watched stays a plain catalog row.
        continue;
      }
      publishBackgroundTurns();
    }
  }

  // Publish the persistent background records (every non-selected Session)
  // with their own live queue state — a terminal event advances a background
  // FIFO while another Session is selected. Internal Studio agent records
  // stay managed by `recordManager` (for reconnect recovery, binding, and
  // cancellation) while remaining hidden from the main chat sidebar.
  function publishBackgroundTurns(): void {
    const background = recordManager
      .records()
      .filter(
        (record) =>
          !record.selected &&
          record.payload !== null &&
          !isStudioAgentSessionId(record.scope.sessionId),
      );
    const attention: BackgroundTurnSnapshot[] = [];
    const snapshots: BackgroundSessionSnapshot[] = background.map((record) => {
      const queue = record.controller.queueSnapshot();
      const active = queue.active;
      // Read the record's OWN interaction ledger (one per record), never a
      // separate hook-level ledger that can drift.
      const waiting = record.interactions.waitingSnapshot().length > 0;
      // A turn whose outcome reconnect recovery could not prove must not
      // silently look like live work: Core ends a turn when its owner
      // connection closes, so without an observed terminal the honest
      // background state is "failed" (a "checking" lookup is still running).
      const recovery = record.controller.turnRecoveryNow();
      const lost = Boolean(
        active &&
        recovery?.turnId === active.turnId &&
        recovery.phase !== "checking",
      );
      const scope = {
        workspaceRoot: record.scope.workspaceRoot,
        profileId: record.scope.profileId,
        sessionId: record.scope.sessionId,
      };
      for (const turn of foregroundAttentionTurns(
        scope,
        active?.turnId ?? null,
        record.interactions.current(record.scope)?.turnId ?? null,
        record.timeline,
      )) {
        attention.push(
          lost && turn.turnId === active?.turnId
            ? { ...turn, state: "failed" }
            : turn,
        );
      }
      return {
        ...scope,
        firstPrompt:
          record.timeline.find(
            (entry) => entry.kind === "user" && entry.body.trim(),
          )?.body ?? null,
        state: lost
          ? "failed"
          : backgroundSessionState(queue, waiting, record.timeline),
        activeTurnId: active?.turnId ?? null,
        queuedCount: queue.pending.length,
        unread: record.unread,
        waiting,
        waitingFor: backgroundWaitingFor(
          record.interactions.current(record.scope),
        ),
      };
    });
    setBackgroundTurns(snapshots);
    setAttentionTurns(attention);
  }

  /**
   * Install the SELECTED record's retained presentation into the product view.
   * The record's hydrate/ready emitted BEFORE it was selected (only the
   * selected record forwards events), so the UI must restore the destination's
   * canonical transcript + pending interactions from the record's retained
   * authoritative payload. The record reducer already reconciled its queue.
   */
  function installSelectedRecord(
    record: ReturnType<SessionRecordManager<OctosUiClient>["selected"]>,
  ): void {
    if (!record || deletionFenceRef.current.isRetired(record.scope.sessionId))
      return;
    resumeHydrateRef.current = false;
    // These are selected-only read projections, not retained execution owners.
    // Reset them before reading B so A's settings/tasks cannot be shown in B.
    codingSafetyController.reset();
    resetPlan();
    workspaceController.reset();
    modelController.reset();
    const payload = record.payload;
    if (payload) {
      // Install the record's OWN timeline (built up by its per-record reducer),
      // so switching back restores A's view and a background A2 never mutates
      // the selected Session's presentation.
      setTimeline(record.timeline);
      configureCodingSurfaces(payload.capabilities);
      codingSafetyController.restoreChanges(
        record.scope.sessionId,
        record.changes,
      );
    }
    // Mark the selected record read; its own ledger drives the foreground panel.
    record.interactions.markRead(record.scope);
    setLaunch(EMPTY_LAUNCH_RUNTIME);
    const authority = record.runtime.currentAuthority();
    // Octos 3.0 sums usage from the hydrate, before this record was selected.
    const usage = authority?.client.sessionTokenCost?.(record.scope.sessionId);
    const tokenCost = usage && parseTokenCostUpdate(usage);
    if (tokenCost) workspaceController.observeTokenCost(tokenCost);
    if (authority?.client.status === "connected") {
      void codingSafetyController.refreshPermission(authority.client);
      void workspaceController.refresh(authority.client);
      void modelController.refresh(authority.client);
    }
    publishBackgroundTurns();
  }

  // Pool recovery: the shared socket reconnected. Freeze ALL records, reopen +
  // rehydrate each scoped Session + cursor, reconcile the exact accepted turn,
  // and drain only never-accepted unsent turns once the server is idle+healthy.
  async function recoverSessionRecords(): Promise<void> {
    // ONE reconnect transport (the pool already reconnected its single socket).
    // Each managed record is suspended (authority leases invalidated), re-bound
    // to the shared socket, re-hydrated, and its controller reconciles the exact
    // accepted turn then drains its unsent FIFO exactly once via the record's
    // session-hydrate reducer — never a direct concurrent start loop over the
    // backlog. The AbortController is local: recovery is best-effort per record.
    recoveryAbortRef.current?.abort();
    const abort = new AbortController();
    recoveryAbortRef.current = abort;
    setRecoveryPending(true);
    try {
      const results = await recordManager.recoverRecords(abort.signal);
      if (abort.signal.aborted || recoveryAbortRef.current !== abort) return;
      const surfacing = planRecoverySurfacing(
        results,
        recordManager.selected()?.scope.sessionId ?? null,
      );
      // Only the SELECTED record's failure is fatal for the workspace: it is the
      // one record whose composer surface the user is actually on. A failure in
      // ANY OTHER record must not tear down the live Session.
      if (surfacing.fatal) {
        recoveryErrorRef.current = surfacing.fatal;
        workspaceController.setError(surfacing.fatal);
      } else {
        // A launch that failed because this very socket dropped is still a failed
        // launch: nobody retried it, so the reconnect must not erase the reason.
        const ownFatal = recoveryErrorRef.current;
        recoveryErrorRef.current = null;
        workspaceController.clearError((error) =>
          recoveryMayClearError(error, ownFatal),
        );
        setRecoveryNotice(surfacing.notice);
      }
      publishBackgroundTurns();
    } finally {
      if (recoveryAbortRef.current === abort) {
        recoveryAbortRef.current = null;
        setRecoveryPending(false);
      }
    }
  }

  function resetProductSessionState(): void {
    resumeHydrateRef.current = false;
    setTimeline([]);
    codingSafetyController.reset();
    resetPlan();
    onboardingController.reset();
    workspaceController.reset();
    modelController.reset();
  }

  function handleRuntimeEvent(
    event: ActiveSessionRuntimeEvent<OctosUiClient>,
  ): void {
    if (event.type === "session-cleared") {
      // "select" and "disconnect" replace the product projection and reset the
      // queue. "resume" is reconnect recovery on the SAME record: its queue and
      // executable controller must be preserved — only the presentation
      // projection is replaced by the fresh hydrate that follows.
      if (event.reason === "resume") {
        resumeHydrateRef.current = true;
        setLaunch(EMPTY_LAUNCH_RUNTIME);
        return;
      }
      resetProductSessionState();
      setLaunch(EMPTY_LAUNCH_RUNTIME);
      return;
    }
    if (event.type === "authenticated") {
      configureCodingSurfaces(event.authority.capabilities);
      // The slim profile is accessible as soon as the user signs in.
      if (event.authority.client.isSlim && !currentSessionId()) {
        void modelController.refresh(event.authority.client);
      }
      setLaunch(EMPTY_LAUNCH_RUNTIME);
      markTransitioning(false);
      // The pool reconnected its one socket. Freeze every persistent record and
      // recover each Session against the fresh transport (reopen + hydrate +
      // reconcile its accepted turn + drain only never-accepted unsent work).
      if (event.reason === "reconnect") {
        void recoverSessionRecords();
      }
      return;
    }
    if (event.type === "raw-notification") {
      return;
    }
    if (deletionFenceRef.current.isRetired(event.authority.sessionId)) {
      return;
    }
    if (event.type === "session-hydrate") {
      const resumeHydrate = resumeHydrateRef.current;
      resumeHydrateRef.current = false;
      if (event.reason === "candidate") {
        // Candidate adoption emits session-cleared before its raw diagnostics,
        // so resetting here would erase the new Session's staged event log.
        pendingRestoreConfigRef.current = null;
        setRestoreRejected(false);
      }
      // The RECORD is the hydrate/timeline/FIFO authority: its reducer already
      // rebuilt record.timeline, restored record.interactions, and reconciled
      // the record's own controller. This handler only MIRRORS the selected
      // record's retained presentation into React — it must NOT re-fold the
      // timeline, re-restore interactions, or re-drive the queue.
      const record = recordManager.selected();
      if (record && record.scope.sessionId === event.authority.sessionId) {
        setTimeline(record.timeline);
      }
      // A same-transport durable recovery does not replace the capability/RPC
      // authority. Candidate and reconnect hydrates do, so only those retire
      // controller requests that may belong to an obsolete socket.
      if (event.reason !== "recovery") {
        configureCodingSurfaces(event.authority.capabilities);
      }
      // Cold candidates install the selected record's changes. A retained
      // resume also emits a candidate hydrate: keep the current view instead.
      if (record && event.reason === "candidate" && !resumeHydrate)
        codingSafetyController.restoreChanges(
          record.scope.sessionId,
          record.changes,
        );
      if (event.reason === "candidate") {
        setLaunch(EMPTY_LAUNCH_RUNTIME);
        markTransitioning(false);
      }
      return;
    }
    if (event.type === "notification") {
      applyProductNotification(event.notification, event.authority);
      return;
    }
    if (event.reason !== "recovery") {
      void codingSafetyController.refreshPermission(event.authority.client);
      void modelController.refresh(event.authority.client);
    }
  }

  function restoreLaunchChoice(lease: LaunchTransitionLease): boolean {
    const choice = launchTransitionRef.current.restoreChoice(lease);
    if (!choice) return false;
    setLaunch({
      phase: "awaiting_choice",
      cwd: choice.config.cwd,
      decision: choice.decision,
    });
    return true;
  }

  function failLaunchTransition(
    lease: LaunchTransitionLease,
    reason?: unknown,
  ): void {
    if (!launchTransitionRef.current.isCurrent(lease)) return;
    // Some preparation failures already set a precise, actionable product
    // error (notably the retained-owner capacity boundary). Do not replace it
    // with a generic transition failure while still cleaning up the lease.
    if (reason !== undefined) {
      const needsModel = launchFailureNeedsModel(reason);
      if (needsModel) {
        const data = (reason as { data?: unknown } | null)?.data;
        const failed =
          data && typeof data === "object"
            ? ((data as Record<string, unknown>).active_profile_id as
                string | undefined)
            : undefined;
        setModelRecoveryProfileId(failed?.trim() ?? "");
      }
      workspaceController.setError(
        launchFailureMessage(reason),
        isChatWorkspaceReservedError(reason)
          ? "chat_workspace_reserved"
          : // T-0924: the picker offers "Open model settings" for this one.
            needsModel
            ? "model_config_missing"
            : undefined,
      );
    }
    if (!restoreLaunchChoice(lease)) {
      launchTransitionRef.current.discard(lease);
      setLaunch(EMPTY_LAUNCH_RUNTIME);
    }
    markTransitioning(false);
  }

  const connect = (input: SessionConnectionInput) => {
    // Authentication and selecting a coding Session are separate product
    // actions. The auth gate must not create a hidden default session.
    beginConnection(input, false);
  };

  const restore = (input: SessionConnectionInput) => {
    // Refresh restoration is a best-effort Session transition after the
    // authenticated server shell is committed. A stale Session must never
    // turn valid credentials into a connection failure.
    beginConnection(input, true);
  };

  const beginConnection = (
    input: SessionConnectionInput,
    restoreAfterAuthentication = false,
  ) => {
    recoveryAbortRef.current?.abort();
    watchAbortRef.current?.abort();
    watchAbortRef.current = null;
    deletionFenceRef.current.clear();
    // Explicit login starts a new authenticated identity even at the same URL.
    // Automatic transport reconnect does not call beginConnection.
    authEpochRef.current += 1;
    composerDrafts.clear();
    recordManager.retireAll();
    publishBackgroundTurns();
    launchTransitionRef.current.cancel();
    candidateAbortRef.current?.abort();
    candidateAbortRef.current = null;
    candidateSessionIdRef.current = null;
    candidateFailureRef.current = null;
    const config = normalizeConnectionInput(input);
    pendingRestoreConfigRef.current =
      restoreAfterAuthentication && config.sessionId && config.cwd
        ? config
        : null;
    setRestoreRejected(false);
    markTransitioning(false);
    setLaunch(EMPTY_LAUNCH_RUNTIME);
    void activeRuntime
      .authenticate(config)
      .then((authority) => {
        if (!authority || !activeRuntime.isCurrent(authority)) return;
        const restoreTarget = pendingRestoreConfigRef.current;
        pendingRestoreConfigRef.current = null;
        if (!restoreTarget) return;
        void openCandidateSession(restoreTarget).then((outcome) => {
          if (outcome === "opened") return;
          if (outcome === "gone") {
            // Not a rejection: the Session is deleted. The App clears the
            // stale persisted selection and reloads the listing; no banner.
            setRestoreGoneSessionId(restoreTarget.sessionId);
            return;
          }
          if (
            activeRuntime.isCurrent(authority) &&
            authority.client.status === "connected" &&
            !isRetryableHydrateFailure(candidateFailureRef.current)
          ) {
            setRestoreRejected(true);
          }
        });
      })
      .catch(() => {
        pendingRestoreConfigRef.current = null;
        setLaunch(EMPTY_LAUNCH_RUNTIME);
        markTransitioning(false);
      });
  };

  const retryRecovery = () => {
    if (
      recoveryErrorRef.current &&
      selectedRecord()?.runtime.getSnapshot().session
    ) {
      void recoverSessionRecords();
      return;
    }
    // A reload has no retained record yet. The authenticated pool still owns
    // the original restore config, so retry that exact Session rather than
    // clearing its identity or minting a new empty Session.
    const config = activeRuntime.currentAuthority()?.config;
    if (
      !selectedRecord() &&
      isRetryableHydrateFailure(candidateFailureRef.current) &&
      config
    ) {
      beginConnection(config, true);
      return;
    }
    // An unrelated candidate session/open failure owns no record recovery.
    // Keep its established dismiss-and-choose-again behavior instead of
    // rehydrating the still-healthy selected Session.
    void workspaceController.refresh();
  };

  async function resolveInitialLaunch(
    authority: ActiveSessionAuthority<OctosUiClient>,
    config: SessionConnectionInput,
    lease: LaunchTransitionLease,
    preferExisting = false,
  ): Promise<SessionConnectionInput | null> {
    const stillOwnsTransition = () =>
      launchTransitionRef.current.isCurrent(lease) &&
      (activeRuntime.isCurrent(authority) ||
        recordManager
          .records()
          .some((record) => record.runtime.isCurrent(authority)));
    if (!config.cwd) return stillOwnsTransition() ? config : null;
    const capabilities = authority.capabilities;
    if (
      !supportsFeature(
        capabilities,
        CORE_UI_FEATURES.SESSION_WORKSPACE_CWD_V1,
      ) ||
      !supportsMethod(capabilities, CORE_UI_METHODS.LAUNCH_RESOLVE)
    ) {
      setLaunch(EMPTY_LAUNCH_RUNTIME);
      return config;
    }
    const decision = await authority.client.resolveLaunch({
      cwd: config.cwd,
      ...(config.profileId ? { profile_id: config.profileId } : {}),
    });
    if (!stillOwnsTransition()) return null;
    const automaticProfile =
      decision.decision === "resume" ||
      (decision.decision === "activate" &&
        config.sessionId.trim().startsWith("web-"))
        ? decision.resolved_profile
        : undefined;
    if (automaticProfile) {
      if (preferExisting && decision.decision === "resume") {
        const existing = await findExistingWorkspaceSession(
          authority.client,
          capabilities,
          config.cwd,
          automaticProfile,
          (sessionId) => deletionFenceRef.current.isRetired(sessionId),
        );
        if (!stillOwnsTransition()) return null;
        if (existing) {
          setLaunch({
            phase: "opening",
            cwd: existing.workspaceRoot,
            decision: null,
          });
          return {
            ...config,
            sessionId: existing.sessionId,
            cwd: existing.workspaceRoot,
            profileId: existing.profileId,
          };
        }
      }
      setLaunch({ phase: "opening", cwd: config.cwd, decision: null });
      return launchProfileConfig(config, automaticProfile);
    }
    if (!launchTransitionRef.current.rememberDecision(lease, decision)) {
      return null;
    }
    setLaunch({
      phase: "awaiting_choice",
      cwd: config.cwd,
      decision,
    });
    if (decision.decision === "no_profile") {
      void onboardingController.prepare();
    }
    return null;
  }

  // Core reports a deleted/never-known Session as -32100 with
  // `data.kind: "unknown_session"` — the ONLY error that means "gone"; every
  // other failure (connection, permission, server) stays a loud failure.
  function sessionOpenErrorKind(reason: unknown) {
    return reason instanceof OctosUiProtocolError && isRecord(reason.data)
      ? reason.data.kind
      : undefined;
  }

  async function openCandidateSession(
    config: SessionConnectionInput,
    existingLease?: LaunchTransitionLease,
    requireExactWorkspace = false,
  ): Promise<WorkspaceOpenOutcome> {
    candidateFailureRef.current = null;
    if (deletionFenceRef.current.isRetired(config.sessionId)) {
      if (existingLease) launchTransitionRef.current.discard(existingLease);
      markTransitioning(false);
      return "failed";
    }
    const lease = existingLease ?? launchTransitionRef.current.begin(config);
    if (!launchTransitionRef.current.isCurrent(lease)) return "failed";
    // The record manager already requires the confirmed workspace root to
    // equal a requested cwd. A saved link additionally needs that cwd at all.
    if (requireExactWorkspace && !config.cwd.trim()) {
      failLaunchTransition(
        lease,
        "The server opened a different workspace from the saved link.",
      );
      return "failed";
    }
    // The POOL owns the one physical socket. A candidate borrows it; the pool
    // must be connected and still owned by the same generation after awaits.
    const poolAuthority = activeRuntime.currentAuthority();
    const pooledClient = poolAuthority?.client ?? null;
    if (
      !poolAuthority ||
      !pooledClient ||
      pooledClient.status !== "connected"
    ) {
      failLaunchTransition(lease, "The Octos server connection is not ready.");
      return "failed";
    }
    if (missingCodingSessionRequirements(poolAuthority.capabilities).length) {
      failLaunchTransition(
        lease,
        "This Octos server cannot open a coding session in the Web app.",
      );
      return "failed";
    }

    candidateAbortRef.current?.abort();
    const abortController = new AbortController();
    candidateAbortRef.current = abortController;
    candidateSessionIdRef.current = config.sessionId.trim() || null;

    markTransitioning(true);
    const choice = launchTransitionRef.current.restoreChoice(lease);
    setLaunch({
      phase: "opening",
      cwd: config.cwd,
      decision: choice?.decision ?? null,
    });
    workspaceController.setError(null);
    try {
      // Prepare on the POOLED transport (never a new socket), then install into
      // the DESTINATION record's managed runtime. A failed candidate releases
      // only its staging listeners; the selected record's queue and the shared
      // transport are untouched, so a failed open cannot interrupt the current
      // Session.
      const record = await recordManager.openOnRecord(
        config,
        pooledClient,
        abortController.signal,
      );
      if (deletionFenceRef.current.isRetired(record.scope.sessionId)) {
        recordManager.evict(record.scope);
        return "failed";
      }
      if (
        candidateAbortRef.current !== abortController ||
        !launchTransitionRef.current.isCurrent(lease) ||
        !activeRuntime.isCurrent(poolAuthority)
      ) {
        return "failed";
      }
      // Select the destination record: the previous record keeps running in the
      // background (its queue/controller are untouched — no reset, no handoff).
      recordManager.select(record.scope);
      // Install the destination's retained canonical transcript + interactions
      // + presentation. Its hydrate/ready emitted BEFORE selection (only the
      // selected record forwards events), so the UI must restore from the
      // record's retained authoritative payload.
      installSelectedRecord(record);
      publishBackgroundTurns();
      return "opened";
    } catch (reason) {
      if (
        candidateAbortRef.current === abortController &&
        launchTransitionRef.current.isCurrent(lease)
      ) {
        candidateFailureRef.current = reason;
        const kind = sessionOpenErrorKind(reason);
        if (kind === "unknown_session") {
          // T-0707 (r9 F-01): gone, not an error — fence it so nothing
          // retries the open loop, and let the caller recover the selection
          // from the server's listing. No fabricated "deleted" banner either.
          deletionFenceRef.current.confirm(config.sessionId);
          launchTransitionRef.current.discard(lease);
          setLaunch(EMPTY_LAUNCH_RUNTIME);
          markTransitioning(false);
          return "gone";
        }
        failLaunchTransition(
          lease,
          requireExactWorkspace && kind === "cwd_not_accessible"
            ? "Octos can't open that folder."
            : reason,
        );
      }
      return "failed";
    } finally {
      if (candidateAbortRef.current === abortController) {
        candidateAbortRef.current = null;
        candidateSessionIdRef.current = null;
        markTransitioning(false);
      }
    }
  }

  function configureCodingSurfaces(
    capabilities: UiProtocolCapabilities | undefined,
  ) {
    codingSafetyController.configureCapabilities(capabilities);
    setPlanState((current) => ({
      ...current,
      available:
        supportsMethod(capabilities, CORE_UI_METHODS.PLAN_UPDATED) ||
        Boolean(
          capabilities?.supported_notifications.includes(
            CORE_UI_METHODS.PLAN_UPDATED,
          ),
        ),
    }));
    workspaceController.configureCapabilities(capabilities);
    modelController.configureCapabilities(capabilities);
  }

  const disconnect = () => {
    recoveryAbortRef.current?.abort();
    watchAbortRef.current?.abort();
    watchAbortRef.current = null;
    deletionFenceRef.current.clear();
    // Explicit disconnect retires every persistent record (and the pool closes
    // the shared socket via activeRuntime.disconnect()).
    composerDrafts.clear();
    recordManager.retireAll();
    publishBackgroundTurns();
    launchTransitionRef.current.cancel();
    candidateAbortRef.current?.abort();
    candidateAbortRef.current = null;
    candidateSessionIdRef.current = null;
    pendingRestoreConfigRef.current = null;
    setRestoreRejected(false);
    markTransitioning(false);
    activeRuntime.disconnect();
  };

  const refreshWorkspace = async () => {
    await workspaceController.refresh();
  };

  const switchSession = async (
    sessionId: string,
  ): Promise<WorkspaceOpenOutcome> => {
    const target = sessionId.trim();
    const authority = currentAuthority();
    const config = authority?.config;
    if (!target || target === authority?.sessionId || !config) return "failed";
    return openWorkspaceSession({
      sessionId: target,
      cwd: config.cwd,
      profileId: authority.profileId,
      resolveLaunch: false,
    });
  };

  const openWorkspaceSession = (
    input: WorkspaceSessionOpenInput,
  ): Promise<WorkspaceOpenOutcome> => {
    if (
      !input.sessionId.trim() ||
      !input.cwd.trim() ||
      deletionFenceRef.current.isRetired(input.sessionId)
    )
      return Promise.resolve("failed");
    if (navigationBlockedByTurnRecovery()) return Promise.resolve("failed");
    const retained = recordManager
      .records()
      .find(
        (record) =>
          record.scope.authorityEpoch === authEpochRef.current &&
          record.scope.sessionId === input.sessionId.trim() &&
          record.scope.workspaceRoot === input.cwd.trim() &&
          (!input.profileId ||
            record.scope.profileId === input.profileId.trim()),
      );
    if (retained) {
      // A view switch MUST NOT reopen/rehydrate an in-flight dispatch. A start
      // can be accepted after an earlier hydrate, making that hydrate ambiguous.
      candidateAbortRef.current?.abort();
      candidateAbortRef.current = null;
      candidateSessionIdRef.current = null;
      launchTransitionRef.current.cancel();
      recordManager.select(retained.scope);
      installSelectedRecord(retained);
      markTransitioning(false);
      return Promise.resolve("opened");
    }
    if (!currentAuthority()) return Promise.resolve("failed");
    // Navigation is independent of every turn's acknowledgement and FIFO.
    // The launch coordinator and candidate abort provide latest-intent fencing.
    return performWorkspaceSessionOpen(input);
  };

  /**
   * The selected Session's unresolved turn is BROWSER-HELD evidence, not
   * discoverable history: it lives only in this record's recovery state, and
   * navigating away (a switch or a new Session) would leave the operator with
   * no record to resolve it from — and could later permit an unsafe resend.
   * Resolving it through "Check status" clears the block.
   */
  function navigationBlockedByTurnRecovery(): boolean {
    if (!turnController.turnRecovery) return false;
    workspaceController.setError(TURN_RECOVERY_NAVIGATION_MESSAGE);
    return true;
  }

  async function performWorkspaceSessionOpen(
    input: WorkspaceSessionOpenInput,
  ): Promise<WorkspaceOpenOutcome> {
    const target = input.sessionId.trim();
    const cwd = input.cwd.trim();
    const authority = currentAuthority();
    const config = authority?.config;
    if (!target || !cwd || !config || !authority) return "failed";
    const candidateConfig = {
      ...config,
      sessionId: target,
      cwd,
      profileId: input.profileId?.trim() || config.profileId,
    };
    candidateAbortRef.current?.abort();
    candidateAbortRef.current = null;
    candidateSessionIdRef.current = null;
    const lease = launchTransitionRef.current.begin(candidateConfig);
    // Switching sessions selects an existing persistent record (or opens a new
    // one). No source reset, no handoff, no eight-owner cap: the source record
    // keeps running in the background with its own queue/controller.
    onboardingController.reset();
    workspaceController.setError(null);
    markTransitioning(true);
    if (input.resolveLaunch === false) {
      // A catalog row already names an authoritative Session. Folder launch
      // resolution is for creating a Session and may resolve another default
      // profile; reopen with the server-confirmed id and profile tuple.
      setLaunch({ phase: "opening", cwd, decision: null });
      return openCandidateSession(
        candidateConfig,
        lease,
        input.requireExactWorkspace,
      );
    }
    setLaunch({ phase: "resolving", cwd, decision: null });
    try {
      const resolved = await resolveInitialLaunch(
        authority,
        candidateConfig,
        lease,
        input.preferExisting === true,
      );
      if (!launchTransitionRef.current.isCurrent(lease)) return "failed";
      if (!resolved) return "awaiting_choice";
      return openCandidateSession(resolved, lease, input.requireExactWorkspace);
    } catch (reason) {
      if (!launchTransitionRef.current.isCurrent(lease)) return "failed";
      failLaunchTransition(lease, reason);
      return "failed";
    }
  }

  const chooseLaunchProfile = async (profileId: string) => {
    const target = profileId.trim();
    const transition = launchTransitionRef.current.current();
    const decision = transition?.decision;
    const authority = currentAuthority();
    const config = transition?.config;
    const lease = transition?.lease;
    const allowed = decision
      ? [decision.resolved_profile, ...decision.existing_profiles].filter(
          (candidate): candidate is string => Boolean(candidate),
        )
      : [];
    if (
      !target ||
      !authority ||
      !config ||
      !lease ||
      !decision ||
      !allowed.includes(target) ||
      candidateAbortRef.current !== null
    ) {
      return;
    }
    setLaunch((current) => ({ ...current, phase: "opening" }));
    const opening = openCandidateSession(
      launchProfileConfig(config, target),
      lease,
    );
    try {
      const outcome = await opening;
      if (!launchTransitionRef.current.isCurrent(lease)) return;
      if (outcome !== "opened") restoreLaunchChoice(lease);
    } catch (reason) {
      if (!launchTransitionRef.current.isCurrent(lease)) return;
      failLaunchTransition(lease, reason);
    }
  };

  const cancelLaunch = () => {
    launchTransitionRef.current.cancel();
    candidateAbortRef.current?.abort();
    candidateAbortRef.current = null;
    candidateSessionIdRef.current = null;
    onboardingController.reset();
    workspaceController.setError(null);
    setLaunch(EMPTY_LAUNCH_RUNTIME);
    markTransitioning(false);
  };

  function cancelSessionReads(sessionId: string): void {
    if (candidateSessionIdRef.current === sessionId) {
      candidateAbortRef.current?.abort();
      candidateAbortRef.current = null;
      candidateSessionIdRef.current = null;
      launchTransitionRef.current.cancel();
    }
    watchAbortRef.current?.abort();
    if (currentSessionId() === sessionId) {
      codingSafetyController.cancelPending();
      modelController.cancelPending();
    }
  }

  const deleteSession = async (
    sessionId: string,
  ): Promise<SessionMutationOutcome> => {
    const target = sessionId.trim();
    if (!target || deletionFenceRef.current.isRetired(target)) {
      return { kind: "skipped" };
    }
    const entered = deletionFenceRef.current.begin(target);
    cancelSessionReads(target);
    let outcome: SessionMutationOutcome;
    try {
      outcome = await workspaceController.deleteSession(target);
    } catch (reason) {
      if (entered) deletionFenceRef.current.abort(target);
      throw reason;
    }
    if (outcome.kind === "done") {
      deletionFenceRef.current.confirm(target);
    } else if (entered) {
      deletionFenceRef.current.abort(target);
    }
    return outcome;
  };

  const evictSession = (sessionId: string) => {
    const target = sessionId.trim();
    if (!target) return;
    deletionFenceRef.current.confirm(target);
    const wasSelected = selectedRecord()?.scope.sessionId === target;
    cancelSessionReads(target);
    for (const record of recordManager.records()) {
      if (record.scope.sessionId === target) {
        recordManager.evict(record.scope);
      }
    }
    if (wasSelected) {
      resumeHydrateRef.current = false;
      setTimeline([]);
      codingSafetyController.reset();
      resetPlan();
      modelController.reset();
      const capabilities = activeRuntime.currentAuthority()?.capabilities;
      if (capabilities) {
        configureCodingSurfaces(capabilities);
        if (currentClient()?.isSlim) void modelController.refresh();
      }
    }
    publishBackgroundTurns();
  };

  function applyProductNotification(
    notification: RpcNotification,
    authority: ActiveSessionAuthority<OctosUiClient>,
  ): void {
    // This fires for the SELECTED record's runtime events; the record manager
    // already routed it, so the authority is current by construction.
    codingSafetyController.observeNotification(notification);
    if (
      notification.method === CORE_UI_METHODS.PLAN_UPDATED &&
      isRecord(notification.params) &&
      notification.params.session_id === authority.sessionId &&
      Array.isArray(notification.params.items)
    ) {
      const items: PlanUpdated["items"] = notification.params.items.flatMap(
        (raw) =>
          isRecord(raw) &&
          typeof raw.id === "string" &&
          typeof raw.title === "string" &&
          (raw.status === "pending" ||
            raw.status === "in_progress" ||
            raw.status === "completed" ||
            raw.status === "failed")
            ? [{ id: raw.id, title: raw.title, status: raw.status }]
            : [],
      );
      setPlanState((current) => ({
        ...current,
        plan: {
          sessionId: authority.sessionId,
          updatedAtMs: Date.now(),
          items,
        },
      }));
    } else if (
      (notification.method === CORE_UI_METHODS.TURN_COMPLETED ||
        notification.method === CORE_UI_METHODS.TURN_ERROR) &&
      isRecord(notification.params) &&
      notification.params.session_id === authority.sessionId
    ) {
      setPlanState((current) =>
        current.plan
          ? { ...current, plan: null, finishedPlan: current.plan }
          : current,
      );
    }
    const tokenCost = parseTokenCostUpdate(notification);
    if (tokenCost && tokenCost.sessionId === authority.sessionId) {
      workspaceController.observeTokenCost(tokenCost);
    }

    // The record reducer owns canonical/legacy admission, timeline folding,
    // interaction state and FIFO settlement. This hook is a selected view only.
    const record = selectedRecord();
    if (record?.scope.sessionId === authority.sessionId)
      setTimeline(record.timeline);
  }

  function isViewCurrent(): boolean {
    if (
      !viewRecord ||
      !viewAuthority ||
      viewRecord.closed ||
      viewEpoch !== authEpochRef.current ||
      recordManager.selected() !== viewRecord ||
      recordManager.get(viewRecord.scope) !== viewRecord ||
      !viewRecord.runtime.isCurrent(viewAuthority) ||
      activeRuntime.currentAuthority()?.client !== viewAuthority.client
    )
      return false;
    const snapshot = viewRecord.runtime.getSnapshot();
    const current = viewRecord.runtime.currentAuthority();
    return (
      current !== null &&
      snapshot.phase === "ready" &&
      snapshot.recovery.phase === "healthy" &&
      current.capabilities === viewAuthority.capabilities &&
      current.sessionId === viewRecord.scope.sessionId &&
      current.profileId === viewRecord.scope.profileId &&
      current.cwd === viewRecord.scope.workspaceRoot &&
      current.config.endpoint === viewRecord.scope.endpoint
    );
  }

  const activeProfileIdRef = useRef(activeProfileId);
  activeProfileIdRef.current = activeProfileId;
  const backgroundSessions = useMemo<ManagedBackgroundSessionHost>(
    () => ({
      openSession: async ({ sessionId, cwd, profileId, signal }) => {
        const authority = activeRuntime.currentAuthority();
        const client = authority?.client ?? null;
        if (!authority || !client || client.status !== "connected") {
          throw new Error("The server connection is not ready.");
        }
        const resolvedProfileId =
          profileId?.trim() ||
          activeProfileIdRef.current().trim() ||
          authority.config.profileId.trim();
        const resolvedCwd = cwd.trim() || authority.config.cwd.trim();
        const existing = recordManager
          .records()
          .find(
            (record) =>
              !record.closed &&
              record.scope.sessionId === sessionId &&
              record.scope.endpoint === authority.config.endpoint &&
              record.scope.authorityEpoch === authEpochRef.current &&
              (!resolvedCwd || record.scope.workspaceRoot === resolvedCwd) &&
              (!resolvedProfileId ||
                record.scope.profileId === resolvedProfileId),
          );
        if (
          existing &&
          existing.runtime.currentAuthority()?.client === client &&
          existing.runtime.getSnapshot().phase === "ready"
        ) {
          return existing;
        }
        const abort = new AbortController();
        const onAbort = () => abort.abort();
        signal?.addEventListener("abort", onAbort, { once: true });
        try {
          return await recordManager.openOnRecord(
            {
              ...authority.config,
              sessionId,
              profileId: resolvedProfileId,
              cwd: resolvedCwd,
            },
            client,
            signal ?? abort.signal,
          );
        } finally {
          signal?.removeEventListener("abort", onAbort);
        }
      },
      getRecord: (sessionId) => {
        const authority = activeRuntime.currentAuthority();
        if (!authority) return null;
        return (
          recordManager
            .records()
            .find(
              (record) =>
                !record.closed &&
                record.scope.sessionId === sessionId &&
                record.scope.endpoint === authority.config.endpoint &&
                record.scope.authorityEpoch === authEpochRef.current,
            ) ?? null
        );
      },
      subscribe: (listener) => {
        const unsubRecords = recordManager.subscribe(listener);
        const unsubRuntime = activeRuntime.subscribe(listener);
        return () => {
          unsubRecords();
          unsubRuntime();
        };
      },
      evictSession: (record) => {
        if (recordManager.get(record.scope) === record) {
          recordManager.evict(record.scope);
        }
      },
      connectionStatus: () => activeRuntime.getSnapshot().status,
      scopeIdentity: () => {
        const authority = activeRuntime.currentAuthority();
        return {
          endpoint: authority?.config.endpoint ?? "",
          profileId:
            activeProfileIdRef.current().trim() ||
            authority?.config.profileId.trim() ||
            "",
          authorityEpoch: authEpochRef.current,
        };
      },
    }),
    [activeRuntime, recordManager],
  );

  const openingConfig = transitioning
    ? launchTransitionRef.current.current()?.config
    : null;

  return {
    connection: {
      status: connectionSnapshot.status,
      closed: viewRecord?.closed ?? false,
      error: transport.error,
      opened:
        connectionSnapshot.session?.opened ??
        (viewRecord?.closed || viewSuspended
          ? (viewRecord?.payload?.opened ?? null)
          : null),
      recovery: viewSuspended
        ? {
            ...connectionSnapshot.recovery,
            ...transport.recovery,
            sessionId: connectionSnapshot.recovery.sessionId,
            phase:
              transport.phase === "authenticated"
                ? "hydrating"
                : "reconnecting",
          }
        : connectionSnapshot.recovery,
      diagnostics: transport.diagnostics,
      capabilities:
        connectionSnapshot.session?.capabilities ??
        connectionSnapshot.serverCapabilities,
      connected:
        connectionSnapshot.phase === "ready" &&
        connectionSnapshot.status === "connected" &&
        connectionSnapshot.session !== null &&
        connectionSnapshot.recovery.phase === "healthy",
      authenticated: serverConnection.snapshot.authenticated,
      server: {
        phase: serverConnection.snapshot.phase,
        status: serverConnection.snapshot.status,
        recovery: serverConnection.snapshot.recovery,
      },
      restoreRejected,
      restoreGoneSessionId,
      clearRestoreGone: () => setRestoreGoneSessionId(null),
      recoveryNotice,
      dismissRecoveryNotice: () => setRecoveryNotice(null),
      recoveryPending,
      retryRecovery,
      dismissError: () => selectedRecord()?.runtime.reportError(null),
      connect,
      restore,
      disconnect,
    },
    conversation: {
      timeline,
      setTimeline: (update) => {
        if (!viewRecord || recordManager.get(viewRecord.scope) !== viewRecord)
          return;
        viewRecord.timeline =
          typeof update === "function" ? update(viewRecord.timeline) : update;
        if (viewRecord.selected) setTimeline(viewRecord.timeline);
      },
      queue: turnController.queue,
      dispatchingTurnId: turnController.dispatchingTurnId,
      turnRecovery: turnController.turnRecovery,
      retryTurnRecovery: turnController.retryTurnRecovery,
      continueWithoutTurn: turnController.continueWithoutTurn,
      interruptible: turnController.interruptible,
      interruptingTurnId: turnController.interruptingTurnId,
      enqueuePrompt: turnController.enqueuePrompt,
      redoRequest: turnController.redoRequest,
      canSendPendingNow: viewRecord?.controller.canSendPendingNow() ?? false,
      sendPendingNow: () =>
        viewRecord &&
        !viewRecord.closed &&
        recordManager.get(viewRecord.scope) === viewRecord
          ? viewRecord.controller.sendPendingNow()
          : Promise.resolve(),
      cancelQueuedPrompt: turnController.cancelQueuedPrompt,
      canSteerQueued: (turn) =>
        viewRecord?.controller.canSteerQueued(turn) ?? false,
      steerQueued: (turnId, expectedTurnId) =>
        viewRecord &&
        !viewRecord.closed &&
        recordManager.get(viewRecord.scope) === viewRecord
          ? viewRecord.controller.steerQueued(turnId, expectedTurnId)
          : false,
      canFollowUpQueued: (turn) =>
        viewRecord?.controller.canFollowUpQueued(turn) ?? false,
      followUpQueued: (turnId, expectedTurnId) =>
        viewRecord &&
        !viewRecord.closed &&
        recordManager.get(viewRecord.scope) === viewRecord
          ? viewRecord.controller.followUpQueued(turnId, expectedTurnId)
          : false,
      steeringEnabled: viewRecord?.controller.steeringEnabled() ?? false,
      steerUnknown: viewRecord?.controller.steerUnknown() ?? false,
      retrySteerDelivery: () => {
        // Same staleness guard as sendPendingNow: a closed record or a
        // record no longer owned by the manager must not re-dispatch.
        if (
          viewRecord &&
          !viewRecord.closed &&
          recordManager.get(viewRecord.scope) === viewRecord
        ) {
          viewRecord.controller.retrySteerDelivery();
        }
      },
      canSteerInput: canSteerInputNow(),
      setSteeringEnabled: (value) => {
        if (
          !viewRecord ||
          viewRecord.closed ||
          recordManager.get(viewRecord.scope) !== viewRecord
        )
          return;
        viewRecord.controller.setSteeringEnabled(
          value === "toggle" ? !viewRecord.controller.steeringEnabled() : value,
        );
        setDraftRevision((revision) => revision + 1);
      },
      inputError: viewDraft?.error ?? null,
      reasoningEffort: viewDraft?.effort,
      showReasoning: viewDraft?.showReasoning ?? true,
      setShowReasoning: (value) => {
        if (viewRecord) composerDrafts.setShowReasoning(viewRecord, value);
      },
      setReasoningEffort: (value) => {
        if (viewRecord) composerDrafts.setEffort(viewRecord, value);
      },
      attachments: viewDraft?.images ?? null,
      prepareAttachments: () =>
        viewRecord
          ? composerDrafts.prepareImages(viewRecord)
          : Promise.resolve(null),
      interruptedPrompt: viewRecord
        ? composerDrafts.peekRestore(viewRecord)
        : null,
      takeInterruptedPrompt: () =>
        viewRecord ? composerDrafts.consumeRestore(viewRecord) : null,
      serverResuming: viewRecord?.serverResuming ?? false,
      interrupt: turnController.interrupt,
    },
    interactions: {
      ...interactionSnapshot,
      respondApproval: (decision, scope, scopeOverride) =>
        interactionLedger?.getSnapshot().approval ===
        interactionSnapshot.approval
          ? (interactionLedger?.respondApproval(
              decision,
              scope,
              undefined,
              scopeOverride,
            ) ?? Promise.resolve())
          : Promise.resolve(),
      respondQuestion: (answers) =>
        interactionLedger?.getSnapshot().question ===
        interactionSnapshot.question
          ? (interactionLedger?.respondQuestion(answers) ?? Promise.resolve())
          : Promise.resolve(),
    },
    safety: {
      permission,
      diffReview,
      changes: viewRecord?.changes ?? [],
      turnChanges: viewRecord?.turnChanges,
      refreshPermission: () => codingSafetyController.refreshPermission(),
      rereadPermission: codingSafetyController.rereadPermission,
      updatePermission: codingSafetyController.updatePermission,
      gatePermissionSet: codingSafetyController.gatePermissionSet,
      permissionHeld: (sessionId) => permissionTransitions.blocked(sessionId),
      openDiffReview: codingSafetyController.openDiffReview,
      closeDiffReview: codingSafetyController.closeDiffReview,
    },
    models: {
      state: modelController.state,
      refresh: modelController.refresh,
      select: modelController.select,
      management: {
        client: currentClient(),
        profileId: activeProfileId(),
        authorityKey: `${authEpochRef.current}:${currentAuthority()?.generation ?? 0}:${activeProfileId()}`,
        capabilities: currentCapabilities(),
        available:
          supportsMethod(
            currentCapabilities(),
            APPUI_ONBOARDING_METHODS.PROFILE_LLM_LIST,
          ) ||
          supportsMethod(
            currentCapabilities(),
            APPUI_ONBOARDING_METHODS.PROFILE_LLM_CATALOG,
          ),
      },
    },
    work: {
      planAvailable: planState.available,
      plan: planState.plan,
      finishedPlan: planState.finishedPlan,
    },
    workspaceProduct: {
      state: workspace,
      launch,
      transitioning,
      openingSession: openingConfig
        ? {
            cwd: openingConfig.cwd,
            profileId: openingConfig.profileId,
            sessionId: openingConfig.sessionId,
          }
        : null,
      pendingNavigation: null,
      cancelPendingNavigation: noopCancelPendingNavigation,
      backgroundTurns,
      attentionTurns,
      onboarding: onboardingController.state,
      refresh: refreshWorkspace,
      listWorkspaceSessions: workspaceController.listWorkspaceSessions,
      watchSessions,
      switchSession,
      openSession: openWorkspaceSession,
      deleteSession,
      evictSession,
      renameSession: workspaceController.renameSession,
      chooseLaunchProfile,
      cancelLaunch,
      retryOnboarding: onboardingController.prepare,
      submitOnboarding: onboardingController.submit,
    },
    protocol: {
      client: currentClient(),
      sessionScopeKey: sessionScopeKey ?? undefined,
      authorityKey: (() => {
        const authority = currentAuthority();
        return sessionScopeKey
          ? `${authority?.generation ?? 0}:${sessionScopeKey}`
          : `${authEpochRef.current}:${authority?.generation ?? 0}:${authority?.sessionId ?? ""}:${authority?.profileId ?? ""}`;
      })(),
      sessionId: currentSessionId(),
      profileId: activeProfileId(),
      isCurrent: isViewCurrent,
      refreshCapabilities: async () => {
        const authority = currentAuthority();
        if (viewRecord && authority && isViewCurrent())
          await viewRecord.runtime.refreshSessionCapabilities(
            authority.client,
            authority.sessionId,
          );
      },
      rehydrateActiveSession: async () => {
        const authority = viewRecord?.runtime.currentAuthority();
        const engine = viewRecord ? recordManager.engineFor(viewRecord) : null;
        if (!viewRecord || !authority || !engine || !isViewCurrent()) return;
        const lease = engine.acquireHistoryMutation(viewRecord, authority, {
          workspaceWide: false,
        });
        if (!lease) return;
        try {
          await engine.rehydrateRecord(viewRecord, authority, lease);
        } finally {
          lease.release();
        }
      },
      currentTurnId: () =>
        isViewCurrent()
          ? (viewRecord?.controller.queueSnapshot().active?.turnId ?? null)
          : null,
      claimConnectorRequest: (turnId, id) => {
        if (
          !viewRecord ||
          !isViewCurrent() ||
          viewRecord.controller.queueSnapshot().active?.turnId !== turnId
        )
          return false;
        if (viewRecord.connectorRequests?.turnId !== turnId) {
          viewRecord.connectorRequests = { turnId, ids: new Set() };
        }
        const ids = viewRecord.connectorRequests.ids;
        if (ids.has(id)) return false;
        ids.add(id);
        return true;
      },
      selectResumed: (record) => {
        if (
          !isViewCurrent() ||
          !viewRecord ||
          recordManager.get(record.scope) !== record ||
          record.closed ||
          deletionFenceRef.current.isRetired(record.scope.sessionId) ||
          !record.payload ||
          record.scope.endpoint !== viewRecord.scope.endpoint ||
          record.scope.authorityEpoch !== viewRecord.scope.authorityEpoch ||
          record.scope.profileId !== viewRecord.scope.profileId ||
          record.scope.workspaceRoot !== viewRecord.scope.workspaceRoot ||
          record.runtime.getSnapshot().phase !== "ready" ||
          record.runtime.getSnapshot().recovery.phase !== "healthy"
        )
          return false;
        candidateAbortRef.current?.abort();
        candidateAbortRef.current = null;
        candidateSessionIdRef.current = null;
        launchTransitionRef.current.cancel();
        recordManager.select(record.scope);
        installSelectedRecord(record);
        markTransitioning(false);
        return true;
      },
      resumeBinding: async () => {
        const authority = viewRecord?.runtime.currentAuthority();
        if (!viewRecord || !authority || !isViewCurrent())
          throw new Error("Open a confirmed Session first.");
        const { createResumeBinding } =
          await import("../resume/resume-binding.ts");
        if (!isViewCurrent())
          throw new Error(
            "History browsing authority changed. Reopen its controls.",
          );
        return createResumeBinding({
          manager: recordManager.engineFor(viewRecord)!,
          record: viewRecord,
          isSourceCurrent: isViewCurrent,
        });
      },
      historyBinding: async (applyPrefill, onForkOpened) => {
        const authority = viewRecord?.runtime.currentAuthority();
        if (!viewRecord || !authority)
          throw new Error("Open a confirmed Session first.");
        const { createHistoryBinding } =
          await import("../history/history-binding.ts");
        if (
          recordManager.get(viewRecord.scope) !== viewRecord ||
          !viewRecord.runtime.isCurrent(authority)
        )
          throw new Error("History authority changed. Reopen its controls.");
        return createHistoryBinding({
          manager: recordManager.engineFor(viewRecord)!,
          record: viewRecord,
          ...(applyPrefill ? { applyPrefill } : {}),
          ...(onForkOpened ? { onForkOpened } : {}),
        });
      },
      reviewBinding: async () => {
        const authority = viewRecord?.runtime.currentAuthority();
        if (!viewRecord || !authority)
          throw new Error("Open a confirmed Session first.");
        const { createNativeReviewBinding } =
          await import("../review/native-review.ts");
        if (
          recordManager.get(viewRecord.scope) !== viewRecord ||
          !viewRecord.runtime.isCurrent(authority)
        )
          throw new Error("Review authority changed. Reopen its controls.");
        return createNativeReviewBinding({
          manager: recordManager.engineFor(viewRecord)!,
          record: viewRecord,
        });
      },
      backgroundSessions,
    },
  };
}

function launchProfileConfig(
  config: SessionConnectionInput,
  profileId: string,
): SessionConnectionInput {
  return {
    ...config,
    sessionId: bindWebSessionIdToProfile(config.sessionId, profileId),
    profileId,
  };
}

function normalizeConnectionInput(
  input: SessionConnectionInput,
): SessionConnectionInput {
  return {
    endpoint: input.endpoint.trim(),
    token: input.token,
    sessionId: input.sessionId.trim(),
    profileId: input.profileId.trim(),
    cwd: input.cwd.trim(),
  };
}

function isFatalSessionContractError(message: string): boolean {
  return (
    message.startsWith("Server protocol contract is incompatible") ||
    message.startsWith("Server lacks the coding Session contract") ||
    message === "session/hydrate returned an invalid result" ||
    // Hydrate landed on a different session than the one we opened —
    // retrying would loop forever on a routing fault (see issue #13).
    message === "session/hydrate returned another session" ||
    message === "session/hydrate returned another workspace stream" ||
    message.startsWith("session/hydrate returned session ")
  );
}

function isRetryableHydrateFailure(reason: unknown): boolean {
  const message = errorMessage(reason);
  return (
    message.includes("response_bytes_limit") ||
    message.includes("mutation_count_limit") ||
    message.includes("event_count_limit")
  );
}

function assertCompatibleProtocol(
  capabilities: UiProtocolCapabilities | undefined,
): void {
  const error = coreProtocolCompatibilityError(capabilities);
  if (error) {
    throw new Error(`Server protocol contract is incompatible: ${error}`);
  }
}

function assertCodingSessionContract(
  capabilities: UiProtocolCapabilities | undefined,
): void {
  const missing = missingCodingSessionRequirements(capabilities);
  if (missing.length) {
    throw new Error(
      `Server lacks the coding Session contract: ${missing.join(", ")}`,
    );
  }
}

/**
 * A pooled-transport reconnect recovers EVERY managed record at once. A failure
 * in some record must not tear down the whole workspace: only a failure of the
 * record the user is currently on (`selectedSessionId`) is fatal. Every other
 * failure is a NON-FATAL notice listing the affected Sessions.
 */
interface RecoverySurfacing {
  /** Fatal workspace error, or null when the live Session survived. */
  fatal: string | null;
  /** Non-fatal, dismissible notice, or null when nothing failed. */
  notice: { message: string; failedSessionIds: string[] } | null;
}

/**
 * What a healthy recovery may retire: the fatal it set itself, and the
 * navigation block the recovered turn may have just resolved. Anything else in
 * `state.error` (a failed launch) still stands.
 */
function recoveryMayClearError(
  error: string,
  ownFatal: string | null,
): boolean {
  return error === ownFatal || error === TURN_RECOVERY_NAVIGATION_MESSAGE;
}

function planRecoverySurfacing(
  results: ReadonlyArray<SessionRecordRecoveryResult>,
  selectedSessionId: string | null,
): RecoverySurfacing {
  const failed = results.filter((result) => result.state === "failed");
  if (!failed.length) return { fatal: null, notice: null };
  const selected = failed.find(
    (result) => result.sessionId === selectedSessionId,
  );
  const message = `${failed.length} Session(s) could not be recovered; their work has not been replayed. Reconnect or inspect the affected Session.`;
  // The Session the user is on can never be silently degraded — that is fatal.
  if (selected) return { fatal: message, notice: null };
  // Other Sessions failed while the live Session survived: stay usable.
  return {
    fatal: null,
    notice: { message, failedSessionIds: failed.map((f) => f.sessionId) },
  };
}

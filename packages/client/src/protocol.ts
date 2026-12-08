export {
  BACKGROUND_RUN_RESUME,
  supportsBackgroundRuns,
  type BackgroundRun,
} from "./background-runs.ts";
export {
  SESSION_HISTORY_SEARCH,
  type HistoryHit,
  type SearchScope,
} from "./session-search.ts";
export {
  supportsSnapshotShares,
  type SnapshotShare,
  type ShareSource,
} from "./snapshot-shares.ts";
export {
  INSTRUCTIONS_READ,
  INSTRUCTIONS_UPDATE,
  type InstructionSource,
} from "./session-instructions.ts";
export {
  DEFAULT_MAX_BROWSER_FRAME_BYTES,
  SESSION_BROWSER_FRAME_NOTIFICATION,
  SESSION_BROWSER_READ,
  SESSION_BROWSER_UNWATCH,
  SESSION_BROWSER_UPDATED_NOTIFICATION,
  SESSION_BROWSER_VIEW_FEATURE,
  SESSION_BROWSER_WATCH,
  SESSION_BROWSER_WATCH_ENDED_NOTIFICATION,
  classifySessionBrowserRpcError,
  compareBrowserFrameOrder,
  decodeBrowserFrameBytes,
  parseSessionBrowserFrame,
  parseSessionBrowserState,
  parseSessionBrowserUnwatchResult,
  parseSessionBrowserUpdatedEvent,
  parseSessionBrowserWatchEndedEvent,
  parseSessionBrowserWatchResult,
  readSessionBrowserUnavailableReason,
  resolveSessionBrowserRef,
  sanitizeBrowserOrigin,
  supportsSessionBrowserView,
  type FrameOrderComparison,
  type SessionBrowserFrame,
  type SessionBrowserLimits,
  type SessionBrowserMimeType,
  type SessionBrowserRpcErrorKind,
  type SessionBrowserState,
  type SessionBrowserStateKind,
  type SessionBrowserUnavailableReason,
  type SessionBrowserUnwatchResult,
  type SessionBrowserUpdatedEvent,
  type SessionBrowserViewport,
  type SessionBrowserWatchEndReason,
  type SessionBrowserWatchEndedEvent,
  type SessionBrowserWatchResult,
} from "./session-browser.ts";
export {
  SESSION_BROWSER_CONTROL_HEARTBEAT,
  SESSION_BROWSER_CONTROL_RESUME,
  SESSION_BROWSER_CONTROL_RETURN,
  SESSION_BROWSER_CONTROL_TAKE,
  SESSION_BROWSER_EFFECT_CHECK,
  SESSION_BROWSER_EFFECTS_FEATURE,
  SESSION_BROWSER_FORGET,
  SESSION_BROWSER_HANDOFF_FEATURE,
  SESSION_BROWSER_INPUT,
  SESSION_BROWSER_LOGIN_SET,
  classifySessionBrowserHandoffError,
  parseSessionBrowserControl,
  parseSessionBrowserEffect,
  parseSessionBrowserEffectCheckResult,
  parseSessionBrowserForgetResult,
  parseSessionBrowserHeartbeatResult,
  parseSessionBrowserLoginResult,
  parseSessionBrowserResumeResult,
  parseSessionBrowserReturnResult,
  parseSessionBrowserTakeResult,
  supportsSessionBrowserEffects,
  supportsSessionBrowserHandoff,
  type SessionBrowserControlMode,
  type SessionBrowserControlState,
  type SessionBrowserEffectCheckResult,
  type SessionBrowserEffectOutcome,
  type SessionBrowserEffectState,
  type SessionBrowserForgetResult,
  type SessionBrowserHandoffErrorKind,
  type SessionBrowserHeartbeatResult,
  type SessionBrowserInputEvent,
  type SessionBrowserInputParams,
  type SessionBrowserLoginResult,
  type SessionBrowserResumeResult,
  type SessionBrowserReturnResult,
  type SessionBrowserTakeResult,
} from "./session-browser-handoff.ts";
export {
  SESSION_BROWSER_AGENT_INPUT_FEATURE,
  parseSessionBrowserAgentAction,
  supportsSessionBrowserAgentInput,
  type SessionBrowserAgentActionKind,
  type SessionBrowserAgentActionState,
  type SessionBrowserAgentActionStatus,
} from "./session-browser-agent-input.ts";
export {
  STORAGE_CLEANUP_APPLY_METHOD,
  STORAGE_CLEANUP_FEATURE,
  STORAGE_CLEANUP_PREVIEW_METHOD,
  STORAGE_USAGE_FEATURE,
  STORAGE_USAGE_METHOD,
  parseStorageCleanupApplyResult,
  parseStorageCleanupPreviewResult,
  parseStorageUsageResult,
  readStorageErrorReason,
  supportsStorageCleanup,
  supportsStorageUsage,
  type StorageCategoryKey,
  type StorageCategoryUsage,
  type StorageCleanupApplyResult,
  type StorageCleanupFailure,
  type StorageCleanupPreviewParams,
  type StorageCleanupPreviewResult,
  type StorageCleanupTarget,
  type StorageUsageParams,
  type StorageUsageResult,
} from "./storage.ts";
export { branchAtSessionOpen } from "./session.ts";
export type {
  TurnCommitCommands,
  CommitReceipt,
  CommitReview,
} from "./turn-commit.ts";
export { SAMPLE_WORKSPACE_PREPARE } from "./sample-workspace.ts";
export { DIFF_WORKSPACE_GET } from "./diff-methods.ts";
// Transport-free public protocol surface for render-time consumers.
export type { OctosUiClient } from "./client.ts";
export {
  SESSION_EXECUTION_ENVIRONMENT_FEATURE,
  SESSION_EXECUTION_ENVIRONMENT_READ,
  parseExecutionEnvironmentResult,
} from "./execution-environment.ts";
export type {
  ExecutionEnvironmentReadParams,
  ExecutionEnvironmentResult,
} from "./execution-environment.ts";
export { OctosUiProtocolError } from "./protocol-error.ts";
export {
  CHAT_CREATE_METHOD,
  CHAT_WORKSPACE_UI_FEATURE,
  SESSION_WORK_MODE_UI_FEATURE,
  WORK_MODE_UI_FEATURES,
} from "./work-mode.ts";
export type { WorkMode } from "./work-mode.ts";
export {
  coreProtocolCompatibilityError,
  SUPPORTED_OCTOS_CONTRACT,
} from "./contract.ts";
export {
  CORE_UI_FEATURES,
  CORE_UI_KNOWN_FEATURES,
  CORE_UI_METHODS,
  CORE_UI_NOTIFICATION_METHODS,
  CORE_UI_PROTOCOL,
  CORE_UI_SERVER_METHODS,
} from "./generated/core-contract.ts";
export { isRecord } from "./rpc.ts";
export { APPUI_INVENTORY_METHODS } from "./inventory-methods.ts";
export { APPUI_SERVER_METHODS } from "./server-methods.ts";
export {
  APPUI_SKILL_METHODS,
  APPUI_SKILL_ACTION_METHODS,
  SKILL_ACTIONS_UI_FEATURE,
  SKILL_ACTION_JOBS_UI_FEATURE,
  SKILLS_REVIEWED_INSTALL_FEATURE,
} from "./skill-methods.ts";
export {
  APPUI_MEMORY_ENTRY_METHODS,
  APPUI_MEMORY_PROMOTE_METHOD,
  APPUI_MEMORY_SESSION_SCOPE_FEATURE,
  APPUI_MEMORY_REQUEST_METHOD,
  MEMORY_VERSION_CONFLICT_CODE,
} from "./memory-methods.ts";
export { APPUI_RESEARCH_METHODS } from "./research-methods.ts";
export { APPUI_DIFF_METHODS } from "./diff-methods.ts";
export {
  APPUI_CONTEXT_METHODS,
  applyContextNotification,
  createContextCommands,
  parseCompactResult,
  parseContextSnapshot,
  parseContextState,
} from "./context.ts";
export type {
  ContextState,
  ContextSnapshot,
  ContextCompaction,
  ContextNormalization,
  CompactResult,
} from "./context.ts";
export type {
  WorkspaceSnapshot,
  SnapshotList,
  SnapshotRestore,
  RollbackResult,
  ForkResult,
  ReviewStartResult,
} from "./history.ts";
export type {
  IncomingFrame,
  RpcFailure,
  RpcNotification,
  RpcRequest,
  RpcSuccess,
} from "./rpc.ts";
export { parseProjectionEnvelope } from "./projection.ts";
export { parseSessionOpenResult } from "./session.ts";
export { parseReplayLossyEvent } from "./replay-events.ts";
export { parseImGroupSender, parseSessionHydrateResult } from "./hydrate.ts";
export {
  isPreviewId,
  parseDiffPreviewGetResult,
  parsePermissionProfileListResult,
  parsePermissionProfileSetResult,
} from "./coding.ts";
export {
  isProtocolUuid,
  parsePlanUpdated,
  parseTaskOutputDelta,
  parseTaskUpdated,
} from "./supervision.ts";
export { parseSessionStatusReadResult } from "./session-status-result.ts";
export {
  parseTaskArtifactListResult,
  parseTaskArtifactReadResult,
  parseTaskCancelResult,
  parseTaskListResult,
  parseTaskOutputReadResult,
} from "./task-results.ts";
export {
  parseConfigCapabilitiesListResult,
  parseLaunchResolveResult,
  parseSessionDeleteResult,
  parseSessionFilesListResult,
  parseSessionListResult,
  parseSessionTitleSetResult,
  parseTokenCostUpdate,
  parseUiProtocolCapabilities,
} from "./workspace.ts";
export {
  APPUI_ONBOARDING_FEATURES,
  APPUI_ONBOARDING_METHODS,
  LOCAL_MODELS_METHOD,
  APPUI_WORKSPACE_BROWSE_METHODS,
} from "./onboarding-methods.ts";
export {
  parseWorkspaceCreateResult,
  parseWorkspaceListResult,
  supportsWorkspaceBrowse,
  workspaceBrowseRefusal,
  WORKSPACE_BROWSE_MAX_ENTRIES,
  WORKSPACE_CREATE_REFUSAL_KINDS,
  WORKSPACE_FOLDER_NAME_MAX_BYTES,
  WORKSPACE_LIST_REFUSAL_KINDS,
} from "./workspace-browse.ts";
export type {
  WorkspaceBrowseRefusal,
  WorkspaceBrowseRefusalKind,
  WorkspaceCreateParams,
  WorkspaceCreateRefusalKind,
  WorkspaceCreateResult,
  WorkspaceFolderEntry,
  WorkspaceListParams,
  WorkspaceListRefusalKind,
  WorkspaceListResult,
} from "./workspace-browse.ts";
export {
  parseLlmCatalogResult,
  parseLlmFetchModelsResult,
  parseProfileLlmConfigResult,
  parseProfileLlmDeleteResult,
  parseProfileLlmListResult,
  parseProfileLlmSelectResult,
  parseLlmTestResult,
  parseLlmUpsertResult,
  parseLocalProfileCreateResult,
} from "./onboarding.ts";
export {
  approvalDiffPreviewId,
  approvalResolutionId,
  notificationDiffPreviewId,
  parseApprovalRequested,
  parseFileMutationNotice,
  parseUserQuestionRequested,
  supportsFeature,
  supportsMethod,
} from "./interaction.ts";
export {
  parseApprovalRespondResult,
  parseUserQuestionRespondResult,
} from "./interaction-responses.ts";
export type { FileMutationNotice } from "./interaction.ts";
export type {
  ApprovalDecision,
  ApprovalRequested,
  ApprovalRespondParams,
  ApprovalRespondResult,
  ApprovalScope,
  ConnectionStatus,
  ConfigCapabilitiesListResult,
  DiffPreview,
  DiffPreviewFile,
  DiffPreviewGetParams,
  DiffPreviewGetResult,
  DiffPreviewHunk,
  DiffPreviewLine,
  ProjectionEnvelopeV2,
  ProjectionPayload,
  PermissionNetworkPolicy,
  PermissionProfileListParams,
  PermissionProfileListResult,
  PermissionProfileMode,
  PermissionProfileSelection,
  PermissionProfileSetParams,
  PermissionProfileSetResult,
  PermissionProfileUpdate,
  OutputCursor,
  PlanItem,
  PlanItemStatus,
  PlanUpdated,
  SessionStatusReadResult,
  RuntimeHealthStatus,
  SessionCursorStatus,
  SessionDeleteParams,
  SessionDeleteResult,
  SessionTitleSetParams,
  SessionTitleSetResult,
  SessionFileInfo,
  SessionFilesListParams,
  SessionFilesListResult,
  SessionListEntry,
  SessionListParams,
  SessionListResult,
  SessionUsageStatus,
  TokenCostUpdate,
  TaskArtifactListParams,
  TaskArtifactListResult,
  TaskArtifactReadParams,
  TaskArtifactReadResult,
  TaskArtifactRecord,
  TaskCancelParams,
  TaskCancelResult,
  TaskListEntry,
  TaskListParams,
  TaskListResult,
  TaskOutputReadLimitation,
  TaskOutputDelta,
  TaskOutputReadParams,
  TaskOutputReadResult,
  TaskRuntimeState,
  TaskUpdated,
  ReplayLossyEvent,
  HydratedFileMutation,
  HydratedMessage,
  HydratedTurn,
  LaunchDecisionKind,
  LaunchResolveParams,
  LaunchResolveResult,
  SessionHydrateParams,
  SessionHydrateResult,
  SessionOpened,
  SessionOpenParams,
  SessionOpenResult,
  TurnStartParams,
  UiCursor,
  UiProtocolCapabilities,
  UiProtocolVersion,
  UserQuestion,
  UserQuestionAnswer,
  UserQuestionOption,
  UserQuestionRequested,
  UserQuestionRespondParams,
  UserQuestionRespondResult,
} from "./types.ts";
export type {
  LlmCatalogEndpoint,
  LlmCatalogFamily,
  LlmCatalogModel,
  LlmCatalogResult,
  LlmFetchModelsParams,
  LlmFetchModelsResult,
  LlmModelFetchSelection,
  LlmProvisionParams,
  LlmRouteSelection,
  LlmSelection,
  LlmTestResult,
  LlmUpsertResult,
  ProfileLlmConfigReadParams,
  ProfileLlmConfigResult,
  ProfileLlmConfiguredModel,
  ProfileLlmConfiguredRoute,
  ProfileLlmDeleteParams,
  ProfileLlmDeleteResult,
  ProfileLlmListParams,
  ProfileLlmListResult,
  ProfileLlmModel,
  ProfileLlmSelectParams,
  ProfileLlmSelectResult,
  LocalProfileCreateParams,
  LocalProfileCreateResult,
} from "./onboarding.ts";
export { buildUiProtocolUrl, UI_PROTOCOL_PATH } from "./url.ts";
export type { TurnMedia } from "./media.ts";

export type {
  DeliveredTextChange,
  DeliveredTextCommands,
  DeliveredTextSnapshot,
} from "./delivered-text.ts";
export { MAX_EDIT_BYTES } from "./delivered-text.ts";

export {
  supportsConnectorForm,
  parseConnectorField,
  type ConnectorRequestScope,
} from "./connector-elicitation.ts";

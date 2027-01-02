export const TURN_FOLLOWUP_SUGGESTED = "turn/followup_suggested";
export const SESSION_TITLE_UPDATED = "session/title_updated";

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
export { branchAtSessionOpen } from "./session.ts";
export type {
  TurnCommitCommands,
  CommitReceipt,
  CommitReview,
} from "./turn-commit.ts";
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
  SUPPORTED_UI_PROTOCOLS,
  UI_PROTOCOL_V2,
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
export {
  completeMessageCount,
  parseImGroupSender,
  parseSessionHydrateResult,
} from "./hydrate.ts";
export {
  isPreviewId,
  parseDiffPreviewGetResult,
  parsePermissionProfileListResult,
  parsePermissionProfileSetResult,
} from "./coding.ts";
export { isProtocolUuid, isSteerTurnId } from "./protocol-id.ts";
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
export { parseLocalProfileCreateResult } from "./onboarding.ts";
export {
  approvalDiffPreviewId,
  approvalResolutionId,
  notificationDiffPreviewId,
  parseApprovalRequested,
  parseFileMutationNotice,
  parseUserQuestionRequested,
  supportsFeature,
  supportsMethod,
  TURN_STEER_ACTIVE_ONLY,
  userQuestionResolutionId,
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
  TurnUsageMetrics,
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
export {
  NOTEBOOK_UI_FEATURE,
  NOTEBOOK_METHODS,
  NOTEBOOK_EVENTS,
  supportsNotebook,
  parseCitationRef,
  parseCitationList,
  parseNotebookSourceRecord,
  parseNotebookChunkHit,
  parseNotebookNoteRecord,
} from "./notebook.ts";
export type {
  GroundingMode,
  NotebookSourceKind,
  NotebookSourceStatus,
  NotebookPageInput,
  NotebookSourceRecord,
  NotebookSourceChunksResult,
  NotebookChunkHit,
  CitationRef,
  NotebookNoteRecord,
  NotebookSourceAddInput,
  NotebookSourceUpdateInput,
  NotebookNoteUpsertInput,
  NotebookCommands,
} from "./notebook.ts";
export {
  PEERS_UI_FEATURE,
  PEERS_APP_BINDING_UI_FEATURE,
  BOARD_UI_FEATURE,
  OASP_CONTROL_UI_FEATURE,
  CODEMODE_UI_FEATURE,
  TURN_FOLLOW_UP_UI_FEATURE,
  SESSION_TREE_UI_FEATURE,
  SESSION_CHECKPOINTS_UI_FEATURE,
  EXTENSIONS_UI_FEATURE,
  COMMANDS_UI_FEATURE,
  PEER_METHODS,
  BOARD_METHODS,
  OASP_CONTROL_METHODS,
  TURN_QUEUE_METHODS,
  SESSION_TREE_METHODS,
  SESSION_CHECKPOINT_METHODS,
  EXTENSION_METHODS,
  COMMAND_METHODS,
  COLLAB_EVENTS,
  supportsPeers,
  supportsBoard,
  supportsOaspControl,
  supportsCodeMode,
  supportsTurnFollowUp,
  supportsSessionTree,
  supportsSessionCheckpoints,
  supportsExtensions,
  supportsCommands,
  createCollabCommands,
} from "./collab.ts";
export type {
  PeerKind,
  PeerStatus,
  TurnOriginKind,
  TurnOrigin,
  PeerSummary,
  PeerContextSummary,
  BoardTaskStatus,
  BoardPost,
  BoardTask,
  BoardScopeOverlap,
  OaspEngineLoad,
  OaspStatusResult,
  TurnFollowUpResult,
  SessionTreeNode,
  SessionTreeGetResult,
  SessionTreeSwitchResult,
  WorkspaceCheckpointInfo,
  SessionCheckpointsListResult,
  SessionCheckpointRestoreResult,
  ExtensionSummary,
  ExtensionListResult,
  CommandSummary,
  CommandListResult,
  CommandExpandResult,
  CollabCommands,
  RpcInvoker,
} from "./collab.ts";

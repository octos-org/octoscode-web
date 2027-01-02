import type { ContextSnapshot } from "./context.ts";
import type { TurnMedia } from "./media.ts";
import type { CitationRef, GroundingMode } from "./notebook.ts";

export interface UiCursor {
  stream: string;
  seq: number;
}

export interface UiProtocolVersion {
  protocol: string;
  schema_version: number;
  jsonrpc: string;
}

export interface UiProtocolCapabilities {
  version: UiProtocolVersion;
  capabilities_schema_version: number;
  supported_methods: string[];
  supported_notifications: string[];
  supported_features?: string[];
  unsupported?: Array<{ method: string; reason: string }>;
}

export type ApprovalDecision = "approve" | "deny";
export type ApprovalScope =
  "request" | "turn" | "session" | "tool" | "chat_connector_tool";

export interface ApprovalRequested {
  sessionId: string;
  topic?: string;
  approvalId: string;
  turnId: string;
  toolName: string;
  title: string;
  body: string;
  approvalKind?: string;
  risk?: string;
  suggestedScope?: string;
  typedDetails?: unknown;
  renderHints?: unknown;
}

export interface ApprovalRespondParams {
  session_ref?: string;
  session_id: string;
  approval_id: string;
  decision: ApprovalDecision;
  approval_scope?: ApprovalScope;
  scope?: string;
  client_note?: string;
}

export interface ApprovalRespondResult {
  approval_id: string;
  accepted: boolean;
  status: string;
  runtime_resumed: boolean;
}

export interface UserQuestionOption {
  label: string;
  description: string;
}

export interface UserQuestion {
  header: string;
  question: string;
  options: UserQuestionOption[];
  multiSelect: boolean;
  allowFreeText: boolean;
}

export interface UserQuestionRequested {
  sessionId: string;
  topic?: string;
  questionId: string;
  turnId: string;
  title: string;
  body: string;
  questions: UserQuestion[];
}

export interface UserQuestionAnswer {
  selected_labels?: string[];
  free_text?: string;
}

export interface UserQuestionRespondParams {
  session_id: string;
  question_id: string;
  answers: UserQuestionAnswer[];
  client_note?: string;
}

export interface UserQuestionRespondResult {
  question_id: string;
  accepted: boolean;
  runtime_resumed: boolean;
}

export type PermissionProfileMode =
  "read_only" | "workspace_write" | "danger_full_access";
export type PermissionNetworkPolicy = "allow" | "deny";

export interface PermissionProfileSelection {
  mode: PermissionProfileMode;
  network: PermissionNetworkPolicy;
}

export interface PermissionProfileUpdate {
  mode?: PermissionProfileMode;
  network?: PermissionNetworkPolicy;
  approval_policy?: "on-request" | "never";
}

export interface PermissionProfileListParams {
  session_id: string;
}

export interface PermissionProfileSetParams {
  session_id: string;
  update: PermissionProfileUpdate;
  runtime_mode?: string;
}

export interface PermissionProfileListResult {
  session_id: string;
  current: PermissionProfileSelection;
  profiles: PermissionProfileSelection[];
}

export interface PermissionProfileSetResult {
  session_id: string;
  current: PermissionProfileSelection;
  applied: boolean;
}

export interface DiffPreviewGetParams {
  session_id: string;
  preview_id: string;
}

export interface DiffPreviewLine {
  kind: string;
  content: string;
  old_line?: number;
  new_line?: number;
}

export interface DiffPreviewHunk {
  header: string;
  lines: DiffPreviewLine[];
}

export interface DiffPreviewFile {
  path: string;
  old_path?: string;
  status: string;
  hunks: DiffPreviewHunk[];
}

export interface DiffPreview {
  session_id: string;
  preview_id: string;
  title?: string;
  files: DiffPreviewFile[];
}

export interface WorkspaceGitDiffMeta {
  branch: string | null;
  detached: boolean;
  staged_count: number;
  unstaged_count: number;
  untracked_count: number;
  truncated: boolean;
}

export interface DiffPreviewGetResult {
  status: string;
  source: string;
  preview: DiffPreview;
  git?: WorkspaceGitDiffMeta;
}

export type TaskRuntimeState =
  "pending" | "running" | "completed" | "failed" | "cancelled" | string;

export interface OutputCursor {
  offset: number;
}

export interface TaskListParams {
  session_id: string;
  topic?: string;
}

export interface TaskListEntry {
  id: string;
  tool_name: string;
  tool_call_id: string;
  state: TaskRuntimeState;
  status: string;
  lifecycle_state: string;
  runtime_state: string;
  source?: string;
  role?: string;
  summary?: string;
  artifact_count?: number;
  runtime_policy_stamp?: unknown;
  parent_session_key?: string;
  child_session_key?: string;
  child_terminal_state?: string;
  child_join_state?: string;
  child_joined_at?: string;
  child_failure_action?: string;
  runtime_detail?: unknown;
  workflow_kind?: string;
  current_phase?: string;
  started_at: string;
  updated_at: string;
  completed_at?: string;
  output_files: string[];
  error?: string;
  session_key?: string;
}

export interface TaskListResult {
  session_id: string;
  topic?: string;
  tasks: TaskListEntry[];
}

export interface TaskCancelParams {
  task_id: string;
  session_id?: string;
  profile_id?: string;
}

export interface TaskCancelResult {
  task_id: string;
  status: TaskRuntimeState;
}

export interface TaskOutputReadParams {
  session_id: string;
  task_id: string;
  cursor?: OutputCursor;
  limit_bytes?: number;
}

export interface TaskOutputReadLimitation {
  code: string;
  message: string;
}

export interface TaskOutputReadResult {
  session_id: string;
  task_id: string;
  source: string;
  cursor: OutputCursor;
  next_cursor: OutputCursor;
  text: string;
  bytes_read: number;
  total_bytes: number;
  truncated: boolean;
  complete: boolean;
  live_tail_supported: boolean;
  is_snapshot_projection: boolean;
  task_status: string;
  runtime_state: string;
  lifecycle_state: string;
  runtime_detail?: unknown;
  output_files: string[];
  limitations: TaskOutputReadLimitation[];
}

export interface TaskArtifactRecord {
  id: string;
  title: string;
  kind: string;
  status: string;
  path?: string;
  content?: string;
}

export interface TaskArtifactListParams {
  session_id: string;
  task_id: string;
  profile_id?: string;
  agent_id?: string;
}

export interface TaskArtifactListResult {
  session_id: string;
  task_id: string;
  agent_id?: string;
  artifacts: TaskArtifactRecord[];
}

export interface TaskArtifactReadParams extends TaskArtifactListParams {
  artifact_id?: string;
  path?: string;
  cursor?: OutputCursor;
  limit_bytes?: number;
}

export interface TaskArtifactReadResult {
  session_id: string;
  task_id: string;
  agent_id?: string;
  artifact: TaskArtifactRecord;
  content?: string;
  cursor?: OutputCursor;
  next_cursor?: OutputCursor;
  has_more: boolean;
}

export interface TaskUpdated {
  sessionId: string;
  topic?: string;
  taskId: string;
  toolCallId?: string;
  turnId?: string;
  title: string;
  state: TaskRuntimeState;
  runtimeDetail?: string;
  source?: string;
  role?: string;
  summary?: string;
  artifactCount?: number;
  runtimePolicyStamp?: unknown;
}

export interface TaskOutputDelta {
  sessionId: string;
  topic?: string;
  taskId: string;
  cursor: OutputCursor;
  text: string;
}

export type PlanItemStatus = "pending" | "in_progress" | "completed" | "failed";

export interface PlanItem {
  id: string;
  title: string;
  status: PlanItemStatus;
  priority?: string;
}

export interface PlanUpdated {
  sessionId: string;
  topic?: string;
  turnId?: string;
  title?: string;
  updatedAtMs: number;
  items: PlanItem[];
}

export interface SessionStatusReadResult {
  session_id: string;
  contextSnapshot?: ContextSnapshot;
  runtime_mode?: string;
  profile_id?: string;
  cwd?: string;
  workspace_root?: string;
  active_turn_id?: string;
  runtime_policy_stamp?: Record<string, unknown>;
  model?: { model: string; provider: string; title?: string };
  permission_profile?: string;
  approval_policy?: string;
  sandbox_mode?: string;
  sandbox?: string;
  filesystem_scope?: string;
  network?: string;
  tool_policy_id?: string;
  mcp_servers: string[];
  memory_scope?: string;
  health?: RuntimeHealthStatus;
  usage?: SessionUsageStatus;
  cursor?: SessionCursorStatus;
}

export interface RuntimeHealthStatus {
  status: string;
  message?: string;
}

export interface SessionUsageStatus {
  input_tokens?: number;
  output_tokens?: number;
  cached_input_tokens?: number;
  cached_output_tokens?: number;
  estimated_cost_micros_usd?: number;
}

export interface SessionCursorStatus {
  cursor?: UiCursor;
  healthy: boolean;
  replay_supported: boolean;
  detail?: string;
}

export interface TokenCostUpdate {
  sessionId: string;
  turnId?: string;
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  totalTokens?: number;
  responseCost?: number;
  sessionCost?: number;
  currency?: string;
  model?: string;
  contextWindow?: number;
}

export interface SessionListParams {
  /** Page of authorized sessions on Octos 3.0. */
  limit?: number;
  offset?: number;
  cwd?: string;
  /** Profile whose `<cwd>/.octos/<profile>` store to list; same scope rules
   *  as `session/open` (`profile_id`). */
  profile_id?: string;
  /** Lists the profile's chats, each in its own workspace (provisional, T-B). */
  work_mode?: "chat";
}

export interface ConfigCapabilitiesListResult {
  capabilities: UiProtocolCapabilities;
}

export interface LaunchResolveParams {
  cwd: string;
  profile_id?: string;
}

export type LaunchDecisionKind =
  "resume" | "activate" | "cross_profile" | "no_profile";

export interface LaunchResolveResult {
  decision: LaunchDecisionKind;
  resolved_profile?: string;
  existing_profiles: string[];
}

export interface SessionListEntry {
  /** Unscoped 3.0 listings identify each row's own profile. */
  profile_id?: string;
  fork_origin?: {
    parent_session_id: string;
    copied_messages: number;
    after_turn?: number;
  };
  id: string;
  message_count: number;
  title?: string;
  updated_at?: string;
  last_prompt?: string;
  /**
   * Does this session have a live turn RIGHT NOW? Sourced from the server's
   * process-global active-turn registry, so it is honest about sessions this
   * connection never opened — which is the point: it is how this client sees
   * that a terminal attached to the same server is mid-turn somewhere.
   *
   * ABSENT against a server that predates the field. Absent means UNKNOWN,
   * never idle, so every reader must test for `true` rather than falsiness.
   */
  active_turn?: boolean;
  /** Durable Chat / Code mode (provisional, T-A); absent reads as Code. */
  work_mode?: "chat" | "code";
  /** A chat's own workspace, given on chat listings (provisional, T-B). */
  workspace_root?: string;
}

export interface SessionListResult {
  fork_origins_complete?: true;
  sessions: SessionListEntry[];
  /**
   * Present only when the server actually scoped the listing to one project
   * store: the canonical workspace root whose `<root>/.octos/<profile_id>` it
   * read. A `{cwd}` request to an older or `appui.sessions_in_cwd`-off server
   * returns the legacy global list without it, so rows must not be placed
   * under a workspace unless this attests the scope.
   */
  workspace_root?: string;
  /** The profile whose project store was read; present with `workspace_root`. */
  profile_id?: string;
  /**
   * Present only when the server listed the profile's chats (provisional,
   * T-B). Present with `profile_id`; without it the rows are not chats.
   */
  work_mode?: "chat";
}

/** Provisional (two-modes T-B): see `CHAT_CREATE_METHOD`. */
export interface ChatCreateParams {
  session_id: string;
  profile_id: string;
}

export interface ChatCreateResult {
  session_id: string;
  profile_id: string;
  /** The folder the server made for this chat alone. */
  workspace_root: string;
  work_mode: "chat";
}

export interface SessionDeleteParams {
  session_id: string;
}

export type SessionDeleteResult = Record<string, never>;

export interface SessionTitleSetParams {
  session_id: string;
  /** Trimmed by the server; empty or over 200 characters is rejected. */
  title: string;
}

export interface SessionTitleSetResult {
  session_id: string;
  title: string;
}

export interface SessionFileInfo {
  filename: string;
  path: string;
  size_bytes: number;
  modified_at: string;
}

export interface SessionFilesListParams {
  session_id: string;
}

export interface SessionFilesListResult {
  files: SessionFileInfo[];
}

export interface SessionFileReadParams {
  session_id: string;
  path: string;
  offset?: number;
  length?: number;
}

export interface SessionFileReadResult {
  session_id: string;
  path: string;
  size_bytes: number;
  offset: number;
  eof: boolean;
  mime_type: string;
  encoding: "base64";
  content_base64: string;
}

export interface SessionOpenParams {
  session_id: string;
  topic?: string;
  profile_id?: string;
  cwd?: string;
  after?: UiCursor;
  work_mode?: "chat" | "code" | "notebook";
}

export interface SessionOpened {
  session_id: string;
  session_ref?: string;
  active_profile_id?: string;
  cursor?: UiCursor;
  capabilities?: UiProtocolCapabilities;
  workspace_root?: string;
  panes?: unknown;
  /** Explicit session model. When absent, the server uses the profile default. */
  model?: string;
  reasoning_effort?: string | null;
  /** Durable Chat / Code / Notebook mode; absent reads as Code. */
  work_mode?: "chat" | "code" | "notebook";
  /** N175: the seat this session was granted in a team workspace. */
  seat?: "editor" | "reviewer";
}

export interface SessionOpenResult {
  opened: SessionOpened;
  session_ref?: string;
}

export interface SessionHydrateParams {
  session_id: string;
  session_ref?: string;
  after?: UiCursor;
  include?: Array<
    "messages" | "complete_messages" | "threads" | "turns" | "pending_approvals"
  >;
}

export interface TurnUsageMetrics {
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens?: number;
  cache_write_tokens?: number;
  semantic_boundary_id?: string;
  semantic_restored_tokens?: number;
  semantic_anchor_count?: number;
  tok_per_s?: number;
}

export interface HydratedMessage {
  seq: number;
  role: string;
  content: string;
  turn_id?: string;
  thread_id?: string;
  client_message_id?: string;
  persisted_at: string;
  reasoning_content?: string;
  message_id?: string;
  source?: string;
  tool_call_id?: string;
  tool_name?: string;
  is_error?: boolean;
  media: string[];
  unavailable_media?: string[];
  citations?: readonly CitationRef[];
  usage?: TurnUsageMetrics;
}

export type TurnLifecycleState =
  | "active"
  | "interrupting"
  | "completed"
  | "errored"
  | "interrupted"
  | "unknown";

export interface TurnStateGetParams {
  session_id: string;
  turn_id: string;
}

/** Narrow lifecycle slice; unconsumed optional context extensions are ignored. */
export interface TurnStateGetResult extends TurnStateGetParams {
  state: TurnLifecycleState;
  started_at?: string;
  completed_at?: string;
  thread_id?: string;
  committed_seqs: number[];
  completed_at_durable?: boolean;
}

export interface ImGroupSender {
  platform: "telegram" | "feishu";
  sender_id: string;
  display_label?: string;
}

export interface HydratedTurn {
  turn_id: string;
  state:
    | "active"
    | "interrupting"
    | "completed"
    | "errored"
    | "interrupted"
    | "unknown"
    | string;
  started_at?: string;
  completed_at?: string;
  /** True only when completed_at came from the durable terminal record. */
  completed_at_durable?: boolean;
  thread_id?: string;
  im_sender?: ImGroupSender;
  has_model_activity?: boolean;
}

/** Actual retained tool mutations, oldest first through the hydrate cursor. */
export interface HydratedFileMutation {
  path: string;
  operation: "create" | "write" | "modify" | "delete";
  preview_id?: string;
  bytes_written?: number;
}

export interface SessionHydrateResult {
  session_id: string;
  cursor: UiCursor;
  /** v2 counts persisted records before embedded tool calls are expanded. */
  message_count?: number;
  context?: unknown;
  context_state?: unknown;
  messages?: HydratedMessage[];
  threads?: unknown[];
  turns?: HydratedTurn[];
  pending_approvals?: unknown[];
  pending_questions?: unknown[];
  replayed_envelopes?: ProjectionEnvelopeV2[];
  replayed_tool_envelopes?: ProjectionEnvelopeV2[];
  file_mutations?: HydratedFileMutation[];
  /** Retained `router/failover` events, oldest first (octos#4084). */
  router_failovers?: unknown[];
  /** Optional bounded canonical replay and continuation checkpoints (Core #2296). */
  replayed_projection_envelopes?: ProjectionEnvelopeV2[];
  projection_thread_sequences?: Record<string, number>;
  /**
   * Core sent a shortened history: its frame was too large, so it dropped
   * `count` messages from the middle (UPCR-2026-R66A2FE31). `after_seq` is the
   * last message kept before the gap, `null` when the gap comes first.
   */
  omitted_messages?: { count: number; after_seq: number | null };
}

export interface ReplayLossyEvent {
  session_id: string;
  dropped_count: number;
  last_durable_cursor?: UiCursor;
}

export interface TurnStartParams {
  session_id: string;
  turn_id: string;
  input: Array<{ kind: "text"; text: string }>;
  topic?: string;
  reasoning_effort?: string;
  media?: TurnMedia[];
  grounding_mode?: GroundingMode;
  source_ids?: readonly string[];
}

export interface ProjectionPayload {
  type: string;
  data: unknown;
}

export interface ProjectionEnvelopeV2 {
  session_id: string;
  topic?: string;
  thread_id: string;
  seq: number;
  cursor?: UiCursor;
  turn_id: string;
  client_message_id?: string;
  payload: ProjectionPayload;
}

export type ConnectionStatus =
  "idle" | "connecting" | "connected" | "disconnected" | "error";

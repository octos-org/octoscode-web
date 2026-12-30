//! OUP v2 multi-agent collaboration (`peers.v1`, `peers.app_binding.v1`, `board.v1`),
//! native OASP control (`oasp.control.v1`), and CodeMode (`codemode.v1`) protocol surface.

import { CORE_UI_METHODS } from "./generated/core-contract.ts";
import { supportsFeature } from "./interaction.ts";
import { isSteerTurnId } from "./protocol-id.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

export const PEERS_UI_FEATURE = "peers.v1";
export const PEERS_APP_BINDING_UI_FEATURE = "peers.app_binding.v1";
export const BOARD_UI_FEATURE = "board.v1";
export const OASP_CONTROL_UI_FEATURE = "oasp.control.v1";
export const CODEMODE_UI_FEATURE = "codemode.v1";
export const TURN_FOLLOW_UP_UI_FEATURE = "turn.follow_up.v1";
export const SESSION_TREE_UI_FEATURE = "session.tree.v1";
export const SESSION_CHECKPOINTS_UI_FEATURE = "session.checkpoints.v1";
export const EXTENSIONS_UI_FEATURE = "extensions.v1";
export const COMMANDS_UI_FEATURE = "commands.v1";

export const PEER_METHODS = {
  PREPARE: "peer/prepare",
  LIST: "peer/list",
  GET: "peer/get",
  SEND_INPUT: "peer/send_input",
  FORK: "peer/fork",
  GATHER: "peer/gather",
  CLOSE: "peer/close",
  REOPEN: "peer/reopen",
  PURGE: "peer/purge",
  CONTEXT_OPEN: "peer/context/open",
  CONTEXT_CLOSE: "peer/context/close",
  TOOLS_REGISTER: "peer/tools/register",
  TOOL_RESULT: "peer/tool/result",
} as const;

export const BOARD_METHODS = {
  POST: "board/post",
  READ: "board/read",
  TASK_CREATE: "board/task/create",
  TASK_LIST: "board/task/list",
  TASK_CLAIM: "board/task/claim",
  TASK_UPDATE: "board/task/update",
} as const;

export const OASP_CONTROL_METHODS = {
  STATUS: "oasp/status",
  ANCHORS_LIST: "oasp/anchors/list",
  ANCHOR_PREFETCH: "oasp/anchor/prefetch",
  ANCHOR_DROP: "oasp/anchor/drop",
} as const;

export const TURN_QUEUE_METHODS = {
  FOLLOW_UP: "turn/follow_up",
} as const;

export const SESSION_TREE_METHODS = {
  GET: "session/tree/get",
  SWITCH: "session/tree/switch",
} as const;

export const SESSION_CHECKPOINT_METHODS = {
  LIST: "session/checkpoints/list",
  RESTORE: "session/checkpoint/restore",
} as const;

export const EXTENSION_METHODS = {
  LIST: "extension/list",
} as const;

export const COMMAND_METHODS = {
  LIST: "command/list",
  EXPAND: "command/expand",
} as const;

export const COLLAB_EVENTS = {
  PEER_UPDATED: "peer/updated",
  PEER_INPUT: CORE_UI_METHODS.PEER_INPUT,
  PEER_TOOL_CALL: CORE_UI_METHODS.PEER_TOOL_CALL,
  PEER_TOOL_CANCEL: CORE_UI_METHODS.PEER_TOOL_CANCEL,
  BOARD_POST_CREATED: "board/post/created",
  BOARD_TASK_UPDATED: "board/task/updated",
  BUDGET_WARNING: "budget/warning",
  SUBAGENT_UPDATED: "subagent/updated",
  TURN_FOLLOW_UP_APPLIED: "turn/follow_up_applied",
} as const;

export type PeerKind = "task" | "host_app";
export type PeerStatus = "idle" | "running" | "closed" | "purged";
export type TurnOriginKind = "person" | "system_agent" | "app";
export type BoardTaskStatus =
  "open" | "in_progress" | "blocked" | "completed" | "failed";

export interface TurnOrigin {
  kind: TurnOriginKind;
  label?: string;
}

export interface PeerSummary {
  slug: string;
  originator_session_id: string;
  peer_session_id: string;
  kind: PeerKind;
  status: PeerStatus;
  cwd: string;
  worktree_branch?: string;
  memory_namespace?: string;
  board_id: string;
  group_id?: string;
  model?: string;
  effort?: string;
  last_summary?: string;
  last_error?: string;
  created_at_ms: number;
  updated_at_ms: number;
}

export interface PeerContextSummary {
  peer_slug: string;
  context_id: string;
  session_id: string;
  cwd: string;
  memory_namespace: string;
  closed: boolean;
  read_parent: boolean;
  created_at_ms: number;
  updated_at_ms: number;
}

export interface BoardPost {
  id: string;
  board_id: string;
  seq: number;
  author: string;
  topic: string;
  body: string;
  mentions: string[];
  oasp_anchor_id?: string;
  created_at_ms: number;
}

export interface BoardTask {
  id: string;
  board_id: string;
  title: string;
  description: string;
  status: BoardTaskStatus;
  owner?: string;
  created_by: string;
  blocked_by: string[];
  write_scopes: string[];
  result_summary?: string;
  revision: number;
  created_at_ms: number;
  updated_at_ms: number;
}

export interface BoardScopeOverlap {
  other_task_id: string;
  other_owner?: string;
  overlapping_scope: string;
  other_scope: string;
}

export interface OaspEngineLoad {
  active_slots: number;
  max_slots: number;
  waiting_count: number;
  prefill_queue_tokens: number;
  l1_occupancy_pct?: number;
  overload: boolean;
}

export interface OaspStatusResult {
  session_id: string;
  active: boolean;
  semantic_v1: boolean;
  route_label?: string;
  server_ctx_id?: string;
  engine_load?: OaspEngineLoad;
}

export interface TurnFollowUpResult {
  turn_id: string;
  queued: boolean;
}

export interface SessionTreeNode {
  id: string;
  parent_id?: string;
  seq: number;
  turn_id?: string;
  role: string;
  preview: string;
  branch_summary?: string;
  is_active_path: boolean;
  child_count: number;
  created_at: string;
}

export interface SessionTreeGetResult {
  session_id: string;
  active_leaf_id?: string;
  nodes: SessionTreeNode[];
}

export interface SessionTreeSwitchResult {
  session_id: string;
  active_leaf_id?: string;
  generated_summary?: string;
  messages: unknown[];
}

export interface WorkspaceCheckpointInfo {
  checkpoint_id: string;
  session_id: string;
  turn_id: string;
  label: string;
  changed_files: number;
  created_at: string;
}

export interface SessionCheckpointsListResult {
  session_id: string;
  checkpoints: WorkspaceCheckpointInfo[];
}

export interface SessionCheckpointRestoreResult {
  session_id: string;
  checkpoint_id: string;
  removed_added_files: string[];
  restored_modified_files: string[];
  recreated_deleted_files: string[];
}

export interface ExtensionSummary {
  name: string;
  source: string;
  path?: string;
  tools: string[];
  hooks: string[];
}

export interface ExtensionListResult {
  session_id: string;
  extensions: ExtensionSummary[];
}

export interface CommandSummary {
  name: string;
  description: string;
  argument_hint?: string;
  source: string;
  path: string;
}

export interface CommandListResult {
  session_id: string;
  commands: CommandSummary[];
}

export interface CommandExpandResult {
  command: CommandSummary;
  prompt: string;
}

export function supportsPeers(
  caps: UiProtocolCapabilities | null | undefined,
): boolean {
  return supportsFeature(caps ?? undefined, PEERS_UI_FEATURE);
}

export function supportsBoard(
  caps: UiProtocolCapabilities | null | undefined,
): boolean {
  return supportsFeature(caps ?? undefined, BOARD_UI_FEATURE);
}

export function supportsOaspControl(
  caps: UiProtocolCapabilities | null | undefined,
): boolean {
  return supportsFeature(caps ?? undefined, OASP_CONTROL_UI_FEATURE);
}

export function supportsCodeMode(
  caps: UiProtocolCapabilities | null | undefined,
): boolean {
  return supportsFeature(caps ?? undefined, CODEMODE_UI_FEATURE);
}

export function supportsTurnFollowUp(
  caps: UiProtocolCapabilities | null | undefined,
): boolean {
  return supportsFeature(caps ?? undefined, TURN_FOLLOW_UP_UI_FEATURE);
}

export function supportsSessionTree(
  caps: UiProtocolCapabilities | null | undefined,
): boolean {
  return supportsFeature(caps ?? undefined, SESSION_TREE_UI_FEATURE);
}

export function supportsSessionCheckpoints(
  caps: UiProtocolCapabilities | null | undefined,
): boolean {
  return supportsFeature(caps ?? undefined, SESSION_CHECKPOINTS_UI_FEATURE);
}

export function supportsExtensions(
  caps: UiProtocolCapabilities | null | undefined,
): boolean {
  return supportsFeature(caps ?? undefined, EXTENSIONS_UI_FEATURE);
}

export function supportsCommands(
  caps: UiProtocolCapabilities | null | undefined,
): boolean {
  return supportsFeature(caps ?? undefined, COMMANDS_UI_FEATURE);
}

export interface RpcInvoker {
  request<T = unknown>(
    method: string,
    params?: Record<string, unknown>,
  ): Promise<T>;
}

export function createCollabCommands(
  rpc: RpcInvoker,
  serverTurnIds?: ReadonlyMap<string, string>,
) {
  return {
    preparePeer: (params: Record<string, unknown>) =>
      rpc.request<{ peer: PeerSummary; created: boolean; host_token?: string }>(
        PEER_METHODS.PREPARE,
        params,
      ),
    listPeers: (sessionId?: string, includePurged = false) =>
      rpc.request<{ peers: PeerSummary[] }>(PEER_METHODS.LIST, {
        ...(sessionId ? { session_id: sessionId } : {}),
        include_purged: includePurged,
      }),
    getPeer: (slug: string) =>
      rpc.request<{ peer: PeerSummary; contexts: PeerContextSummary[] }>(
        PEER_METHODS.GET,
        {
          slug,
        },
      ),
    sendPeerInput: (slug: string, input: string, origin?: TurnOrigin) =>
      rpc.request<{
        peer_slug: string;
        session_id: string;
        delivered: string;
        turn_id?: string;
      }>(PEER_METHODS.SEND_INPUT, {
        slug,
        input,
        ...(origin ? { origin } : {}),
      }),
    forkPeer: (params: Record<string, unknown>) =>
      rpc.request<{ peer: PeerSummary; created: boolean }>(
        PEER_METHODS.FORK,
        params,
      ),
    gatherPeers: (params: {
      session_id?: string;
      slugs?: string[];
      wait?: boolean;
      wait_ms?: number;
    }) => rpc.request<{ peers: unknown[] }>(PEER_METHODS.GATHER, params),
    closePeer: (slug: string) =>
      rpc.request<{ peer: PeerSummary }>(PEER_METHODS.CLOSE, { slug }),
    reopenPeer: (slug: string) =>
      rpc.request<{ peer: PeerSummary }>(PEER_METHODS.REOPEN, { slug }),
    purgePeer: (slug: string, hostToken?: string) =>
      rpc.request<{ ok: boolean; slug: string }>(PEER_METHODS.PURGE, {
        slug,
        ...(hostToken ? { host_token: hostToken } : {}),
      }),
    openPeerContext: (params: Record<string, unknown>) =>
      rpc.request<{ context: PeerContextSummary }>(
        PEER_METHODS.CONTEXT_OPEN,
        params,
      ),
    closePeerContext: (slug: string, contextId: string, hostToken?: string) =>
      rpc.request<{ ok: boolean }>(PEER_METHODS.CONTEXT_CLOSE, {
        slug,
        context_id: contextId,
        ...(hostToken ? { host_token: hostToken } : {}),
      }),
    registerPeerTools: (params: Record<string, unknown>) =>
      rpc.request<{ scope_key: string; version: number; tool_count: number }>(
        PEER_METHODS.TOOLS_REGISTER,
        params,
      ),
    submitPeerToolResult: (params: {
      call_id: string;
      ok: boolean;
      content?: unknown;
      error?: string;
    }) =>
      rpc.request<{ ok: boolean; call_id: string }>(
        PEER_METHODS.TOOL_RESULT,
        params,
      ),
    boardPost: (params: {
      board_id: string;
      topic: string;
      body: string;
      author?: string;
      mentions?: string[];
      oasp_anchor_id?: string;
    }) => rpc.request<{ post: BoardPost }>(BOARD_METHODS.POST, params),
    boardRead: (params: {
      board_id: string;
      since_seq?: number;
      topic?: string;
      limit?: number;
    }) =>
      rpc.request<{ board_id: string; last_seq: number; posts: BoardPost[] }>(
        BOARD_METHODS.READ,
        params,
      ),
    boardTaskCreate: (params: {
      board_id: string;
      title: string;
      description?: string;
      blocked_by?: string[];
      write_scopes?: string[];
    }) => rpc.request<{ task: BoardTask }>(BOARD_METHODS.TASK_CREATE, params),
    boardTaskList: (params: {
      board_id: string;
      status?: BoardTaskStatus;
      owner?: string;
    }) =>
      rpc.request<{ board_id: string; tasks: BoardTask[] }>(
        BOARD_METHODS.TASK_LIST,
        params,
      ),
    boardTaskClaim: (params: {
      board_id: string;
      task_id: string;
      expected_revision: number;
      owner?: string;
    }) =>
      rpc.request<{ task: BoardTask; scope_warnings: BoardScopeOverlap[] }>(
        BOARD_METHODS.TASK_CLAIM,
        params,
      ),
    boardTaskUpdate: (params: {
      board_id: string;
      task_id: string;
      expected_revision: number;
      status: BoardTaskStatus;
      result_summary?: string;
    }) => rpc.request<{ task: BoardTask }>(BOARD_METHODS.TASK_UPDATE, params),
    oaspStatus: (sessionId: string) =>
      rpc.request<OaspStatusResult>(OASP_CONTROL_METHODS.STATUS, {
        session_id: sessionId,
      }),
    oaspAnchorsList: (sessionId: string) =>
      rpc.request<{ session_id: string; anchors: unknown[] }>(
        OASP_CONTROL_METHODS.ANCHORS_LIST,
        {
          session_id: sessionId,
        },
      ),
    oaspAnchorPrefetch: (sessionId: string, boundaryId: string) =>
      rpc.request<{ ok: boolean; boundary_id: string }>(
        OASP_CONTROL_METHODS.ANCHOR_PREFETCH,
        {
          session_id: sessionId,
          boundary_id: boundaryId,
        },
      ),
    oaspAnchorDrop: (sessionId: string, boundaryId: string, unpin = false) =>
      rpc.request<{ ok: boolean; boundary_id: string }>(
        OASP_CONTROL_METHODS.ANCHOR_DROP,
        {
          session_id: sessionId,
          boundary_id: boundaryId,
          unpin,
        },
      ),
    async turnFollowUp(params: {
      session_id: string;
      text: string;
      expected_turn_id?: string;
      require_active?: boolean;
    }): Promise<TurnFollowUpResult> {
      const expected = params.expected_turn_id;
      const wireId = expected && (serverTurnIds?.get(expected) ?? expected);
      const result = await rpc.request(TURN_QUEUE_METHODS.FOLLOW_UP, {
        session_id: params.session_id,
        ...(wireId ? { expected_turn_id: wireId } : {}),
        ...(params.require_active !== undefined
          ? { require_active: params.require_active }
          : {}),
        input: [{ kind: "text", text: params.text }],
      });
      if (
        !isRecord(result) ||
        !isSteerTurnId(result.turn_id, true) ||
        typeof result.queued !== "boolean" ||
        (params.require_active && !result.queued) ||
        (result.queued && wireId && result.turn_id !== wireId)
      )
        throw new Error(
          "The server did not confirm the target turn for this follow-up.",
        );
      return {
        turn_id: result.queued && expected ? expected : result.turn_id,
        queued: result.queued,
      };
    },
    getSessionTree: (sessionId: string) =>
      rpc.request<SessionTreeGetResult>(SESSION_TREE_METHODS.GET, {
        session_id: sessionId,
      }),
    switchSessionBranch: (params: {
      session_id: string;
      target_message_id?: string | null;
      branch_summary?: string;
      summarize?: boolean;
      inject_summary?: boolean;
    }) =>
      rpc.request<SessionTreeSwitchResult>(SESSION_TREE_METHODS.SWITCH, {
        session_id: params.session_id,
        ...(params.target_message_id !== undefined
          ? { target_message_id: params.target_message_id }
          : {}),
        ...(params.branch_summary
          ? { branch_summary: params.branch_summary }
          : {}),
        ...(params.summarize !== undefined
          ? { summarize: params.summarize }
          : {}),
        ...(params.inject_summary !== undefined
          ? { inject_summary: params.inject_summary }
          : {}),
      }),
    listSessionCheckpoints: (sessionId: string) =>
      rpc.request<SessionCheckpointsListResult>(
        SESSION_CHECKPOINT_METHODS.LIST,
        {
          session_id: sessionId,
        },
      ),
    restoreSessionCheckpoint: (sessionId: string, checkpointId: string) =>
      rpc.request<SessionCheckpointRestoreResult>(
        SESSION_CHECKPOINT_METHODS.RESTORE,
        {
          session_id: sessionId,
          checkpoint_id: checkpointId,
        },
      ),
    listExtensions: (sessionId: string) =>
      rpc.request<ExtensionListResult>(EXTENSION_METHODS.LIST, {
        session_id: sessionId,
      }),
    listCommands: (sessionId: string) =>
      rpc.request<CommandListResult>(COMMAND_METHODS.LIST, {
        session_id: sessionId,
      }),
    expandCommand: (sessionId: string, name: string, argumentsText = "") =>
      rpc.request<CommandExpandResult>(COMMAND_METHODS.EXPAND, {
        session_id: sessionId,
        name,
        arguments: argumentsText,
      }),
  };
}

export type CollabCommands = ReturnType<typeof createCollabCommands>;

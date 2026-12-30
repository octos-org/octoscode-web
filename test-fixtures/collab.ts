/** Collaboration records shared by RPC calls and the corresponding Web panels. */
export const session_id = "ses_1";
const board = { board_id: session_id, created_at_ms: 1, updated_at_ms: 2 };
export const peer = {
  ...board,
  slug: "auditor",
  originator_session_id: session_id,
  peer_session_id: "ses_p1",
  kind: "task" as const,
  status: "idle" as const,
  cwd: "/ws",
  worktree_branch: "octos/peer-auditor",
  model: "DeepSeek-V4.1-Flash",
  last_summary: "Verified auth.rs",
};
export const task = {
  ...board,
  id: "tsk_1",
  title: "Fix divide-by-zero",
  description: "Guard denominator",
  status: "open" as const,
  created_by: "main",
  blocked_by: [],
  write_scopes: ["src/math.rs"],
  revision: 3,
};
export const post = {
  id: "pst_1",
  board_id: session_id,
  seq: 1,
  author: "peer:auditor",
  topic: "review",
  body: "Handing off to @fixer",
  mentions: ["fixer"],
  oasp_anchor_id: "anc_42",
  created_at_ms: 3,
};
export const nodes = [
  {
    id: "msg_1",
    seq: 1,
    role: "user",
    preview: "Refactor router",
    is_active_path: true,
    child_count: 2,
    created_at: "2026-12-28T00:00:00Z",
  },
  {
    id: "msg_2",
    parent_id: "msg_1",
    seq: 2,
    role: "assistant",
    preview: "Branch A attempt",
    branch_summary: "Tried middleware split",
    is_active_path: false,
    child_count: 0,
    created_at: "2026-12-28T00:01:00Z",
  },
];
export const checkpoint = {
  checkpoint_id: "chk_1",
  session_id,
  turn_id: "trn_1",
  label: "Before editing config.txt",
  changed_files: 2,
  created_at: "2026-12-28T00:00:00Z",
};
export const extension = {
  name: "policy_guard",
  source: "workspace_js",
  tools: ["ext_check"],
  hooks: ["before_tool_call"],
};
export const command = {
  name: "audit",
  description: "Run security checklist",
  argument_hint: "<file>",
  source: "workspace",
  path: ".octos/commands/audit.md",
};

export const directory = { peers: [peer] };
export const boardView = { tasks: [task], posts: [post] };
export const tree = {
  nodes,
  activeLeafId: nodes[0]!.id,
  checkpoints: [checkpoint],
  extensions: [extension],
  commands: [command],
};
export const handoff = {
  board_id: post.board_id,
  topic: post.topic,
  body: post.body,
};
export const claim = {
  board_id: task.board_id,
  task_id: task.id,
  expected_revision: task.revision,
};
export const branch = {
  session_id,
  target_message_id: nodes[1]!.id,
  branch_summary: nodes[1]!.branch_summary!,
  summarize: true,
  inject_summary: true,
};

import { expect, it, vi } from "vitest";
import * as api from "./collab.ts";
import { makeCaps } from "../tests/fixtures/caps.ts";

it.each([
  ["peers.v1", api.supportsPeers],
  ["board.v1", api.supportsBoard],
  ["oasp.control.v1", api.supportsOaspControl],
  ["codemode.v1", api.supportsCodeMode],
  ["turn.follow_up.v1", api.supportsTurnFollowUp],
  ["session.tree.v1", api.supportsSessionTree],
  ["session.checkpoints.v1", api.supportsSessionCheckpoints],
  ["extensions.v1", api.supportsExtensions],
  ["commands.v1", api.supportsCommands],
] as const)("requires the advertised %s feature", (feature, supports) => {
  expect(supports(makeCaps({ features: [feature] }))).toBe(true);
  expect(supports(makeCaps({ features: ["peers.app_binding.v1"] }))).toBe(
    false,
  );
});

it("dispatches peer, board, tree, checkpoint, extension, follow-up and OASP operations", async () => {
  expect(api.COLLAB_EVENTS).toMatchObject({
    PEER_TOOL_CALL: "peer/tool/call",
    BOARD_TASK_UPDATED: "board/task/updated",
    TURN_FOLLOW_UP_APPLIED: "turn/follow_up_applied",
  });
  const request = vi.fn().mockResolvedValue({ ok: true });
  const cmds = api.createCollabCommands({ request });
  const session_id = "ses_1";
  await cmds.preparePeer({ slug: "backend", session_id });
  await cmds.boardPost({
    board_id: session_id,
    topic: "review",
    body: "Ready",
  });
  await cmds.boardTaskClaim({
    board_id: session_id,
    task_id: "task_1",
    expected_revision: 1,
  });
  await cmds.oaspStatus(session_id);
  await cmds.turnFollowUp({
    session_id,
    text: "Double-check tests",
  });
  await cmds.getSessionTree(session_id);
  await cmds.switchSessionBranch({
    session_id,
    target_message_id: "msg_1",
    branch_summary: "Tried branch A",
    summarize: true,
    inject_summary: true,
  });
  await cmds.listSessionCheckpoints(session_id);
  await cmds.restoreSessionCheckpoint(session_id, "chk_1");
  await cmds.listExtensions(session_id);
  await cmds.listCommands(session_id);
  await cmds.expandCommand(session_id, "review", "main");

  expect(request.mock.calls.map(([method]) => method)).toEqual([
    api.PEER_METHODS.PREPARE,
    api.BOARD_METHODS.POST,
    api.BOARD_METHODS.TASK_CLAIM,
    api.OASP_CONTROL_METHODS.STATUS,
    api.TURN_QUEUE_METHODS.FOLLOW_UP,
    api.SESSION_TREE_METHODS.GET,
    api.SESSION_TREE_METHODS.SWITCH,
    api.SESSION_CHECKPOINT_METHODS.LIST,
    api.SESSION_CHECKPOINT_METHODS.RESTORE,
    api.EXTENSION_METHODS.LIST,
    api.COMMAND_METHODS.LIST,
    api.COMMAND_METHODS.EXPAND,
  ]);
  expect(request.mock.calls[6]?.[1]).toMatchObject({
    summarize: true,
    inject_summary: true,
  });
});

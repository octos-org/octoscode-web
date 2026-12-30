import * as data from "../../../test-fixtures/collab.ts";
import { expect, it, vi } from "vitest";
import * as api from "./collab.ts";
import { makeCaps } from "../tests/fixtures/caps.ts";

const { session_id, checkpoint, tree } = data;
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
  const wire = "trn_0123456789abcdef0123456789abcdef";
  const aliases = new Map([["local", wire]]);
  const cmds = api.createCollabCommands({ request }, aliases);

  await cmds.preparePeer({ slug: data.peer.slug, session_id });
  await cmds.boardPost(data.handoff);
  await cmds.boardTaskClaim(data.claim);
  await cmds.oaspStatus(session_id);
  request.mockResolvedValueOnce({ queued: true, turn_id: wire });
  const follow = { session_id, text: "Review", expected_turn_id: "local" };
  const result = await cmds.turnFollowUp(follow);
  expect(request.mock.lastCall?.[1].expected_turn_id).toBe(wire);
  expect(result).toEqual({ queued: true, turn_id: "local" });
  await cmds.getSessionTree(session_id);
  await cmds.switchSessionBranch(data.branch);
  await cmds.listSessionCheckpoints(session_id);
  await cmds.restoreSessionCheckpoint(session_id, checkpoint.checkpoint_id);
  const listing = { session_id, extensions: tree.extensions };
  request.mockResolvedValueOnce(listing);
  expect(await cmds.listExtensions(session_id)).toEqual(listing);
  await cmds.listCommands(session_id);
  await cmds.expandCommand(session_id, data.command.name, "main");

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
  expect(request.mock.calls[2]?.[1]).toEqual(data.claim);
  expect(request.mock.calls[6]?.[1]).toMatchObject(data.branch);
  request.mockResolvedValueOnce({ queued: true, turn_id: wire });
  const stale = { ...follow, expected_turn_id: "other" };
  await expect(cmds.turnFollowUp(stale)).rejects.toThrow();
});

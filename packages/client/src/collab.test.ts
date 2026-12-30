import { describe, expect, it } from "vitest";
import {
  BOARD_METHODS,
  BOARD_UI_FEATURE,
  CODEMODE_UI_FEATURE,
  COLLAB_EVENTS,
  COMMAND_METHODS,
  COMMANDS_UI_FEATURE,
  createCollabCommands,
  EXTENSION_METHODS,
  EXTENSIONS_UI_FEATURE,
  OASP_CONTROL_METHODS,
  OASP_CONTROL_UI_FEATURE,
  PEER_METHODS,
  PEERS_APP_BINDING_UI_FEATURE,
  PEERS_UI_FEATURE,
  type RpcInvoker,
  SESSION_CHECKPOINT_METHODS,
  SESSION_CHECKPOINTS_UI_FEATURE,
  SESSION_TREE_METHODS,
  SESSION_TREE_UI_FEATURE,
  supportsBoard,
  supportsCodeMode,
  supportsCommands,
  supportsExtensions,
  supportsOaspControl,
  supportsPeers,
  supportsSessionCheckpoints,
  supportsSessionTree,
  supportsTurnFollowUp,
  TURN_FOLLOW_UP_UI_FEATURE,
  TURN_QUEUE_METHODS,
} from "./collab.ts";
import { makeCaps } from "./caps.test-fixture.ts";

describe("OUP v2 collab, board, tree, checkpoints, extensions, and follow-up client surface", () => {
  it("detects capability flags cleanly", () => {
    const caps = makeCaps({
      features: [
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
      ],
    });
    expect(supportsPeers(caps)).toBe(true);
    expect(supportsBoard(caps)).toBe(true);
    expect(supportsOaspControl(caps)).toBe(true);
    expect(supportsCodeMode(caps)).toBe(true);
    expect(supportsTurnFollowUp(caps)).toBe(true);
    expect(supportsSessionTree(caps)).toBe(true);
    expect(supportsSessionCheckpoints(caps)).toBe(true);
    expect(supportsExtensions(caps)).toBe(true);
    expect(supportsCommands(caps)).toBe(true);
    expect(COLLAB_EVENTS.PEER_TOOL_CALL).toBe("peer/tool/call");
    expect(COLLAB_EVENTS.BOARD_TASK_UPDATED).toBe("board/task/updated");
    expect(COLLAB_EVENTS.TURN_FOLLOW_UP_APPLIED).toBe("turn/follow_up_applied");
  });

  it("dispatches typed peer, board, tree, checkpoint, extension, follow-up, and oasp control RPCs", async () => {
    const calls: Array<{
      method: string;
      params?: Record<string, unknown> | undefined;
    }> = [];
    const rpc: RpcInvoker = {
      async request<T = unknown>(
        method: string,
        params?: Record<string, unknown>,
      ): Promise<T> {
        calls.push({ method, params });
        return { ok: true } as T;
      },
    };
    const cmds = createCollabCommands(rpc);

    await cmds.preparePeer({ slug: "backend", session_id: "ses_1" });
    await cmds.boardPost({ board_id: "ses_1", topic: "review", body: "Ready" });
    await cmds.boardTaskClaim({
      board_id: "ses_1",
      task_id: "task_1",
      expected_revision: 1,
    });
    await cmds.oaspStatus("ses_1");
    await cmds.turnFollowUp({
      session_id: "ses_1",
      text: "Double-check tests",
    });
    await cmds.getSessionTree("ses_1");
    await cmds.switchSessionBranch({
      session_id: "ses_1",
      target_message_id: "msg_1",
      branch_summary: "Tried branch A",
      summarize: true,
      inject_summary: true,
    });
    await cmds.listSessionCheckpoints("ses_1");
    await cmds.restoreSessionCheckpoint("ses_1", "chk_1");
    await cmds.listExtensions("ses_1");
    await cmds.listCommands("ses_1");
    await cmds.expandCommand("ses_1", "review", "main");

    expect(calls.map((c) => c.method)).toEqual([
      PEER_METHODS.PREPARE,
      BOARD_METHODS.POST,
      BOARD_METHODS.TASK_CLAIM,
      OASP_CONTROL_METHODS.STATUS,
      TURN_QUEUE_METHODS.FOLLOW_UP,
      SESSION_TREE_METHODS.GET,
      SESSION_TREE_METHODS.SWITCH,
      SESSION_CHECKPOINT_METHODS.LIST,
      SESSION_CHECKPOINT_METHODS.RESTORE,
      EXTENSION_METHODS.LIST,
      COMMAND_METHODS.LIST,
      COMMAND_METHODS.EXPAND,
    ]);
    expect(calls[6]?.params).toMatchObject({
      summarize: true,
      inject_summary: true,
    });
  });
});

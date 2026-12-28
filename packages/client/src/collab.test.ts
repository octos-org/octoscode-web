import { describe, expect, it } from "vitest";
import {
  BOARD_METHODS,
  BOARD_UI_FEATURE,
  CODEMODE_UI_FEATURE,
  COLLAB_EVENTS,
  createCollabCommands,
  OASP_CONTROL_METHODS,
  OASP_CONTROL_UI_FEATURE,
  PEER_METHODS,
  PEERS_APP_BINDING_UI_FEATURE,
  PEERS_UI_FEATURE,
  type RpcInvoker,
  supportsBoard,
  supportsCodeMode,
  supportsOaspControl,
  supportsPeers,
} from "./collab.ts";
import { makeCaps } from "./caps.test-fixture.ts";

describe("OUP v2 collab, board, OASP control, and CodeMode client surface", () => {
  it("detects capability flags cleanly", () => {
    const caps = makeCaps({
      features: [
        PEERS_UI_FEATURE,
        PEERS_APP_BINDING_UI_FEATURE,
        BOARD_UI_FEATURE,
        OASP_CONTROL_UI_FEATURE,
        CODEMODE_UI_FEATURE,
      ],
    });
    expect(supportsPeers(caps)).toBe(true);
    expect(supportsBoard(caps)).toBe(true);
    expect(supportsOaspControl(caps)).toBe(true);
    expect(supportsCodeMode(caps)).toBe(true);
    expect(COLLAB_EVENTS.PEER_TOOL_CALL).toBe("peer/tool/call");
    expect(COLLAB_EVENTS.BOARD_TASK_UPDATED).toBe("board/task/updated");
  });

  it("dispatches typed peer, board, and oasp control RPCs", async () => {
    const calls: Array<{ method: string; params?: Record<string, unknown> | undefined }> = [];
    const rpc: RpcInvoker = {
      async request<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> {
        calls.push({ method, params });
        return { ok: true } as T;
      },
    };
    const cmds = createCollabCommands(rpc);

    await cmds.preparePeer({ slug: "backend", session_id: "ses_1" });
    await cmds.boardPost({ board_id: "ses_1", topic: "review", body: "Ready" });
    await cmds.boardTaskClaim({ board_id: "ses_1", task_id: "task_1", expected_revision: 1 });
    await cmds.oaspStatus("ses_1");

    expect(calls.map((c) => c.method)).toEqual([
      PEER_METHODS.PREPARE,
      BOARD_METHODS.POST,
      BOARD_METHODS.TASK_CLAIM,
      OASP_CONTROL_METHODS.STATUS,
    ]);
  });
});

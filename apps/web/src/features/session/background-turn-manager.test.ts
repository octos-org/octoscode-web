import { SessionTransport } from "./session-transport-fixture.ts";
import { describe, expect, it } from "vitest";
import {
  CORE_UI_METHODS,
  type RpcNotification,
} from "@octos-org/octoscode-client";
import {
  BackgroundTurnManager,
  type BackgroundTurnIdentity,
  type BackgroundTurnSnapshot,
} from "./background-turn-manager.ts";

const DEFAULT_WORKSPACE = "/srv/work/project";
const DEFAULT_PROFILE = "coding";

describe("BackgroundTurnManager", () => {
  it("does not let an old terminal mutate a newer same-Session turn", () => {
    const manager = new BackgroundTurnManager<SessionTransport>();
    const older = new SessionTransport();
    const handoff = manager.prepare({ client: older, ...identity("turn-a") });
    expect(handoff.shouldPreserveTransport).toBe(true);
    expect(handoff.commit()).toBe("parked");
    const newer = new SessionTransport();
    manager
      .prepare({
        client: newer,
        ...identity("turn-b"),
      })
      .commit();

    older.emit(failed("session-a", "turn-a"));
    newer.emit(failed("session-a", "turn-a"));

    expect(manager.getSnapshot()).toEqual([
      snapshot("turn-a", "failed"),
      snapshot("turn-b", "running"),
    ]);
    newer.emit(completed("session-a", "turn-b"));
    expect(manager.getSnapshot()).toEqual([
      snapshot("turn-a", "failed"),
      snapshot("turn-b", "completed"),
    ]);
  });
});

function identity(turnId: string): BackgroundTurnIdentity {
  return {
    workspaceRoot: DEFAULT_WORKSPACE,
    profileId: DEFAULT_PROFILE,
    sessionId: "session-a",
    turnId,
  };
}

function snapshot(turnId: string, state: BackgroundTurnSnapshot["state"]) {
  return { ...identity(turnId), state };
}

function completed(sessionId: string, turnId: string): RpcNotification {
  return {
    jsonrpc: "2.0",
    method: CORE_UI_METHODS.TURN_COMPLETED,
    params: { session_id: sessionId, turn_id: turnId },
  };
}

function failed(sessionId: string, turnId: string): RpcNotification {
  return {
    jsonrpc: "2.0",
    method: CORE_UI_METHODS.TURN_ERROR,
    params: { session_id: sessionId, turn_id: turnId },
  };
}

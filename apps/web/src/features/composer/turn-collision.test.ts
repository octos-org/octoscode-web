import { renderController } from "../../test-fixtures/connected-client.ts";
import { describe, expect, it } from "vitest";
import { OctosUiProtocolError } from "@octos-org/octoscode-client/protocol";
import { turnCollisionFrom } from "./turn-collision.ts";

// A refused turn/start is read as "another client is running a turn" ONLY from
// Core's typed `turn_in_progress` data with a protocol UUID. That reading
// restores the whole draft and adopts the occupier's turn (see the controller
// suite's "another attached client" cases); guessing it from prose, or from a
// transport error that proves nothing, would discard or reroute a prompt.
const OTHER_TURN = "3f1a9c52-4d1b-4c2e-8f6a-0b7d21e9c4aa";

const message = "a turn is already running for this session";
const busy = { kind: "turn_in_progress", turn_id: OTHER_TURN };
const refused = (reason: string, data?: unknown) =>
  new OctosUiProtocolError(-32600, reason, data);
describe("turnCollisionFrom", () => {
  it.each([message, "session occupied"])(
    "identifies the owner from data despite wording %s",
    async (text) => {
      const failure = refused(text, busy);
      expect(turnCollisionFrom(failure)).toEqual({ turnId: OTHER_TURN });
      const { start, controller, restore } = renderController();
      start.mockRejectedValueOnce(failure);
      const draft = { turnId: crypto.randomUUID(), text: "keep my draft" };
      controller.enqueueTurn(draft);
      await expect
        .poll(() => restore.mock.calls)
        .toEqual([[draft, "session-a"]]);
      expect(controller.snapshot().active?.turnId).toBe(OTHER_TURN);
    },
  );
  it.each([
    ["prose without typed data", refused("turn/start: " + message)],
    ["invalid UUID", refused(message, { ...busy, turn_id: "not-a-uuid" })],
    [
      "another typed kind",
      refused("denied", { kind: "driver_mode_forbidden" }),
    ],
    [
      "another error code",
      new OctosUiProtocolError(-32602, "cwd is not accessible"),
    ],
    // A transport failure keeps the "unconfirmed" path, which keeps the turn.
    ["a transport error with the same words", new Error(message)],
    ["no error", null],
    ["a bare string", "busy"],
  ] as const)("does not adopt for %s", (_name, error) => {
    expect(turnCollisionFrom(error)).toBeNull();
  });
});

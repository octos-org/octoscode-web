import { expect, it } from "vitest";
import {
  chatFileOutputsState,
  FILE_OUTPUTS_ENABLE,
  FILE_OUTPUTS_REVOKE,
  type ChatPermissionFacts,
} from "./file-outputs.ts";

const facts: ChatPermissionFacts = {
  available: true,
  editable: true,
  loading: false,
  busy: false,
  result: null,
};

it("reads ON only from the server's own workspace_write + deny readback", () => {
  // Server truth is the only source: a sent request is never enough.
  const read = (
    current: NonNullable<ChatPermissionFacts["result"]>["current"],
    busy = false,
  ) => chatFileOutputsState({ ...facts, busy, result: { current } });
  expect(read(FILE_OUTPUTS_REVOKE)).toBe("off");
  expect(read(FILE_OUTPUTS_ENABLE)).toBe("on");
  // A write with an OPEN network is not the allowed chat state.
  expect(read({ mode: "workspace_write", network: "allow" })).toBe("managed");
  // Full access is out of the chat's scope: no control.
  expect(read({ mode: "danger_full_access", network: "allow" })).toBe(
    "managed",
  );
  // A set in flight is applying, never claimed; no server truth is unknown.
  expect(read(FILE_OUTPUTS_REVOKE, true)).toBe("applying");
  expect(chatFileOutputsState(facts)).toBe("unknown");
});

it("only ever sends workspace_write/read_only with the network denied", () => {
  // The two allowed updates pin network to deny: no widening exists here.
  expect([FILE_OUTPUTS_ENABLE, FILE_OUTPUTS_REVOKE]).toEqual([
    { mode: "workspace_write", network: "deny" },
    { mode: "read_only", network: "deny" },
  ]);
});

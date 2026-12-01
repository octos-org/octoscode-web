import { describe, expect, it } from "vitest";
import { OctosUiProtocolError } from "@octos-org/octoscode-client/protocol";
import { failureFacts } from "./failure.ts";

describe("failureFacts", () => {
  it("keeps the code, the request and Core's typed reason, redacted", () => {
    const error = new OctosUiProtocolError(
      -32004,
      "denied for /home/alice/app token=abc123",
      { kind: "permission_denied", turn_id: "turn-1" },
      { method: "session/delete", id: "17" },
    );
    expect(failureFacts(error)).toEqual({
      message: "denied for /home/[user]/app token=[redacted]",
      code: "-32004",
      kind: "permission_denied",
      method: "session/delete",
      requestId: "17",
      turnId: "turn-1",
    });
  });

  it("reads a bare message as words only", () => {
    expect(failureFacts("socket closed")).toEqual({ message: "socket closed" });
  });
});

import { describe, expect, it } from "vitest";
import {
  CHAT_WORKSPACE_RESERVED_MESSAGE,
  isChatWorkspaceReservedError,
  launchFailureMessage,
  launchFailureNeedsModel,
} from "./launch-failure.ts";

const reserved = Object.assign(
  new Error("this folder belongs to or holds chats"),
  {
    name: "OctosUiProtocolError",
    data: { kind: "chat_workspace_reserved" },
  },
);

describe("chat workspace reserved launch failure", () => {
  it("detects the kind and surfaces an actionable message, not the generic one", () => {
    expect(isChatWorkspaceReservedError(reserved)).toBe(true);
    expect(isChatWorkspaceReservedError(new Error("x"))).toBe(false);
    expect(isChatWorkspaceReservedError(null)).toBe(false);
    expect(launchFailureMessage(reserved)).toBe(
      CHAT_WORKSPACE_RESERVED_MESSAGE,
    );
    expect(launchFailureMessage(new Error("plain"))).toBe("plain");
  });
});

describe("launchFailureNeedsModel", () => {
  it.each([
    { kind: "profile_unconfigured", missing: "llm" },
    { kind: "not_found", resource_type: "configured model" },
  ])("recognizes $kind without matching the server's prose", (data) => {
    expect(
      launchFailureNeedsModel(
        Object.assign(new Error("unavailable"), { data }),
      ),
    ).toBe(true);
  });

  it.each([
    [
      "configured model not found: m (not configured on profile 'coding')",
      true,
    ],
    ["folder is reserved for Chat", false],
    ["auth_expired", false],
  ] as const)("classifies a legacy message: %s", (message, expected) => {
    expect(launchFailureNeedsModel(new Error(message))).toBe(expected);
  });
});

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
  it("reads real Core's profile_unconfigured kind with missing llm", () => {
    const reason = new Error(
      "session/open requires the routed profile to have an LLM selection",
    );
    (reason as { data?: unknown }).data = {
      kind: "profile_unconfigured",
      cwd: "/x",
      active_profile_id: "coding",
      missing: "llm",
    };
    expect(launchFailureNeedsModel(reason)).toBe(true);
  });

  it("reads Core's not_found resource type from the error data", () => {
    const reason = new Error("configured model not found: id");
    (reason as { data?: unknown }).data = {
      kind: "not_found",
      resource_type: "configured model",
      identifier: "id",
    };
    expect(launchFailureNeedsModel(reason)).toBe(true);
  });

  it("falls back to Core's stable message phrase", () => {
    expect(
      launchFailureNeedsModel(
        new Error(
          "configured model not found: m (not configured on profile 'coding')",
        ),
      ),
    ).toBe(true);
  });

  it("never flags a permission or unrelated refusal as a model gap", () => {
    expect(
      launchFailureNeedsModel(new Error("folder is reserved for Chat")),
    ).toBe(false);
    expect(launchFailureNeedsModel(new Error("auth_expired"))).toBe(false);
  });
});

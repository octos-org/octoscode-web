import { describe, expect, it } from "vitest";

import { launchFailureNeedsModel } from "./launch-failure.ts";

describe("launchFailureNeedsModel", () => {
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

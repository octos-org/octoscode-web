import {
  notification,
  approvalRequest as base,
  malformedQuestion,
} from "./fixtures/product.ts";
import { describe, expect, it } from "vitest";
import {
  approvalResolutionId,
  parseApprovalRequested,
  parseUserQuestionRequested,
} from "../src/index.ts";

const approval = (params: unknown) =>
  parseApprovalRequested(notification("approval/requested", params));
describe("blocking interaction protocol", () => {
  it("preserves unknown approval details", () => {
    const details = { kind: "future_kind", future: true };
    expect(approval({ ...base, typed_details: details })).toMatchObject({
      sessionId: base.session_id,
      approvalId: base.approval_id,
      turnId: base.turn_id,
      toolName: base.tool_name,
      approvalKind: base.approval_kind,
      risk: base.risk,
      typedDetails: details,
    });
  });

  it("rejects malformed blocking requests", () => {
    expect(approval({ approval_id: "a1" })).toBeNull();
    const request = notification("user_question/requested", malformedQuestion);
    expect(parseUserQuestionRequested(request)).toBeNull();
  });

  it("tracks approval terminal notifications by id", () => {
    const cancelled = notification("approval/cancelled", { approval_id: "a1" });
    expect(approvalResolutionId(cancelled)).toBe("a1");
  });
});

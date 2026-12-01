import { describe, expect, it } from "vitest";
import {
  approvalResolutionId,
  parseApprovalRequested,
  parseUserQuestionRequested,
  type RpcNotification,
} from "../src/index.ts";
import { approvalResource } from "../src/approval-rules.ts";

const notification = (method: string, params: unknown): RpcNotification => ({
  jsonrpc: "2.0",
  method,
  params,
});
const approval = (params: unknown) =>
  parseApprovalRequested(notification("approval/requested", params));
const base = {
  session_id: "s1",
  approval_id: "a1",
  turn_id: "t1",
  tool_name: "shell",
  title: "Run command?",
  body: "The agent wants to run tests.",
  approval_kind: "command",
  risk: "medium",
};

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

  it("requires a complete one-time manifest at the bulk deletion threshold", () => {
    const resource_rules = {
      can_persist: true,
      delete_count: 50,
      manifest: ["docs/guide.md"],
      narrowest_scope: "file",
      scopes: [{ id: "file", label: "Current file" }],
    };
    const pending = approval({ ...base, typed_details: { resource_rules } })!;
    expect(approvalResource(pending)).toMatchObject({
      once: true,
      persist: false,
      complete: false,
    });
  });

  it("rejects malformed blocking requests", () => {
    expect(approval({ approval_id: "a1" })).toBeNull();
    const malformed = {
      session_id: "s1",
      question_id: "q1",
      turn_id: "t1",
      title: "Choose",
      body: "Choose one",
      questions: [{ header: "Mode", question: "Which?", options: [{}] }],
    };
    const request = notification("user_question/requested", malformed);
    expect(parseUserQuestionRequested(request)).toBeNull();
  });

  it("tracks approval terminal notifications by id", () => {
    const cancelled = notification("approval/cancelled", { approval_id: "a1" });
    expect(approvalResolutionId(cancelled)).toBe("a1");
  });
});

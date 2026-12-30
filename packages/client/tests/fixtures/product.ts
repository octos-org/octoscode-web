import type { RpcNotification } from "../../src/index.ts";
import type { PermissionProfileSetParams } from "../../src/types.ts";
import fixture from "./ui-protocol-v1.json";
export const permissionChange = fixture.permission_profile_set
  .request as PermissionProfileSetParams;
const { diff_preview_get: diff, launch_resolve: launch } = fixture;
export const workspaceDiff = {
  session_id: diff.request.session_id,
  profile_id: "coding",
};
const config = { request: {}, ...fixture.config_capabilities_list };
const resume = { request: launch.request, result: launch.results.resume };
// Each recorded response is paired with the method and input that owns it.
export const exchanges = [
  ["permission/profile/list", fixture.permission_profile_list],
  ["permission/profile/set", fixture.permission_profile_set],
  ["diff/preview/get", fixture.diff_preview_get],
  ["diff/workspace/get", { request: workspaceDiff, result: diff.result }],
  ["session/list", fixture.session_list],
  ["session/files.list", fixture.session_files_list],
  ["session/delete", fixture.session_delete],
  ["config/capabilities/list", config],
  ["launch/resolve", resume],
] as const;

export const opened = {
  opened: {
    session_id: "s1",
    capabilities: fixture.config_capabilities_list.result.capabilities,
  },
};
export const approval = {
  session_id: "s1",
  approval_id: "a1",
  decision: "approve" as const,
};
export const question = { session_id: "s1", question_id: "q1", answers: [] };
export const catalog = {
  providers: [{ provider: "openai", default_models: ["gpt-x"] }],
};

export const notification = (
  method: string,
  params: unknown,
): RpcNotification => ({
  jsonrpc: "2.0",
  method,
  params,
});
export const approvalRequest = {
  session_id: approval.session_id,
  approval_id: approval.approval_id,
  turn_id: "t1",
  tool_name: "shell",
  title: "Run command?",
  body: "The agent wants to run tests.",
  approval_kind: "command",
  risk: "medium",
};

export const malformedQuestion = {
  session_id: question.session_id,
  question_id: question.question_id,
  turn_id: "t1",
  title: "Choose",
  body: "Choose one",
  questions: [{ header: "Mode", question: "Which?", options: [{}] }],
};

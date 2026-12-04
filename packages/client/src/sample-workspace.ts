import { isRecord } from "./rpc.ts";
import type { WorkMode } from "./work-mode.ts";

export const SAMPLE_WORKSPACE_PREPARE = "session/sample/prepare";

export interface SampleWorkspaceParams {
  profile_id?: string;
  work_mode: WorkMode;
  files: Readonly<Record<string, string>>;
}

export function sampleWorkspaceReceipt(
  value: unknown,
  params: Pick<SampleWorkspaceParams, "work_mode" | "profile_id">,
) {
  if (
    !isRecord(value) ||
    typeof value.profile_id !== "string" ||
    !value.profile_id.trim() ||
    (params.profile_id !== undefined &&
      value.profile_id !== params.profile_id) ||
    value.work_mode !== params.work_mode ||
    typeof value.session_id !== "string" ||
    !value.session_id.startsWith(`${value.profile_id}:api:`) ||
    !value.session_id.slice(value.profile_id.length + 5).trim() ||
    typeof value.workspace_root !== "string" ||
    !value.workspace_root.trim()
  )
    return null;
  return {
    profileId: value.profile_id,
    sessionId: value.session_id,
    workspaceRoot: value.workspace_root,
  };
}

import {
  isRecord,
  type ApprovalRequested,
} from "@octos-org/octoscode-client/protocol";

export interface ApprovalImpactDetails {
  directory?: string | undefined;
  network: "allowed" | "blocked" | "unspecified";
  destructive: boolean;
}

/** Why a phone can only deny a sandbox escalation. */
export const ESCALATION_DENY_ONLY_NOTE =
  "This asks for more access than the sandbox allows. Decide it on your computer; from the phone you can only deny it.";

/** A typed sandbox escalation: more access than the sandbox grants. */
export function isSandboxEscalation(approval: ApprovalRequested): boolean {
  const kind = isRecord(approval.typedDetails)
    ? approval.typedDetails.kind
    : undefined;
  return (
    approval.approvalKind === "sandbox_escalation" ||
    kind === "sandbox_escalation"
  );
}

/** Undefined for other approvals, null for an unreviewable connector request. */
export function connectorApproval(approval: ApprovalRequested) {
  const details = isRecord(approval.typedDetails)
    ? approval.typedDetails
    : undefined;
  if (details?.kind !== "mcp_tool" && approval.approvalKind !== "mcp_tool")
    return undefined;
  const call = details?.mcp_tool;
  if (
    details?.kind !== "mcp_tool" ||
    !isRecord(call) ||
    typeof call.connector_id !== "string" ||
    !call.connector_id.trim() ||
    typeof call.tool_name !== "string" ||
    !call.tool_name.trim() ||
    !isRecord(call.arguments)
  )
    return null;
  return {
    connectorId: call.connector_id,
    tool: call.tool_name,
    args: call.arguments,
  };
}

export function approvalImpactDetails(
  approval: ApprovalRequested,
): ApprovalImpactDetails {
  const details = isRecord(approval.typedDetails) ? approval.typedDetails : {};
  const command = isRecord(details.command) ? details.command : {};
  const directory = firstText(
    command.cwd,
    command.workdir,
    command.working_directory,
    details.cwd,
    details.workspace,
  );
  const network = networkValue(command.network ?? details.network);
  const commandText = [
    command.command_line,
    Array.isArray(command.argv) ? command.argv.join(" ") : undefined,
    approval.toolName,
  ]
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();
  return {
    directory,
    network,
    destructive:
      /\b(rm|del|delete|remove|unlink|rmdir|git reset|git clean)\b/i.test(
        commandText,
      ),
  };
}

function firstText(...values: unknown[]): string | undefined {
  return values.find(
    (value): value is string =>
      typeof value === "string" && value.trim().length > 0,
  );
}

function networkValue(value: unknown): ApprovalImpactDetails["network"] {
  if (value === true || value === "allow" || value === "allowed")
    return "allowed";
  if (value === false || value === "deny" || value === "blocked")
    return "blocked";
  return "unspecified";
}

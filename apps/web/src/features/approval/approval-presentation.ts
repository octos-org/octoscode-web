import {
  isRecord,
  sanitizeBrowserOrigin,
  type ApprovalRequested,
} from "@octos-org/octoscode-client/protocol";

export interface BrowserActionApprovalDetails {
  action: "submit" | "download";
  actionId: string;
  origin: string;
  destinationOrigin: string;
  summary: string;
  httpMethod?: string | undefined;
  fieldCount?: number | undefined;
  buttonLabel?: string | undefined;
  suggestedFilename?: string | undefined;
  advertisedBytes?: number | undefined;
  maxBytes?: number | undefined;
  workspaceDestination?: string | undefined;
}

/**
 * Undefined for non-browser approvals; null when a browser submit/download
 * approval is malformed (fail closed: disallow approval).
 */
export function browserActionApproval(
  approval: ApprovalRequested,
): BrowserActionApprovalDetails | null | undefined {
  const details = isRecord(approval.typedDetails)
    ? approval.typedDetails
    : undefined;
  const kind =
    typeof details?.kind === "string" ? details.kind : approval.approvalKind;
  if (kind !== "browser_submit" && kind !== "browser_download") {
    return undefined;
  }
  const ba = details?.browser_action;
  if (!isRecord(ba)) return null;
  const action =
    ba.action === "submit" || ba.action === "download" ? ba.action : null;
  const actionId =
    typeof ba.action_id === "string" && ba.action_id.trim()
      ? ba.action_id.trim()
      : null;
  const origin = sanitizeBrowserOrigin(ba.origin);
  const destinationOrigin = sanitizeBrowserOrigin(ba.destination_origin);
  const summary =
    typeof ba.summary === "string" && ba.summary.trim()
      ? ba.summary.trim()
      : null;
  if (!action || !actionId || !origin || !destinationOrigin || !summary) {
    return null;
  }
  return {
    action,
    actionId,
    origin,
    destinationOrigin,
    summary,
    httpMethod:
      typeof ba.http_method === "string" && ba.http_method.trim()
        ? ba.http_method.trim()
        : undefined,
    fieldCount:
      typeof ba.field_count === "number" &&
      Number.isSafeInteger(ba.field_count) &&
      ba.field_count >= 0
        ? ba.field_count
        : undefined,
    buttonLabel:
      typeof ba.button_label === "string" && ba.button_label.trim()
        ? ba.button_label.trim()
        : undefined,
    suggestedFilename:
      typeof ba.suggested_filename === "string" && ba.suggested_filename.trim()
        ? ba.suggested_filename.trim()
        : undefined,
    advertisedBytes:
      typeof ba.advertised_bytes === "number" &&
      Number.isFinite(ba.advertised_bytes) &&
      ba.advertised_bytes >= 0
        ? ba.advertised_bytes
        : undefined,
    maxBytes:
      typeof ba.max_bytes === "number" &&
      Number.isFinite(ba.max_bytes) &&
      ba.max_bytes > 0
        ? ba.max_bytes
        : undefined,
    workspaceDestination:
      typeof ba.workspace_destination === "string" &&
      ba.workspace_destination.trim()
        ? ba.workspace_destination.trim()
        : undefined,
  };
}

export function formatApprovalBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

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

export interface SpendApprovalScopeBalance {
  scopeLabel: string;
  limitMicrousd: number;
  chargedMicrousd: number;
  reservedMicrousd: number;
  maximumExtraMicrousd: number;
}

export interface SpendApprovalDetails {
  model: string;
  route: string;
  maximumAttemptMicrousd: number;
  blocked: SpendApprovalScopeBalance[];
}

export function spendApproval(
  approval: ApprovalRequested,
): SpendApprovalDetails | null | undefined {
  const details = isRecord(approval.typedDetails)
    ? approval.typedDetails
    : undefined;
  const kind =
    typeof details?.kind === "string" ? details.kind : approval.approvalKind;
  if (kind !== "spend") return undefined;
  const sp = details?.spend;
  if (
    !isRecord(sp) ||
    typeof sp.model !== "string" ||
    typeof sp.route !== "string" ||
    typeof sp.maximum_attempt_microusd !== "number" ||
    !Array.isArray(sp.blocked)
  ) {
    return null;
  }
  const blocked: SpendApprovalScopeBalance[] = [];
  for (const row of sp.blocked) {
    if (!isRecord(row) || !isRecord(row.scope)) continue;
    const sk = row.scope.kind;
    const scopeLabel =
      sk === "daily" && typeof row.scope.utc_date === "string"
        ? `daily (${row.scope.utc_date})`
        : sk === "job" && typeof row.scope.job_id === "string"
          ? `job (${row.scope.job_id})`
          : typeof sk === "string"
            ? sk
            : "limit";
    if (
      typeof row.limit_microusd === "number" &&
      typeof row.charged_microusd === "number" &&
      typeof row.reserved_microusd === "number" &&
      typeof row.maximum_extra_microusd === "number"
    ) {
      blocked.push({
        scopeLabel,
        limitMicrousd: row.limit_microusd,
        chargedMicrousd: row.charged_microusd,
        reservedMicrousd: row.reserved_microusd,
        maximumExtraMicrousd: row.maximum_extra_microusd,
      });
    }
  }
  return {
    model: sp.model,
    route: sp.route,
    maximumAttemptMicrousd: sp.maximum_attempt_microusd,
    blocked,
  };
}

export function formatApprovalUsd(microusd: number): string {
  return `$${(microusd / 1_000_000).toFixed(4)}`;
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

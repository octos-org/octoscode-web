import { CORE_UI_METHODS } from "./generated/core-contract.ts";
import { supportsFeature, supportsMethod } from "./interaction.ts";
import { isRecord } from "./rpc.ts";
import type { ApprovalRequested, UiProtocolCapabilities } from "./types.ts";

// Rule methods are advertised for the opened workspace in managed mode.
export const RULES_FEATURE = "approval.resource_rules.v1";
export const RULES = {
  getMode: "workspace/approval_mode/get",
  setMode: "workspace/approval_mode/set",
  list: "approval/rules/list",
  preview: "approval/rules/preview",
  apply: "approval/rules/apply",
} as const;
export const canReadRuleMode = (caps: UiProtocolCapabilities | undefined) =>
  supportsMethod(caps, RULES.getMode);

export function canListRules(caps: UiProtocolCapabilities | undefined) {
  return (
    supportsFeature(caps, RULES_FEATURE) && supportsMethod(caps, RULES.list)
  );
}
export function canCommitApprovalRule(
  caps: UiProtocolCapabilities | undefined,
) {
  return (
    canListRules(caps) &&
    supportsMethod(caps, RULES.preview) &&
    supportsMethod(caps, CORE_UI_METHODS.APPROVAL_RESPOND)
  );
}
export type Selector =
  | {
      kind: "path" | "domain";
      value: string;
      scope: "exact" | "subtree" | "subdomains";
    }
  | { kind: "command"; value: string; scope: "argv_prefix"; argv: string[] };
export interface DraftRule {
  operation: string;
  selector: Selector;
  decision: "allow" | "ask" | "deny";
}
export interface Rule extends DraftRule {
  id: string;
  revision: string;
  summary: string;
  source: string;
  effective: boolean;
  reason: string;
}
export interface RulePage {
  workspace_id: string;
  workspace_label: string;
  revision: string;
  permission_mode: string;
  can_manage: boolean;
  rules: Rule[];
  next_cursor: string | null;
}
export type RuleIntent =
  | { action: "create"; rule: DraftRule }
  | { action: "update"; rule_id: string; rule: DraftRule }
  | { action: "delete"; rule_id: string }
  | { action: "approval"; approval_id: string; scope_id: string };
export interface Preview {
  workspace_id: string;
  revision: string;
  before: string;
  after: string;
  summary: string;
  overlaps: string[];
  shadowed_by: string[];
  conditions: string[];
  can_apply: boolean;
  preview_token: string | null;
}
export interface RuleCommit {
  workspace_id: string;
  expected_revision: string;
  preview_token: string;
  idempotency_key: string;
}
export interface RuleReceipt {
  workspace_id: string;
  revision: string;
  rule_id: string;
  action: string;
  idempotency_key: string;
}
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const strings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");
function selector(v: unknown): v is Selector {
  if (!isRecord(v) || !text(v.value)) return false;
  return (
    (v.kind === "path" && (v.scope === "exact" || v.scope === "subtree")) ||
    (v.kind === "domain" &&
      (v.scope === "exact" || v.scope === "subdomains")) ||
    (v.kind === "command" && v.scope === "argv_prefix" && strings(v.argv))
  );
}
function rule(v: unknown): v is Rule {
  return (
    isRecord(v) &&
    text(v.id) &&
    text(v.revision) &&
    text(v.operation) &&
    selector(v.selector) &&
    (v.decision === "allow" || v.decision === "ask" || v.decision === "deny") &&
    text(v.summary) &&
    text(v.source) &&
    typeof v.effective === "boolean" &&
    typeof v.reason === "string"
  );
}
function page(v: unknown): v is RulePage {
  return (
    isRecord(v) &&
    text(v.workspace_id) &&
    text(v.workspace_label) &&
    text(v.revision) &&
    text(v.permission_mode) &&
    typeof v.can_manage === "boolean" &&
    Array.isArray(v.rules) &&
    v.rules.every(rule) &&
    (v.next_cursor === null || text(v.next_cursor))
  );
}
function preview(v: unknown): v is Preview {
  return (
    isRecord(v) &&
    text(v.workspace_id) &&
    text(v.revision) &&
    text(v.before) &&
    text(v.after) &&
    text(v.summary) &&
    strings(v.overlaps) &&
    strings(v.shadowed_by) &&
    strings(v.conditions) &&
    typeof v.can_apply === "boolean" &&
    (v.can_apply ? text(v.preview_token) : v.preview_token === null)
  );
}
export function matchingReceipt(
  v: unknown,
  commit: RuleCommit,
): v is RuleReceipt {
  return (
    isRecord(v) &&
    v.workspace_id === commit.workspace_id &&
    text(v.rule_id) &&
    text(v.revision) &&
    v.revision !== commit.expected_revision &&
    text(v.action) &&
    v.idempotency_key === commit.idempotency_key
  );
}
export interface RuleMode {
  workspace_id: string;
  revision: string;
  enabled: boolean;
}

function mode(v: unknown): v is RuleMode {
  return (
    isRecord(v) &&
    text(v.workspace_id) &&
    text(v.revision) &&
    typeof v.enabled === "boolean"
  );
}

export function createRuleCommands(
  client: { request(method: string, params: unknown): Promise<unknown> },
  sessionId: string,
  caps: UiProtocolCapabilities,
  sessionRef?: string,
) {
  const scope = {
    session_id: sessionId,
    ...(sessionRef ? { session_ref: sessionRef } : {}),
  };
  const requireMethod = (method: string) => {
    if (!canListRules(caps) || !supportsMethod(caps, method))
      throw new Error("Approval rules unavailable");
  };
  return {
    async getMode() {
      if (!canReadRuleMode(caps)) throw new Error("Approval mode unavailable");
      const v = await client.request(RULES.getMode, scope);
      if (!mode(v)) throw new Error("Invalid approval mode");
      return v;
    },
    async setMode(current: RuleMode, enabled: boolean) {
      if (!supportsMethod(caps, RULES.setMode))
        throw new Error("Approval mode cannot be changed");
      const v = await client.request(RULES.setMode, {
        ...scope,
        workspace_id: current.workspace_id,
        expected_revision: current.revision,
        enabled,
      });
      if (
        !mode(v) ||
        v.workspace_id !== current.workspace_id ||
        v.enabled !== enabled ||
        v.revision === current.revision
      )
        throw new Error("Unconfirmed approval mode change");
      return v;
    },
    async list(
      cursor?: string,
      snapshot?: Pick<RulePage, "workspace_id" | "revision">,
    ) {
      requireMethod(RULES.list);
      const v = await client.request(RULES.list, {
        ...scope,
        ...(cursor && snapshot
          ? {
              cursor,
              workspace_id: snapshot.workspace_id,
              revision: snapshot.revision,
            }
          : {}),
      });
      if (
        !page(v) ||
        (snapshot &&
          (v.workspace_id !== snapshot.workspace_id ||
            v.revision !== snapshot.revision))
      )
        throw new Error("Invalid approval rules page");
      return v;
    },
    async preview(workspace_id: string, revision: string, intent: RuleIntent) {
      requireMethod(RULES.preview);
      const v = await client.request(RULES.preview, {
        ...scope,
        workspace_id,
        expected_revision: revision,
        intent,
      });
      if (
        !preview(v) ||
        v.workspace_id !== workspace_id ||
        v.revision !== revision
      )
        throw new Error("Invalid approval rule preview");
      return v;
    },
    async apply(
      commit: RuleCommit,
      intent: Exclude<RuleIntent, { action: "approval" }>,
    ) {
      requireMethod(RULES.apply);
      const v = await client.request(RULES.apply, {
        ...scope,
        ...commit,
      });
      if (
        !matchingReceipt(v, commit) ||
        v.action !== intent.action ||
        ("rule_id" in intent && v.rule_id !== intent.rule_id)
      )
        throw new Error("Unconfirmed approval rule change");
      return v;
    },
  };
}
export function approvalResource(approval: ApprovalRequested) {
  const v = isRecord(approval.typedDetails)
    ? approval.typedDetails.resource_rules
    : undefined;
  if (!isRecord(v)) return null;
  const count = v.delete_count;
  const bulk =
    v.kind === "bulk_delete" ||
    (typeof count === "number" && count >= 50) ||
    (Array.isArray(v.manifest) && v.manifest.length >= 50);
  const once = bulk || (v.once_only !== undefined && v.once_only !== false);
  const scopes = Array.isArray(v.scopes)
    ? v.scopes.filter(
        (s): s is { id: string; label: string } =>
          isRecord(s) && text(s.id) && text(s.label),
      )
    : [];
  const uniqueScopes = new Set(scopes.map((scope) => scope.id));
  const narrow =
    uniqueScopes.size === scopes.length
      ? scopes.find((s) => s.id === v.narrowest_scope)?.id
      : undefined;
  const manifest =
    strings(v.manifest) &&
    v.manifest.every((path) => path.trim().length > 0) &&
    new Set(v.manifest).size === v.manifest.length
      ? v.manifest
      : null;
  const validCount =
    typeof count === "number" && Number.isSafeInteger(count) && count >= 0;
  return {
    bulk,
    once,
    count: validCount ? count : null,
    manifest,
    complete: validCount && count > 0 && manifest?.length === count,
    scopes,
    narrow,
    persist: !once && v.can_persist === true && Boolean(narrow),
  };
}

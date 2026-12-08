import { useEffect, useRef, useState } from "react";
import type {
  ApprovalRequested,
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { isRecord, supportsMethod } from "@octos-org/octoscode-client/protocol";
import {
  approvalResource,
  canCommitApprovalRule,
  canListRules,
  canReadRuleMode,
  RULES,
  type DraftRule,
  type Preview,
  type Rule,
  type RuleCommit,
  type RuleIntent,
  type RuleMode,
  type RulePage,
  type Selector,
} from "@octos-org/octoscode-client/approval-rules";
import { randomUUID } from "../../shared/uuid.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import { permissionModeName } from "../shell/permission-projection.ts";
import styles from "./ApprovalRules.module.css";

export interface RuleContext {
  client: OctosUiClient;
  caps: UiProtocolCapabilities;
  sessionId: string;
  sessionRef?: string | undefined;
  writable: boolean;
}
interface Card {
  approval: ApprovalRequested;
  save: (id: string, commit: RuleCommit) => Promise<void>;
  cancel: () => void;
}
type Editing =
  { action: "create" } | { action: "update" | "delete"; target: Rule };
const fresh = (): DraftRule => ({
  operation: "read",
  decision: "ask",
  selector: { kind: "path", scope: "exact", value: "" },
});
const operations = {
  path: ["read", "write", "delete"],
  command: ["execute"],
  domain: ["read", "write"],
};
const names: Record<string, string> = {
  allow: "Allow",
  ask: "Ask",
  deny: "Deny",
  read: "Read",
  write: "Write",
  delete: "Delete",
  execute: "Execute",
  path: "File path",
  domain: "Network domain",
  command: "Command",
};
type Ticket = {
  preview: Preview;
  commit: RuleCommit | null;
  intent: RuleIntent;
};
function reason(error: unknown) {
  const data = isRecord(error) && isRecord(error.data) ? error.data : null;
  return data?.reason ?? data?.kind;
}

export function ApprovalRules({
  context,
  card,
  onRemembered,
  refreshCapabilities,
}: {
  context: RuleContext;
  card?: Card;
  onRemembered?: () => void;
  refreshCapabilities?: () => Promise<void>;
}) {
  const t = useUiText();
  const { client, caps, sessionId, sessionRef, writable } = context;
  const modeAvailable = !card && canReadRuleMode(caps);
  const [mode, setMode] = useState<RuleMode | null>(null);
  const resource = card && approvalResource(card.approval);
  const [scope, setScope] = useState(resource?.narrow ?? "");
  const [page, setPage] = useState<RulePage | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [draft, setDraft] = useState<DraftRule>(fresh);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [load, setLoad] = useState(0);
  const epoch = useRef(0);
  const workspace = useRef<string | null>(null);
  const locked = useRef(false);
  const current = useRef(context);
  current.current = context;
  const editable =
    writable &&
    page?.can_manage === true &&
    (card
      ? canCommitApprovalRule(caps)
      : supportsMethod(caps, RULES.preview) &&
        supportsMethod(caps, RULES.apply));
  useEffect(() => {
    const version = ++epoch.current;
    locked.current = true;
    setBusy(true);
    setPage(null);
    setMode(null);
    setTicket(null);
    void client
      .approvalRuleCommands(sessionId, caps, sessionRef)
      .then(async (commands) => {
        const mode = modeAvailable ? await commands.getMode() : null;
        if (epoch.current !== version) return;
        setMode(mode);
        if (mode?.enabled === false || !canListRules(caps)) return;
        const v = await commands.list();
        if (epoch.current !== version) return;
        if (
          (workspace.current && workspace.current !== v.workspace_id) ||
          (mode && mode.workspace_id !== v.workspace_id)
        ) {
          setEditing(null);
          setDraft(fresh());
          setError(
            "The workspace changed. Review the current workspace before continuing.",
          );
          if (mode && mode.workspace_id !== v.workspace_id) return;
        }
        workspace.current = v.workspace_id;
        setPage(v);
      })
      .catch(() => {
        if (epoch.current === version)
          setError("Could not load approval rules.");
      })
      .finally(() => {
        if (epoch.current === version) {
          locked.current = false;
          setBusy(false);
        }
      });
    return () => {
      epoch.current++;
    };
  }, [client, caps, sessionId, sessionRef, modeAvailable, load]);
  function invalidate() {
    setTicket(null);
    setError("");
    setSaved("");
  }
  function edit(next: Editing) {
    invalidate();
    setEditing(next);
    setDraft(
      next.action === "create"
        ? fresh()
        : {
            operation: next.target.operation,
            selector: next.target.selector,
            decision: next.target.decision,
          },
    );
  }
  function change(next: DraftRule) {
    invalidate();
    setDraft(next);
  }
  function kind(next: Selector["kind"]) {
    change({
      decision: draft.decision,
      operation: operations[next][0]!,
      selector:
        next === "command"
          ? { kind: next, scope: "argv_prefix", value: "", argv: [] }
          : { kind: next, value: "", scope: "exact" },
    });
  }
  function intent(): RuleIntent | null {
    if (card)
      return resource?.persist && scope
        ? {
            action: "approval",
            approval_id: card.approval.approvalId,
            scope_id: scope,
          }
        : null;
    if (!editing) return null;
    if (editing.action === "delete")
      return { action: "delete", rule_id: editing.target.id };
    return editing.action === "create"
      ? { action: "create", rule: draft }
      : { action: "update", rule_id: editing.target.id, rule: draft };
  }
  async function changeMode() {
    if (!mode || !writable || locked.current) return;
    const version = epoch.current;
    locked.current = true;
    setBusy(true);
    invalidate();
    try {
      const commands = await client.approvalRuleCommands(
        sessionId,
        caps,
        sessionRef,
      );
      if (epoch.current !== version || !current.current.writable) return;
      const receipt = await commands.setMode(mode, !mode.enabled);
      if (epoch.current !== version) return;
      setMode(receipt);
      setPage(null);
      setEditing(null);
      setSaved(
        t("Core confirmed revision {revision}.", {
          revision: receipt.revision,
        }),
      );
    } catch {
      if (epoch.current !== version) return;
      setError(
        "Could not confirm the approval mode change. Review the current mode and retry.",
      );
    } finally {
      if (epoch.current === version) {
        await refreshCapabilities?.();
        if (epoch.current === version) setLoad((v) => v + 1);
      }
    }
  }
  async function act(action: "preview" | "save" | "more") {
    if (!page || locked.current || (action !== "more" && !editable)) return;
    const version = epoch.current;
    const valid = () =>
      version === epoch.current &&
      current.current.client === client &&
      current.current.sessionId === sessionId;
    locked.current = true;
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const commands = await client.approvalRuleCommands(
        sessionId,
        caps,
        sessionRef,
      );
      if (!valid() || (action !== "more" && !current.current.writable)) return;
      if (action === "more" && page.next_cursor) {
        const next = await commands.list(page.next_cursor, page);
        if (valid())
          setPage({ ...next, rules: [...page.rules, ...next.rules] });
        return;
      }
      if (action === "preview") {
        setTicket(null);
        const change = intent();
        if (!change) return;
        const p = await commands.preview(
          page.workspace_id,
          page.revision,
          change,
        );
        if (valid())
          setTicket({
            intent: change,
            preview: p,
            commit:
              p.can_apply && p.preview_token
                ? {
                    workspace_id: p.workspace_id,
                    expected_revision: p.revision,
                    preview_token: p.preview_token,
                    idempotency_key: randomUUID(),
                  }
                : null,
          });
        return;
      }
      if (!ticket?.commit || action !== "save") return;
      if (ticket.intent.action === "approval") {
        if (card && card.approval.approvalId === ticket.intent.approval_id)
          await card.save(card.approval.approvalId, ticket.commit);
      } else {
        const receipt = await commands.apply(ticket.commit, ticket.intent);
        if (valid()) {
          setEditing(null);
          setTicket(null);
          setSaved(
            t("Core confirmed revision {revision}.", {
              revision: receipt.revision,
            }),
          );
          setLoad((v) => v + 1);
        }
      }
    } catch (err) {
      if (!valid()) return;
      const code = reason(err);
      if (
        code === "revision_conflict" ||
        code === "preview_expired" ||
        code === "permission_denied" ||
        action === "more"
      ) {
        setTicket(null);
        setLoad((v) => v + 1);
        setError(
          code === "permission_denied"
            ? "Permission to change rules was refused."
            : "The rules changed or the preview expired. Review the latest revision and preview again.",
        );
      } else
        setError(
          action === "save"
            ? "Core did not confirm the change. Retry the same request or preview again."
            : "Could not verify the rule preview. Check the selection and retry.",
        );
    } finally {
      if (valid()) {
        locked.current = false;
        setBusy(false);
      }
    }
  }
  const s = draft.selector;
  const ruleSummary = (id: string) =>
    page?.rules.find((rule) => rule.id === id)?.summary ?? id;
  return (
    <section
      className={styles.rules}
      aria-label={t("Approval rules")}
      data-setting-id="approval-rules"
    >
      {page && (
        <p>
          {page.workspace_label} · {t("Permission mode")}:{" "}
          {t(permissionModeName(page.permission_mode))} · {t("Revision")}{" "}
          {page.revision}
        </p>
      )}
      {error && <p role="alert">{t(error)}</p>}
      {saved && <p role="status">{saved}</p>}
      {mode && (
        <div>
          <p>
            {t(
              mode.enabled
                ? "Managed approvals are on."
                : "Managed approvals are off.",
            )}
          </p>
          <p>
            {t(
              "Managed approvals use tools whose targets Core can verify. Turning them off keeps saved rules inactive.",
            )}
          </p>
          {writable && supportsMethod(caps, RULES.setMode) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void changeMode()}
            >
              {t(
                mode.enabled
                  ? "Disable managed approvals"
                  : "Enable managed approvals",
              )}
            </button>
          )}
        </div>
      )}
      {!page &&
        mode?.enabled !== false &&
        (busy ? (
          <p role="status">{t("Loading approval rules…")}</p>
        ) : (
          <button
            type="button"
            onClick={() => {
              setError("");
              void refreshCapabilities?.();
              setLoad((v) => v + 1);
            }}
          >
            {t("Retry")}
          </button>
        ))}
      {page && !editable && (
        <p>{t("You can view approval rules for this workspace.")}</p>
      )}
      {page && !card && (
        <>
          <ul>
            {page.rules.map((r) => (
              <li key={r.id}>
                <strong>{r.summary}</strong> · {t(names[r.decision]!)}
                <p>
                  {r.source} · {r.effective ? t("Effective") : t("Restricted")}{" "}
                  {r.reason.replace(/\b[0-9a-f-]{36}\b/gi, ruleSummary)}
                </p>
                {editable && (
                  <div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => edit({ action: "update", target: r })}
                    >
                      {t("Edit")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => edit({ action: "delete", target: r })}
                    >
                      {t("Revoke rule")}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {!page.rules.length && (
            <p>{t("No approval rules in this workspace.")}</p>
          )}
          {page.next_cursor && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void act("more")}
            >
              {t("Load more")}
            </button>
          )}
          {editable && (
            <button
              type="button"
              disabled={busy}
              onClick={() => edit({ action: "create" })}
            >
              {t("Add approval rule")}
            </button>
          )}
          {onRemembered && (
            <button type="button" onClick={onRemembered}>
              {t("Remembered session decisions")}
            </button>
          )}
        </>
      )}
      {editable && (editing || card) && (
        <fieldset disabled={busy}>
          <legend>
            {card
              ? t("Save a rule for this approval")
              : editing?.action === "delete"
                ? t("Revoke rule")
                : t("Approval rule")}
          </legend>
          {card ? (
            <label>
              {t("Rule scope")}
              <select
                value={scope}
                onChange={(e) => {
                  invalidate();
                  setScope(e.target.value);
                }}
              >
                {resource?.scopes.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ) : editing?.action === "delete" ? (
            <p>{editing.target.summary}</p>
          ) : (
            <>
              <label>
                {t("Resource type")}
                <select
                  value={s.kind}
                  onChange={(e) => kind(e.target.value as Selector["kind"])}
                >
                  {Object.keys(operations).map((k) => (
                    <option key={k} value={k}>
                      {t(names[k]!)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("Operation")}
                <select
                  value={draft.operation}
                  onChange={(e) =>
                    change({ ...draft, operation: e.target.value })
                  }
                >
                  {operations[s.kind].map((op) => (
                    <option key={op} value={op}>
                      {t(names[op]!)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {s.kind === "command" ? t("Executable") : t(names[s.kind]!)}
                <input
                  value={s.value}
                  onChange={(e) =>
                    change({
                      ...draft,
                      selector: { ...s, value: e.target.value },
                    })
                  }
                />
              </label>
              {s.kind === "command" ? (
                <label>
                  {t("Argument prefix (one argument per line)")}
                  <textarea
                    value={s.argv.join("\n")}
                    onChange={(e) =>
                      change({
                        ...draft,
                        selector: {
                          ...s,
                          argv: e.target.value
                            ? e.target.value.split("\n")
                            : [],
                        },
                      })
                    }
                  />
                </label>
              ) : (
                <label>
                  <input
                    type="checkbox"
                    checked={s.scope !== "exact"}
                    onChange={(e) =>
                      change({
                        ...draft,
                        selector: {
                          ...s,
                          scope: e.target.checked
                            ? s.kind === "path"
                              ? "subtree"
                              : "subdomains"
                            : "exact",
                        },
                      })
                    }
                  />
                  {s.kind === "path"
                    ? t("Include subdirectories")
                    : t("Match direct subdomains only")}
                </label>
              )}
              <label>
                {t("Decision")}
                <select
                  value={draft.decision}
                  onChange={(e) =>
                    change({
                      ...draft,
                      decision: e.target.value as DraftRule["decision"],
                    })
                  }
                >
                  {["allow", "ask", "deny"].map((k) => (
                    <option key={k} value={k}>
                      {t(names[k]!)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <button
            type="button"
            disabled={!card && editing?.action !== "delete" && !s.value.trim()}
            onClick={() => void act("preview")}
          >
            {t("Preview rule change")}
          </button>
          {ticket && (
            <div role="region" aria-label={t("Core preview")}>
              <strong>{ticket.preview.summary}</strong>
              <p>
                {ticket.preview.before} → {ticket.preview.after}
              </p>
              {ticket.preview.shadowed_by.length > 0 && (
                <p>
                  {t("Shadowed by")}:{" "}
                  {ticket.preview.shadowed_by.map(ruleSummary).join(", ")}
                </p>
              )}
              {ticket.preview.overlaps.length > 0 && (
                <p>
                  {t("Overlapping rules")}:{" "}
                  {ticket.preview.overlaps.map(ruleSummary).join(", ")}
                </p>
              )}
              {ticket.preview.conditions.map((c, i) => (
                <p key={i}>{c}</p>
              ))}
              {card && (
                <p>{t("Revoke this rule in Workspace → Approval rules.")}</p>
              )}
              {ticket.commit && (
                <button type="button" onClick={() => void act("save")}>
                  {card
                    ? t("Save rule and allow once")
                    : editing?.action === "delete"
                      ? t("Confirm revocation")
                      : t("Save rule")}
                </button>
              )}
            </div>
          )}
          {!card && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                invalidate();
              }}
            >
              {t("Cancel")}
            </button>
          )}
        </fieldset>
      )}
      {card && (
        <button type="button" disabled={busy} onClick={card.cancel}>
          {t("Back to approval")}
        </button>
      )}
    </section>
  );
}

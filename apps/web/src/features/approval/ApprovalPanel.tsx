import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  approvalResource,
  canCommitApprovalRule,
  type RuleCommit,
} from "@octos-org/octoscode-client/approval-rules";
import { ApprovalRules, type RuleContext } from "./ApprovalRules.tsx";
import {
  approvalDiffPreviewId,
  isRecord,
  type ApprovalDecision,
  type ApprovalRequested,
  type ApprovalScope,
} from "@octos-org/octoscode-client/protocol";
import { matchesSessionScope } from "../session/scope.ts";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { useUiText, type UiText } from "../preferences/ui-text.tsx";
import {
  approvalImpactDetails,
  browserActionApproval,
  connectorApproval,
  ESCALATION_DENY_ONLY_NOTE,
  formatApprovalBytes,
  formatApprovalUsd,
  isSandboxEscalation,
  spendApproval,
} from "./approval-presentation.ts";

interface ApprovalPanelProps {
  approval: ApprovalRequested;
  busy: boolean;
  error: string | null;
  onDecide: (decision: ApprovalDecision, scope: ApprovalScope) => void;
  onInterrupt?: (() => void) | undefined;
  onReviewDiff?: (previewId: string) => void;
  /**
   * Phone remote control: only a one-time approve or a deny. Broader grants
   * ("for this session") and sandbox escalations stay on the computer.
   */
  onceOnly?: boolean;
  chatConnectorConsent: boolean;
  ruleContext?: RuleContext | null;
  ruleContextKey?: string;
  onSaveRule?: (id: string, commit: RuleCommit) => Promise<void>;
  /** Stays in reach here: the card covers the dock while it waits. */
  notice?: ReactNode;
}

export function ApprovalPanel({
  approval,
  busy,
  error,
  onDecide,
  onInterrupt,
  onReviewDiff,
  onceOnly = false,
  chatConnectorConsent,
  ruleContext,
  ruleContextKey,
  onSaveRule,
  notice,
}: ApprovalPanelProps) {
  const t = useUiText();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const escalation = onceOnly && isSandboxEscalation(approval);
  const connector = connectorApproval(approval);
  const isConnector = connector !== undefined;
  const browserAction = isConnector
    ? undefined
    : browserActionApproval(approval);
  const isBrowserAction = browserAction !== undefined;
  const spend =
    isConnector || isBrowserAction ? undefined : spendApproval(approval);
  const isSpend = spend !== undefined;
  const canApproveConnector = chatConnectorConsent && Boolean(connector);
  const resource =
    isConnector || isBrowserAction || isSpend
      ? null
      : approvalResource(approval);
  const [editing, setEditing] = useState(false);
  const [manifestOpen, setManifestOpen] = useState(false);
  const [boundApproval, setBoundApproval] = useState(approval);
  if (boundApproval !== approval) {
    setBoundApproval(approval);
    setManifestOpen(false);
    setEditing(false);
  }
  const canOffer =
    !onceOnly &&
    !isBrowserAction &&
    !isSpend &&
    !isSandboxEscalation(approval) &&
    resource?.persist &&
    ruleContext?.writable &&
    onSaveRule &&
    matchesSessionScope(
      ruleContext.sessionId,
      approval.sessionId,
      approval.topic,
    ) &&
    canCommitApprovalRule(ruleContext.caps);
  const ruleEditor = Boolean(canOffer && editing);
  const allowSession =
    !isConnector &&
    !isBrowserAction &&
    !isSpend &&
    !onceOnly &&
    !resource?.once;
  const allowOnce =
    (!isConnector || canApproveConnector) &&
    (!isBrowserAction || Boolean(browserAction)) &&
    (!isSpend || Boolean(spend)) &&
    !escalation &&
    (!resource?.bulk || (resource.complete && manifestOpen));
  const command = isConnector ? null : approvalCommand(approval.typedDetails);
  const body = isBrowserAction ? null : approvalBody(approval.body, command, t);
  const previewId = isConnector ? null : approvalDiffPreviewId(approval);
  const impact = approvalImpactDetails(approval);
  const risk = approval.risk?.toLowerCase();
  const riskLabel =
    risk === "high" || risk === "critical"
      ? "High risk"
      : risk === "medium"
        ? "Medium risk"
        : risk === "low"
          ? "Low risk"
          : "Risk not specified";
  // Screen readers hear the risk, its reach and the exact command on entry,
  // not just the title. Only text the card already shows is referenced.
  const describedBy = [
    approval.risk ? "approval-risk" : null,
    "approval-impact",
    body ? "approval-body" : null,
    command ? "approval-command" : null,
  ]
    .filter(Boolean)
    .join(" ");

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      busy ||
      ruleEditor ||
      event.target instanceof HTMLSelectElement ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    )
      return;
    if (
      event.key.toLowerCase() === "d" &&
      !resource?.bulk &&
      previewId &&
      onReviewDiff
    ) {
      event.preventDefault();
      onReviewDiff(previewId);
    } else if (event.key.toLowerCase() === "y" && allowOnce) {
      event.preventDefault();
      onDecide("approve", "request");
    } else if (event.key.toLowerCase() === "s" && allowSession) {
      event.preventDefault();
      onDecide("approve", "session");
    } else if (event.key.toLowerCase() === "n") {
      event.preventDefault();
      onDecide("deny", "request");
    }
  };

  return (
    <ModalSurface
      // Session-scoped takeover: other sessions stay reachable while it waits.
      hidesBackground={false}
      backdropClassName="takeover-wrap"
      dialogClassName="approval-card"
      initialFocusRef={titleRef}
      labelledBy="approval-title"
      describedBy={describedBy}
      {...(ruleEditor
        ? {}
        : busy || !onInterrupt
          ? {}
          : { onEscape: onInterrupt })}
      onKeyDown={handleKeyDown}
    >
      {!resource?.bulk && notice}
      {resource?.bulk && (
        <div className="approval-body">
          <strong>
            {resource.count === null
              ? t("This deletion requires individual approval.")
              : t("Deleting {count} files requires individual approval.", {
                  count: resource.count,
                })}
          </strong>
          {resource.complete ? (
            <details
              open={manifestOpen}
              onToggle={(e) => setManifestOpen(e.currentTarget.open)}
            >
              <summary>{t("View deletion manifest")}</summary>
              <ul>
                {resource.manifest?.map((path, i) => (
                  <li key={i}>{path}</li>
                ))}
              </ul>
            </details>
          ) : (
            <p role="alert">
              {t("The complete deletion manifest is unavailable.")}
            </p>
          )}
        </div>
      )}
      <div className="approval-strip">
        <span className="approval-dot" />
        <span>{t("Approval required")}</span>
        {approval.risk ? (
          <em id="approval-risk" data-risk={risk}>
            {t(riskLabel)}
          </em>
        ) : null}
      </div>
      <div className="approval-body">
        <h2
          id="approval-title"
          ref={resource?.bulk || notice ? null : titleRef}
          tabIndex={-1}
          aria-describedby={describedBy}
        >
          {browserAction
            ? browserAction.action === "download"
              ? t("Approve file download on {origin}", {
                  origin: browserAction.origin,
                })
              : t("Approve form submission on {origin}", {
                  origin: browserAction.origin,
                })
            : t(approval.title)}
        </h2>
        {isConnector ? (
          <div id="approval-impact" className="approval-impact">
            {connector ? (
              <>
                <p>{t("Connector: {name}", { name: connector.connectorId })}</p>
                <p>{t("Tool: {name}", { name: connector.tool })}</p>
                <pre>{JSON.stringify(connector.args, null, 2)}</pre>
              </>
            ) : null}
            {!canApproveConnector && (
              <p role="alert">
                {t("This connector request cannot be approved here.")}
              </p>
            )}
          </div>
        ) : isSpend ? (
          <div
            id="approval-impact"
            className="approval-impact"
            data-testid="approval-spend-details"
          >
            {spend ? (
              <>
                <p>{t("Model: {model}", { model: spend.model })}</p>
                <p>{t("Route: {route}", { route: spend.route })}</p>
                <p>
                  {t("Estimated max for this request: {amount}", {
                    amount: formatApprovalUsd(spend.maximumAttemptMicrousd),
                  })}
                </p>
                {spend.blocked.map((b) => (
                  <p key={b.scopeLabel}>
                    {t(
                      "{scope}: limit {limit} · used {used} · extra up to {extra}",
                      {
                        scope: b.scopeLabel,
                        limit: formatApprovalUsd(b.limitMicrousd),
                        used: formatApprovalUsd(
                          b.chargedMicrousd + b.reservedMicrousd,
                        ),
                        extra: formatApprovalUsd(b.maximumExtraMicrousd),
                      },
                    )}
                  </p>
                ))}
                <p>
                  {t(
                    "One-request bounded override at deployment prices. Provider billing may differ.",
                  )}
                </p>
              </>
            ) : (
              <p role="alert">
                {t("This spend approval is missing pricing bounds.")}
              </p>
            )}
          </div>
        ) : isBrowserAction ? (
          <div
            id="approval-impact"
            className="approval-impact"
            data-testid="approval-browser-action"
          >
            {browserAction ? (
              <>
                <p>
                  {t("Page origin: {origin}", { origin: browserAction.origin })}
                </p>
                <p>
                  {t("Destination: {origin}", {
                    origin: browserAction.destinationOrigin,
                  })}
                </p>
                <p>{browserAction.summary}</p>
                {browserAction.action === "download" ? (
                  <>
                    {browserAction.suggestedFilename ? (
                      <p>
                        {t("File: {name}", {
                          name: browserAction.suggestedFilename,
                        })}
                      </p>
                    ) : null}
                    <p>
                      {browserAction.advertisedBytes != null
                        ? t("Size: {size}", {
                            size: formatApprovalBytes(
                              browserAction.advertisedBytes,
                            ),
                          })
                        : t("Size unknown")}
                      {browserAction.maxBytes != null
                        ? ` · ${t("Max {limit}", {
                            limit: formatApprovalBytes(browserAction.maxBytes),
                          })}`
                        : ""}
                    </p>
                    {browserAction.workspaceDestination ? (
                      <p>
                        {t("Save folder: {dir}", {
                          dir: browserAction.workspaceDestination,
                        })}
                      </p>
                    ) : null}
                    <p role="note">
                      {t(
                        "Saved inside the workspace only. Nothing opens or runs automatically.",
                      )}
                    </p>
                  </>
                ) : (
                  <p role="note">
                    {t(
                      "Approving allows only this single form submission on the current page.",
                    )}
                  </p>
                )}
              </>
            ) : (
              <p role="alert">
                {t(
                  "This browser action request is incomplete and cannot be approved.",
                )}
              </p>
            )}
          </div>
        ) : (
          <p id="approval-impact" className="approval-impact">
            {t("Impact: {directory} · {network} · {deletion}", {
              directory: impact.directory
                ? t("Directory {path}", { path: impact.directory })
                : t("Current workspace"),
              network: t(
                impact.network === "allowed"
                  ? "Network allowed"
                  : impact.network === "blocked"
                    ? "Network blocked"
                    : "Network not specified",
              ),
              deletion: t(
                resource?.bulk || impact.destructive
                  ? "May delete files"
                  : "No deletion indicated",
              ),
            })}
          </p>
        )}
        {body ? <p id="approval-body">{body}</p> : null}
        {command ? <code id="approval-command">{command}</code> : null}
        <span className="approval-tool">
          {approval.toolName}
          {approval.approvalKind ? ` · ${t(approval.approvalKind)}` : ""}
        </span>
        {error ? (
          <ErrorNotice
            compact
            title={t("Your answer was not confirmed.")}
            next={t(
              "Choose again. If it keeps failing, copy the diagnostics for whoever runs the server.",
            )}
            error={error}
          />
        ) : null}
        {onceOnly ? (
          <p className="approval-remote-note" role="note">
            {isConnector
              ? t("You can answer only this request from remote control.")
              : escalation
                ? t(ESCALATION_DENY_ONLY_NOTE)
                : t(
                    "From the phone you can allow this one request. To allow it for the whole session or raise permissions, use your computer.",
                  )}
          </p>
        ) : null}
      </div>
      {ruleEditor && ruleContext && onSaveRule ? (
        <ApprovalRules
          key={ruleContextKey}
          context={ruleContext}
          card={{ approval, save: onSaveRule, cancel: () => setEditing(false) }}
        />
      ) : (
        <div className="approval-actions">
          {canOffer && (
            <button
              type="button"
              className="takeover-button"
              disabled={busy}
              onClick={() => setEditing(true)}
            >
              {t("Always allow this kind…")}
            </button>
          )}
          {!resource?.bulk && previewId && onReviewDiff ? (
            <button
              className="takeover-button"
              type="button"
              disabled={busy}
              onClick={() => onReviewDiff(previewId)}
            >
              {t("Review diff") + " "}
              <kbd>D</kbd>
            </button>
          ) : null}
          <button
            className="takeover-button reject"
            type="button"
            disabled={busy}
            onClick={() => onDecide("deny", "request")}
          >
            {t("Deny") + " "}
            <kbd>N</kbd>
          </button>
          {canApproveConnector && !onceOnly ? (
            <button
              className="takeover-button"
              type="button"
              disabled={busy}
              onClick={() => onDecide("approve", "chat_connector_tool")}
            >
              {t("Always allow this tool in this chat")}
            </button>
          ) : null}
          {allowSession ? (
            <button
              className="takeover-button"
              type="button"
              disabled={busy}
              onClick={() => onDecide("approve", "session")}
            >
              {t("Allow for this session") + " "}
              <kbd>S</kbd>
            </button>
          ) : null}
          {allowOnce ? (
            <button
              className="takeover-button primary"
              type="button"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={() => onDecide("approve", "request")}
            >
              {busy
                ? t("Sending…")
                : resource?.bulk
                  ? t("Approve this deletion once")
                  : browserAction?.action === "submit"
                    ? t("Submit once")
                    : browserAction?.action === "download"
                      ? t("Download once")
                      : t("Allow once")}{" "}
              <kbd>Y</kbd>
            </button>
          ) : null}
        </div>
      )}
    </ModalSurface>
  );
}

function approvalCommand(typedDetails: unknown): string | null {
  if (!isRecord(typedDetails) || !isRecord(typedDetails.command)) return null;
  const command = typedDetails.command;
  if (typeof command.command_line === "string") return command.command_line;
  if (Array.isArray(command.argv) && command.argv.every(isString)) {
    return command.argv.join(" ");
  }
  return null;
}

// Core words a command approval's body as "Run command: <command>"
// (octos-agent shell.rs, coding_tools.rs) and sends the command itself, which
// the card shows below. That standard body becomes a translated lead-in and a
// body of only the command is dropped, so the command is read once. Any other
// body is the tool's own words and stays as written.
function approvalBody(
  body: string,
  command: string | null,
  t: UiText,
): string | null {
  const text = body.trim();
  if (!command) return text ? body : null;
  const exact = command.trim();
  if (text === exact) return null;
  const lead = "Run command:";
  if (text.startsWith(lead) && text.slice(lead.length).trim() === exact) {
    return t("Run command:");
  }
  return text ? body : null;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

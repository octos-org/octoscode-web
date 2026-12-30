import { useRef, type KeyboardEvent, type ReactNode } from "react";
import {
  approvalDiffPreviewId,
  isRecord,
  type ApprovalDecision,
  type ApprovalRequested,
  type ApprovalScope,
} from "@octos-org/octospace-client/protocol";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { useUiText, type UiText } from "../preferences/ui-text.tsx";
import {
  approvalImpactDetails,
  connectorApproval,
  ESCALATION_DENY_ONLY_NOTE,
  formatApprovalUsd,
  isSandboxEscalation,
  spendApproval,
} from "./approval-presentation.ts";

interface ApprovalPanelProps {
  approval: ApprovalRequested;
  busy: boolean;
  error: string | null;
  onDecide: (
    decision: ApprovalDecision,
    scope: ApprovalScope,
    scopeOverride?: string,
  ) => void;
  onInterrupt?: (() => void) | undefined;
  onReviewDiff?: (previewId: string) => void;
  /**
   * Phone remote control: only a one-time approve or a deny. Broader grants
   * ("for this session") and sandbox escalations stay on the computer.
   */
  onceOnly?: boolean;
  chatConnectorConsent: boolean;
  /** Stays in reach here: the card covers the dock while it waits. */
  notice?: ReactNode;
  instructions?: ReactNode;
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
  notice,
  instructions,
}: ApprovalPanelProps) {
  const t = useUiText();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const escalation = onceOnly && isSandboxEscalation(approval);
  const connector = connectorApproval(approval);
  const isConnector = connector !== undefined;
  const spend = isConnector ? undefined : spendApproval(approval);
  const isSpend = spend !== undefined;
  const canApproveConnector = chatConnectorConsent && Boolean(connector);
  const allowSession = !isConnector && !isSpend && !onceOnly;
  const suggestedScope =
    allowSession && approval.suggestedScope?.trim()
      ? approval.suggestedScope.trim()
      : null;
  const suggestedScopeLabel = suggestedScope
    ? suggestedScope.replace(/^exec_command:/, "")
    : null;
  const allowOnce =
    (!isConnector || canApproveConnector) &&
    (!isSpend || Boolean(spend)) &&
    !escalation;
  const command = isConnector ? null : approvalCommand(approval.typedDetails);
  const body = approvalBody(approval.body, command, t);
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
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    )
      return;
    if (event.key.toLowerCase() === "d" && previewId && onReviewDiff) {
      event.preventDefault();
      onReviewDiff(previewId);
    } else if (event.key.toLowerCase() === "y" && allowOnce) {
      event.preventDefault();
      onDecide("approve", "request");
    } else if (event.key.toLowerCase() === "p" && suggestedScope) {
      event.preventDefault();
      onDecide("approve", "session", suggestedScope);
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
      {...(busy || !onInterrupt ? {} : { onEscape: onInterrupt })}
      onKeyDown={handleKeyDown}
    >
      {notice}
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
          ref={notice ? null : titleRef}
          tabIndex={-1}
          aria-describedby={describedBy}
        >
          {t(approval.title)}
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
                impact.destructive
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
      {instructions}
      <div className="approval-actions">
        {previewId && onReviewDiff ? (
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
        {suggestedScope && suggestedScopeLabel ? (
          <button
            className="takeover-button"
            type="button"
            disabled={busy}
            title={suggestedScope}
            onClick={() => onDecide("approve", "session", suggestedScope)}
          >
            {t("Allow `{prefix}` (session)", { prefix: suggestedScopeLabel }) +
              " "}
            <kbd>P</kbd>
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
            {busy ? t("Sending…") : t("Allow once")} <kbd>Y</kbd>
          </button>
        ) : null}
      </div>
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

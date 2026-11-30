import type { ReactNode } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  CopyDiagnostics,
  failureReport,
  type FailureFacts,
} from "./diagnostics.tsx";
import { failureFacts } from "./failure.ts";
import styles from "./ErrorNotice.module.css";

/**
 * N90: one shape for every error the app shows. The title says what happened;
 * `next` says whose problem it is and what to do. Retry and any other way
 * forward are buttons. The server's or browser's own words, with the code and
 * request or turn id, wait under Technical details, next to Copy diagnostics.
 */
export function ErrorNotice({
  title,
  next,
  error,
  facts,
  onRetry,
  retryLabel,
  actions,
  compact = false,
  className,
}: {
  title: string;
  next?: string | undefined;
  /** The raw failure; its facts go under Technical details. */
  error?: unknown;
  /** Facts already read (a timeline entry's code and turn id). */
  facts?: FailureFacts | undefined;
  onRetry?: (() => void) | undefined;
  retryLabel?: string | undefined;
  actions?: ReactNode;
  /** A one-line row inside a menu or a list. */
  compact?: boolean;
  className?: string | undefined;
}) {
  const t = useUiText();
  const shown =
    facts ?? (error === undefined ? undefined : failureFacts(error));
  return (
    <div
      className={[styles.notice, compact ? styles.compact : "", className]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Only what happened and what to do is announced, not the controls. */}
      <div role="alert" className={styles.said}>
        <p className={styles.title}>{title}</p>
        {next ? <p className={styles.next}>{next}</p> : null}
      </div>
      {onRetry || actions ? (
        <div className={styles.actions}>
          {onRetry ? (
            <button type="button" onClick={onRetry}>
              {retryLabel ?? t("Try again")}
            </button>
          ) : null}
          {actions}
        </div>
      ) : null}
      {shown ? <FailureDetails facts={shown} /> : null}
    </div>
  );
}

/**
 * The server's or browser's own words with the code and request or turn id,
 * behind Technical details, next to Copy diagnostics (redacted, with this
 * failure added). Also used by the timeline's failed-turn and notice rows.
 */
export function FailureDetails({
  facts,
  className,
}: {
  facts: FailureFacts;
  className?: string | undefined;
}) {
  const t = useUiText();
  const rows: [string, string | undefined][] = [
    [t("Error code"), facts.code],
    [t("Kind"), facts.kind],
    [t("Request"), facts.method],
    [t("Request ID"), facts.requestId],
    [t("Turn ID"), facts.turnId],
  ];
  return (
    <details className={[styles.details, className].filter(Boolean).join(" ")}>
      <summary>{t("Technical details")}</summary>
      {rows.some(([, value]) => value) ? (
        <dl>
          {rows.map(([label, value]) =>
            value ? (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
      ) : null}
      {facts.message ? <pre tabIndex={0}>{facts.message}</pre> : null}
      <CopyDiagnostics report={() => failureReport(facts)} />
    </details>
  );
}

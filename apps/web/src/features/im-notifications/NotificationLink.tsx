import { useEffect, useState } from "react";
import { supportsMethod } from "@octos-org/octoscode-client/protocol";
import type { ResolvedNotification } from "@octos-org/octoscode-client/notification-subscriptions";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  parseSavedSessionReference,
  createSavedSessionUrl,
} from "../session-links/saved-session-link.ts";
import { errorKind, type Access } from "./notification-view.ts";
import styles from "../session-links/SavedSessionLinkPanel.module.css";

export function NotificationLink({
  client,
  capabilities,
  eventId,
  onDismiss,
}: {
  client: Access["client"] | null;
  capabilities: Access["capabilities"] | undefined;
  eventId: string;
  onDismiss: () => void;
}) {
  const t = useUiText();
  const [target, setTarget] = useState<ResolvedNotification | null>(null);
  const [message, setMessage] = useState("");
  const [attempt, retry] = useState(0);
  const supported = supportsMethod(capabilities, "notification/resolve");
  useEffect(() => {
    let current = true;
    setTarget(null);
    setMessage("");
    if (
      !client ||
      !capabilities ||
      !supported ||
      !eventId ||
      eventId.length > 8192
    )
      return;
    void client
      .notificationCommands(capabilities)
      .then((api) => api.resolve(eventId))
      .then((result) => {
        if (current) setTarget(result);
      })
      .catch((error) => {
        if (!current) return;
        const kind = errorKind(error);
        setMessage(
          kind === "notification_expired"
            ? "This notification link has expired."
            : kind === "notification_settled"
              ? "This approval has already been resolved."
              : "This notification is unavailable for the connected account.",
        );
      });
    return () => {
      current = false;
    };
  }, [client, capabilities, supported, eventId, attempt]);
  useEffect(() => {
    if (!target?.expires_at) return;
    const expiry = Date.parse(target.expires_at);
    let timer: number;
    const check = () => {
      const remaining = expiry - Date.now();
      if (remaining > 0)
        timer = window.setTimeout(check, Math.min(2147483647, remaining));
      else {
        setTarget(null);
        setMessage("This notification link has expired.");
      }
    };
    check();
    return () => window.clearTimeout(timer);
  }, [target]);
  const reference =
    target &&
    parseSavedSessionReference(
      JSON.stringify([target.cwd, target.profile_id, target.session_id]),
    );
  const href =
    reference &&
    !target?.approval_id &&
    createSavedSessionUrl(
      window.location.origin + window.location.pathname,
      reference,
    );
  return (
    <main className={styles.panel}>
      <h1>
        {t(target?.approval_id ? "Approval notification" : "IM notification")}
      </h1>
      {target ? (
        <>
          <dl className={styles.destination}>
            <div>
              <dt>
                {t(
                  target.source.kind === "cron"
                    ? "Scheduled task"
                    : "Conversation",
                )}
              </dt>
              <dd>
                {target.source.kind === "session"
                  ? (target.session_id ?? target.source.id)
                  : target.source.id}
              </dd>
            </div>
            {target.approval_id && (
              <div>
                <dt>{t("Pending approval")}</dt>
                <dd>{target.approval_id}</dd>
              </div>
            )}
          </dl>
          {target.approval_id && (
            <p>{t("Review this request in the conversation’s approvals.")}</p>
          )}
          {target.expires_at && (
            <p>
              {t("Link expires {time}", {
                time: new Date(target.expires_at).toLocaleString(
                  document.documentElement.lang || undefined,
                ),
              })}
            </p>
          )}
          {href && <a href={href}>{t("Open conversation")}</a>}
        </>
      ) : (
        <p role="status">
          {t(
            !eventId || eventId.length > 8192
              ? "Invalid notification link."
              : !supported && capabilities
                ? "This server cannot open notification links."
                : message || "Waiting for the server…",
          )}
        </p>
      )}
      <div className={styles.actions}>
        <button type="button" onClick={onDismiss}>
          {t("Dismiss link")}
        </button>
        {supported && (message || target) && (
          <button type="button" onClick={() => retry((n) => n + 1)}>
            {t("Refresh")}
          </button>
        )}
      </div>
    </main>
  );
}

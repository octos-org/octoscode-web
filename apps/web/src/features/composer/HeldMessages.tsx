import { useId } from "react";
import type { HeldMessage } from "./held-messages.ts";
import styles from "./HeldMessages.module.css";
import { useUiText } from "../preferences/ui-text.tsx";

/**
 * N79: messages kept while Octos was unreachable or could not confirm them.
 * Only Send dispatches one; the connection coming back only changes the copy.
 */
export function HeldMessages({
  messages,
  online,
  sendable,
  stored,
  editBlocked,
  onSend,
  onEdit,
  onDiscard,
}: {
  messages: readonly HeldMessage[];
  online: boolean;
  /** Online, and this tab may send in this session right now. */
  sendable: boolean;
  /** False when this browser could not save them: they last as long as the tab. */
  stored: boolean;
  editBlocked: boolean;
  onSend: (message: HeldMessage) => void;
  onEdit: (message: HeldMessage) => void;
  onDiscard: (message: HeldMessage) => void;
}) {
  const t = useUiText();
  const titleId = useId();
  if (!messages.length) return null;
  return (
    <section className={styles.held} aria-labelledby={titleId}>
      <header role="status" aria-live="polite">
        <strong id={titleId}>
          {t("{count} waiting to send", { count: messages.length })}
        </strong>
        <span>
          {online
            ? t("Connected. Nothing is sent until you choose Send.")
            : t(
                "Octos can't be reached. Nothing is sent until you choose Send after it reconnects.",
              )}
        </span>
        {stored ? null : (
          <span>{t("This browser can't save them; keep this tab open.")}</span>
        )}
      </header>
      <ol>
        {messages.map((message, index) => (
          <li key={message.id}>
            <p className={styles.text}>{message.text}</p>
            {message.media?.length ? (
              <p className={styles.files}>
                {t("Files: {names}", {
                  names: message.media
                    .map((item) => item.path.split("/").at(-1))
                    .join(", "),
                })}
              </p>
            ) : null}
            {message.uncertain ? (
              <p className={styles.uncertain}>
                {t(
                  "Octos may already have this message. Check the conversation above before you send it again.",
                )}
              </p>
            ) : null}
            <div className={styles.actions}>
              <button
                type="button"
                className="button button-sm button-ghost"
                aria-label={t("Discard waiting message {index}", {
                  index: index + 1,
                })}
                onClick={() => onDiscard(message)}
              >
                {t("Discard")}
              </button>
              <button
                type="button"
                className="button button-sm"
                disabled={editBlocked}
                aria-label={t("Edit waiting message {index}", {
                  index: index + 1,
                })}
                onClick={() => onEdit(message)}
              >
                {t("Edit")}
              </button>
              <button
                type="button"
                className="button button-sm button-primary"
                disabled={!sendable}
                aria-label={t("Send waiting message {index}", {
                  index: index + 1,
                })}
                onClick={() => onSend(message)}
              >
                {t("Send")}
              </button>
            </div>
          </li>
        ))}
      </ol>
      {editBlocked ? (
        <small>{t("To edit one, send or clear the message box first.")}</small>
      ) : null}
    </section>
  );
}

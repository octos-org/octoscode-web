import { useEffect, useRef, useState } from "react";
import styles from "./ChatFileOutputsControl.module.css";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  chatFileOutputsState,
  type ChatPermissionFacts,
} from "./file-outputs.ts";

export interface ChatFileOutputsControlProps {
  /** The live server-permission facts for the open chat Session. */
  permission: ChatPermissionFacts;
  afterDeniedWrite?: boolean;
  /** Server-reported failure of the latest set; nothing was retried. */
  error: string | null;
  /** Locks the action while a turn or another mutation is running. */
  disabled: boolean;
  /** Sends workspace_write + network deny through the real SET path. */
  onEnable: () => void;
  /** Sends read_only + network deny through the same path. */
  onRevoke: () => void;
  /** Re-reads the server's current permission after an unclear outcome. */
  onRefresh: () => void;
}

/**
 * The single permission entry for a chat's file outputs (proposal §6 T-E).
 * It is rendered only where the server negotiated `permission/profile/set`
 * for this Session — everywhere else the chat keeps inline drafts and this
 * control does not exist, so no file-write promise is shown.
 *
 * A failed or unclear set never retries here: the button state follows the
 * server's readback, and "Re-read" fetches it again instead of resending.
 */
export function ChatFileOutputsControl({
  permission,
  afterDeniedWrite = false,
  error,
  disabled,
  onEnable,
  onRevoke,
  onRefresh,
}: ChatFileOutputsControlProps) {
  const t = useUiText();
  const state = chatFileOutputsState(permission);
  const busy = state === "applying" || permission.loading;
  const sectionRef = useRef<HTMLElement>(null);
  const actionButtonRef = useRef<HTMLButtonElement>(null);
  const pendingFocusRef = useRef(false);
  const initiatedHereRef = useRef(false);
  const prevStateRef = useRef(state);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const prevState = prevStateRef.current;
    prevStateRef.current = state;

    if (initiatedHereRef.current) {
      if (state === "applying") {
        setAnnouncement(t("Waiting for the server…"));
      } else if (prevState !== state) {
        if (state === "on") setAnnouncement(t("File outputs on"));
        else if (state === "off") setAnnouncement(t("File outputs off"));
        else if (state === "unconfirmed") {
          setAnnouncement(
            permission.transition === "elsewhere"
              ? t("Another tab is changing this chat's permission.")
              : t("The server hasn't confirmed this chat's permission change."),
          );
        } else if (state === "unknown") {
          setAnnouncement(
            t("The server has not reported this chat's permission yet."),
          );
        }
        if (!permission.loading) initiatedHereRef.current = false;
      }
    }

    if (!pendingFocusRef.current) return;
    const active = document.activeElement;
    const focusHereOrLost =
      !active ||
      active === document.body ||
      (sectionRef.current?.contains(active) ?? false);
    if (busy) {
      if (focusHereOrLost) sectionRef.current?.focus();
      return;
    }
    pendingFocusRef.current = false;
    if (focusHereOrLost) actionButtonRef.current?.focus();
  }, [state, busy, permission.loading, permission.transition, t]);

  if (state === "managed") return null;

  const runAction = (action: () => void) => {
    pendingFocusRef.current = true;
    initiatedHereRef.current = true;
    action();
  };

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      className="field-note"
      aria-label={t("File outputs")}
    >
      <span
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {announcement}
      </span>
      {error ? (
        <p role="alert">
          {error}
          {state === "unconfirmed" ? null : (
            <>
              {" "}
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => runAction(onRefresh)}
              >
                {t("Re-read the server's permission")}
              </button>
            </>
          )}
        </p>
      ) : null}
      {state === "off" ? (
        <p className={afterDeniedWrite ? styles.recoveryActions : undefined}>
          {t(
            afterDeniedWrite
              ? "Allow file outputs, then ask Octos to save the file again."
              : "Answers stay inline in this chat. Allow file outputs to let Octos save files you ask for into this chat's own folder — the network stays off.",
          )}{" "}
          <button
            ref={actionButtonRef}
            type="button"
            className="button button-primary"
            disabled={disabled || busy}
            onClick={() => runAction(onEnable)}
          >
            {t("Allow file outputs")}
          </button>
        </p>
      ) : null}
      {state === "on" ? (
        <p>
          <strong>{t("File outputs on")}</strong>
          {" — "}
          {t(
            "New files this chat produces are saved in its own folder and listed in Outputs.",
          )}{" "}
          <button
            ref={actionButtonRef}
            type="button"
            className="button"
            disabled={disabled || busy}
            onClick={() => runAction(onRevoke)}
          >
            {t("Turn off file outputs")}
          </button>
        </p>
      ) : null}
      {state === "applying" ? (
        <p role={announcement ? undefined : "status"}>
          {t("Waiting for the server…")}
        </p>
      ) : null}
      {state === "unconfirmed" ? (
        <p>
          {permission.transition === "elsewhere"
            ? t("Another tab is changing this chat's permission.")
            : t(
                "The server hasn't confirmed this chat's permission change.",
              )}{" "}
          <button
            ref={actionButtonRef}
            type="button"
            className="button"
            disabled={busy}
            onClick={() => runAction(onRefresh)}
          >
            {t("Re-read the server's permission")}
          </button>
        </p>
      ) : null}
      {state === "unknown" ? (
        <p>
          {t("The server has not reported this chat's permission yet.")}{" "}
          <button
            ref={actionButtonRef}
            type="button"
            className="button"
            disabled={busy}
            onClick={() => runAction(onRefresh)}
          >
            {t("Re-read the server's permission")}
          </button>
        </p>
      ) : null}
    </section>
  );
}

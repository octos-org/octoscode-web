import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type {
  SessionBrowserControlState,
  SessionBrowserInputEvent,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./BrowserTab.module.css";

export interface BrowserControlBarProps {
  control: SessionBrowserControlState;
  displayOrigin: string | null;
  busy: boolean;
  canSendInput: boolean;
  awaitingFreshFrame: boolean;
  errorMessage: string | null;
  onTake: (opts: { private: boolean; confirmedOrigin: string | null }) => void;
  onReturn: (opts: { resume: boolean; confirmedOrigin: string | null }) => void;
  onResume: (confirmedOrigin: string | null) => void;
  onInput: (event: SessionBrowserInputEvent) => void;
  onToggleRemember: (remember: boolean) => void;
  onForget: () => void;
}

export function BrowserControlBar({
  control,
  displayOrigin,
  busy,
  canSendInput,
  awaitingFreshFrame,
  errorMessage,
  onTake,
  onReturn,
  onResume,
  onInput,
  onToggleRemember,
  onForget,
}: BrowserControlBarProps) {
  const t = useUiText();
  const [confirmation, setConfirmation] = useState<{
    kind: "private_enter" | "return_resume" | "resume";
    origin: string;
  } | null>(null);
  const [textValue, setTextValue] = useState("");
  const composingRef = useRef(false);
  const inputDisabled = busy || !canSendInput;

  const isHeldByOther =
    (control.mode === "human" || control.mode === "private") && !control.isSelf;

  const commitText = (raw: string) => {
    if (!raw) return;
    setTextValue("");
    if (!inputDisabled) onInput({ kind: "text", text: raw });
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (inputDisabled || composingRef.current || event.nativeEvent.isComposing)
      return;
    if (
      event.key === "Enter" ||
      event.key === "Backspace" ||
      event.key === "Tab" ||
      event.key === "Escape"
    ) {
      if (textValue) {
        commitText(textValue);
      }
      event.preventDefault();
      onInput({ kind: "key", key: event.key, code: event.code });
    }
  };

  const openConfirmation = (kind: NonNullable<typeof confirmation>["kind"]) => {
    if (displayOrigin) setConfirmation({ kind, origin: displayOrigin });
  };

  const confirmAndRun = () => {
    setConfirmation(null);
    if (busy || !confirmation || confirmation.origin !== displayOrigin) return;
    const { kind, origin } = confirmation;
    if (kind === "private_enter") {
      onTake({ private: true, confirmedOrigin: origin });
    } else if (kind === "return_resume") {
      onReturn({ resume: true, confirmedOrigin: origin });
    } else if (kind === "resume") {
      onResume(origin);
    }
  };

  return (
    <div className={styles.handoffPanel} data-testid="browser-handoff-bar">
      <div className={styles.handoffRow}>
        {control.mode === "agent" ? (
          <>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={busy}
              data-testid="browser-take-control"
              onClick={() => onTake({ private: false, confirmedOrigin: null })}
            >
              {t("Take control")}
            </button>
            <button
              type="button"
              className={styles.toolButton}
              disabled={busy || !displayOrigin}
              data-testid="browser-sign-in-privately"
              onClick={() => openConfirmation("private_enter")}
            >
              {t("Sign in privately")}
            </button>
          </>
        ) : control.isSelf ? (
          <>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={busy || !displayOrigin}
              data-testid="browser-return-to-task"
              onClick={() => {
                if (control.private || control.resumeRequiresOriginConfirm) {
                  openConfirmation("return_resume");
                } else {
                  onReturn({ resume: true, confirmedOrigin: displayOrigin });
                }
              }}
            >
              {t("Return to task")}
            </button>
            <button
              type="button"
              className={styles.toolButton}
              disabled={busy}
              data-testid="browser-pause-control"
              onClick={() => onReturn({ resume: false, confirmedOrigin: null })}
            >
              {t("Pause")}
            </button>
          </>
        ) : control.mode === "paused" ? (
          <>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={busy || !displayOrigin}
              data-testid="browser-resume-task"
              onClick={() => {
                if (control.resumeRequiresOriginConfirm) {
                  openConfirmation("resume");
                } else {
                  onResume(displayOrigin);
                }
              }}
            >
              {t("Resume task")}
            </button>
            <button
              type="button"
              className={styles.toolButton}
              disabled={busy}
              data-testid="browser-take-control"
              onClick={() => onTake({ private: false, confirmedOrigin: null })}
            >
              {t("Take control")}
            </button>
            <button
              type="button"
              className={styles.toolButton}
              disabled={busy || !displayOrigin}
              data-testid="browser-sign-in-privately"
              onClick={() => openConfirmation("private_enter")}
            >
              {t("Sign in privately")}
            </button>
          </>
        ) : (
          <span
            className={styles.controllerNote}
            data-testid="browser-controller-badge"
          >
            {control.mode === "private"
              ? t("Private sign-in in progress")
              : t("Controlled by {controller}", {
                  controller: control.controllerId ?? t("another viewer"),
                })}
          </span>
        )}
        <button
          type="button"
          className={styles.dangerButton}
          disabled={busy}
          data-testid="browser-forget-data"
          onClick={onForget}
        >
          {t("Forget browser data")}
        </button>
      </div>

      {!displayOrigin && !isHeldByOther ? (
        <p className={styles.handoffHint} role="status">
          {t("Waiting for the current site before continuing.")}
        </p>
      ) : null}

      {confirmation?.origin === displayOrigin ? (
        <div
          className={styles.confirmBox}
          role="region"
          data-testid="browser-origin-confirm"
        >
          <p className={styles.confirmText}>
            {confirmation.kind === "private_enter"
              ? t(
                  "Confirm page origin before entering private sign-in: {origin}",
                  {
                    origin: confirmation.origin,
                  },
                )
              : t(
                  "Confirm page origin before returning to the task: {origin}",
                  {
                    origin: confirmation.origin,
                  },
                )}
          </p>
          <div className={styles.handoffRow}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={busy}
              data-testid="browser-confirm-origin-ok"
              onClick={confirmAndRun}
            >
              {t("Confirm origin")}
            </button>
            <button
              type="button"
              className={styles.toolButton}
              onClick={() => setConfirmation(null)}
            >
              {t("Cancel")}
            </button>
          </div>
        </div>
      ) : null}

      {control.isSelf ? (
        <div className={styles.inputRow}>
          <input
            type={control.private ? "password" : "text"}
            className={styles.imeInput}
            data-testid="browser-ime-input"
            aria-label={t("Type into browser page")}
            placeholder={
              control.private
                ? t("Type password or code (private, not logged)…")
                : t("Type text into the focused field…")
            }
            autoComplete="off"
            spellCheck={false}
            value={textValue}
            disabled={inputDisabled}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={(event) => {
              composingRef.current = false;
              commitText(event.currentTarget.value);
            }}
            onChange={(event) => {
              if (inputDisabled) return;
              const next = event.currentTarget.value;
              setTextValue(next);
              if (!composingRef.current && next) {
                commitText(next);
              }
            }}
            onKeyDown={handleKeyDown}
          />
          <button
            type="button"
            className={styles.toolButton}
            disabled={inputDisabled}
            data-testid="browser-key-enter"
            onClick={() =>
              onInput({ kind: "key", key: "Enter", code: "Enter" })
            }
          >
            {t("Enter")}
          </button>
          <button
            type="button"
            className={styles.toolButton}
            disabled={inputDisabled}
            data-testid="browser-key-backspace"
            onClick={() =>
              onInput({ kind: "key", key: "Backspace", code: "Backspace" })
            }
          >
            {t("Backspace")}
          </button>
        </div>
      ) : null}

      {awaitingFreshFrame && control.isSelf ? (
        <p
          className={styles.handoffHint}
          data-testid="browser-awaiting-fresh-frame"
        >
          {t(
            "Updating viewport — waiting for a fresh frame before accepting taps.",
          )}
        </p>
      ) : null}

      {control.rememberLoginAvailable && !isHeldByOther ? (
        <label className={styles.rememberLabel}>
          <input
            type="checkbox"
            checked={control.rememberLogin}
            disabled={busy}
            data-testid="browser-remember-login"
            onChange={(event) => onToggleRemember(event.currentTarget.checked)}
          />
          <span>{t("Remember login for this session")}</span>
        </label>
      ) : null}

      {errorMessage ? (
        <p
          className={styles.handoffError}
          role="alert"
          data-testid="browser-handoff-error"
        >
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

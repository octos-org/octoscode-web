import { useRef } from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { useUiLanguage, useUiText } from "../preferences/ui-text.tsx";
import {
  WHATS_NEW_GROUPS,
  WHATS_NEW_NOTES,
  type WhatsNewTarget,
} from "./whats-new-content.ts";
import styles from "./WhatsNewDialog.module.css";

/** "hidden": not part of this page (e.g. Chat off); a reason: explained. */
export type WhatsNewAvailability = "ready" | "hidden" | { reason: string };

export interface WhatsNewDialogProps {
  availability: (target: WhatsNewTarget) => WhatsNewAvailability;
  onGo: (target: WhatsNewTarget) => void;
  onClose: () => void;
}

/**
 * N74: this release's main changes, each with a way to where it lives. It
 * never blocks: Escape, the backdrop and Close dismiss it, and an entry this
 * server or page cannot offer says why instead of linking nowhere.
 */
export function WhatsNewDialog({
  availability,
  onGo,
  onClose,
}: WhatsNewDialogProps) {
  const t = useUiText();
  const language = useUiLanguage();
  const closeRef = useRef<HTMLButtonElement>(null);
  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.card!}
      labelledBy="whats-new-title"
      describedBy="whats-new-lead"
      initialFocusRef={closeRef}
      onEscape={onClose}
      closeOnBackdrop
    >
      <div className={styles.header}>
        <h2 className={styles.title} id="whats-new-title">
          {t("What's new")}
        </h2>
        <CloseButton
          label={t("Close what's new")}
          onClick={onClose}
          buttonRef={closeRef}
        />
      </div>
      <div className={styles.body}>
        <p className={styles.lead} id="whats-new-lead">
          {t("The main changes since v0.22. Go there opens each one.")}
        </p>
        {WHATS_NEW_GROUPS.map((group) => {
          const items = group.items.flatMap((item) => {
            const state = availability(item.target);
            return state === "hidden" ? [] : [{ item, state }];
          });
          if (!items.length) return null;
          return (
            <section key={group.title.en} className={styles.group}>
              <h3 className={styles.groupTitle}>{group.title[language]}</h3>
              <ul className={styles.items}>
                {items.map(({ item, state }) => (
                  <li key={item.id} className={styles.item}>
                    <div className={styles.copy}>
                      <strong>{item.title[language]}</strong>
                      <span>{item.body[language]}</span>
                      {state === "ready" ? null : (
                        <span className={styles.note}>{state.reason}</span>
                      )}
                    </div>
                    {state === "ready" ? (
                      <button
                        type="button"
                        className={styles.go}
                        // WCAG 2.5.3: the visible words lead the name.
                        aria-label={t("Go there: {name}", {
                          name: item.title[language],
                        })}
                        onClick={() => onGo(item.target)}
                      >
                        {t("Go there")}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <div className={styles.footer}>
        <a href={WHATS_NEW_NOTES[language]} target="_blank" rel="noreferrer">
          {t("Full release notes")}
        </a>
        <button type="button" className={styles.done} onClick={onClose}>
          {t("Close")}
        </button>
      </div>
    </ModalSurface>
  );
}

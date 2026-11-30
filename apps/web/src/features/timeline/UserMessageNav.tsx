import { useRef } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import type { UserMessageNavState } from "./user-message-nav.ts";
import styles from "./UserMessageNav.module.css";

export function UserMessageNav({
  state,
  announcement,
  onStep,
}: {
  state: UserMessageNavState;
  announcement: string;
  onStep: (direction: "previous" | "next") => "previous" | "next" | null;
}) {
  const t = useUiText();
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  if (state.total < 2) return null;

  const handleStep = (direction: "previous" | "next") => {
    const focusHandoff = onStep(direction);
    if (focusHandoff === "next") {
      requestAnimationFrame(() => nextRef.current?.focus());
    } else if (focusHandoff === "previous") {
      requestAnimationFrame(() => prevRef.current?.focus());
    }
  };

  return (
    <div
      className={styles.nav}
      role="group"
      aria-label={t("My messages")}
      data-user-message-nav=""
    >
      <button
        ref={prevRef}
        type="button"
        className={styles.button}
        disabled={!state.canPrevious}
        aria-label={t("Previous my message")}
        title={t("Previous my message")}
        onClick={() => handleStep("previous")}
      >
        <span aria-hidden="true">↑</span>
      </button>
      <span className={styles.counter} aria-hidden="true">
        {state.activeIndex + 1}/{state.total}
      </span>
      <button
        ref={nextRef}
        type="button"
        className={styles.button}
        disabled={!state.canNext}
        aria-label={t("Next my message")}
        title={t("Next my message")}
        onClick={() => handleStep("next")}
      >
        <span aria-hidden="true">↓</span>
      </button>
      <span className={styles.srOnly} role="status" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}

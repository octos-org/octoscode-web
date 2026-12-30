import { sameTurnSettings, type PromptTurn } from "./turn-queue.ts";
import { CloseIcon } from "../../ui/ShellIcons.tsx";
import styles from "./QueuedPrompts.module.css";
import { useUiText } from "../preferences/ui-text.tsx";

/** The approval dialog covers the main composer. Keep its draft and send action in reach. */
export function TurnInstructionInput({
  draft,
  onChange,
  enabled,
  onSubmit,
}: {
  draft: string;
  onChange: (value: string) => void;
  enabled: boolean;
  onSubmit: () => void;
}) {
  const t = useUiText();
  return (
    <>
      <div>
        <textarea
          rows={1}
          value={draft}
          placeholder={t("Add instructions for this turn")}
          aria-label={t("Add instructions for this turn")}
          onChange={(event) => onChange(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (
              event.nativeEvent.isComposing ||
              event.nativeEvent.keyCode === 229
            )
              return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.currentTarget.blur();
            }
            if (event.key === "Enter" && !event.shiftKey && enabled) {
              event.preventDefault();
              onSubmit();
            }
          }}
        />
        <button
          type="button"
          className="button button-sm"
          disabled={!enabled}
          onClick={onSubmit}
        >
          {t("Add to this turn")}
        </button>
      </div>
      <p>{t("Your instructions take effect after you decide this request.")}</p>
    </>
  );
}

export function QueuedPrompts({
  active,
  prompts,
  onRemove,
  canSteer,
  onSteer,
  canFollowUp,
  onFollowUp,
}: {
  active: PromptTurn | null;
  prompts: readonly PromptTurn[];
  onRemove: (turnId: string) => void;
  canSteer: (turn: PromptTurn) => boolean;
  onSteer: (turnId: string) => void;
  canFollowUp?: (turn: PromptTurn) => boolean;
  onFollowUp?: (turnId: string) => void;
}) {
  const t = useUiText();
  if (!prompts.length) return null;
  const queueHint = active?.origin
    ? t(
        "Current turn settings unavailable. Queued prompts will run separately.",
      )
    : active &&
        prompts.some(
          (prompt) =>
            !sameTurnSettings(active, prompt.reasoningEffort, prompt.grounding),
        )
      ? t("Prompts with different sources or reasoning effort run separately.")
      : t("Sent in order after the current response");
  return (
    <section className={styles.queue} aria-label={t("Queued prompts")}>
      <header>
        <strong aria-live="polite">
          {t("{count} queued", { count: prompts.length })}
        </strong>
        <span>{queueHint}</span>
      </header>
      <ol>
        {prompts.map((prompt, index) => (
          <li key={prompt.turnId}>
            <span className={styles.position}>{index + 1}</span>
            <p>{prompt.text}</p>
            {canSteer(prompt) ? (
              <button
                type="button"
                className={styles.steer}
                aria-label={t("Add queued prompt {index} to this turn", {
                  index: index + 1,
                })}
                title={t(
                  "Use the current turn’s sources, tools and reasoning effort",
                )}
                onClick={() => onSteer(prompt.turnId)}
              >
                {t("Add to this turn")}
              </button>
            ) : null}
            {canFollowUp?.(prompt) && onFollowUp ? (
              <button
                type="button"
                className={styles.steer}
                aria-label={t("Queue prompt {index} on server as follow-up", {
                  index: index + 1,
                })}
                title={t(
                  "Continue this turn after the current answer, using its sources and reasoning effort",
                )}
                onClick={() => onFollowUp(prompt.turnId)}
              >
                {t("Follow up next")}
              </button>
            ) : null}
            <button
              type="button"
              aria-label={t("Remove queued prompt {index}", {
                index: index + 1,
              })}
              title={t("Remove from queue")}
              onClick={() => onRemove(prompt.turnId)}
            >
              <CloseIcon />
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

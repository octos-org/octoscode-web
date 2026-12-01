import { isGatherTitle } from "../peers/gather-message.ts";
import { useId } from "react";
import type { RemoteRow } from "../remote/remote-model.ts";
import { sessionTitleFromPrompt } from "../session/session-title.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./SessionActivity.module.css";

export function SessionActivity({
  rows,
  disabled,
  onOpen,
}: {
  rows: readonly RemoteRow[];
  disabled: boolean;
  onOpen: (row: RemoteRow) => void;
}) {
  const t = useUiText();
  const heading = useId();
  return (
    <section className={styles.activity} aria-labelledby={heading}>
      <h2 id={heading}>{t("In progress")}</h2>
      <ul>
        {rows.map((row) => (
          <li key={row.key} data-state={row.state}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onOpen(row)}
            >
              <span
                className={styles.title}
                title={
                  row.title && isGatherTitle(row.title)
                    ? t("Collaborator results")
                    : (row.title ?? undefined)
                }
              >
                {row.title
                  ? isGatherTitle(row.title)
                    ? t("Collaborator results")
                    : sessionTitleFromPrompt(row.title)
                  : t("Untitled session")}
              </span>
              <span className={styles.status}>
                {row.state === "failed"
                  ? t("Failed")
                  : row.state === "running"
                    ? t("Running")
                    : row.waitingFor?.kind === "approval"
                      ? t("Waiting for approval")
                      : row.waitingFor?.kind === "question"
                        ? t("Waiting for your answer")
                        : t("Waiting for input")}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

import { useEffect, useState } from "react";
import {
  SESSION_PENDING_UPDATED,
  type PendingSession,
} from "@octos-org/octoscode-client/pending-inbox";
import type { RpcNotification } from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./InboxPage.module.css";

export interface InboxTarget {
  sessionId: string;
  profileId: string;
  workspaceRoot: string | null;
  turnId: string;
}

interface InboxClient {
  pendingSessions(): Promise<PendingSession[]>;
  subscribeNotifications(
    listener: (event: RpcNotification) => void,
  ): () => void;
}

interface Item extends InboxTarget {
  key: string;
  label: string;
  detail: string;
}

/**
 * What waits on the person across every session: approvals and questions,
 * failed last turns, new files. One click opens the session at that turn.
 */
export function InboxPage({
  client,
  titleOf,
  onOpen,
}: {
  client: InboxClient;
  titleOf: (sessionId: string) => string | undefined;
  onOpen: (target: InboxTarget) => void;
}) {
  const t = useUiText();
  const [sessions, setSessions] = useState<PendingSession[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () =>
      client.pendingSessions().then(
        (rows) => {
          if (!live) return;
          setSessions(rows);
          setFailed(false);
        },
        () => live && setFailed(true),
      );
    void load();
    const stop = client.subscribeNotifications((event) => {
      if (event.method === SESSION_PENDING_UPDATED) void load();
    });
    return () => {
      live = false;
      stop();
    };
  }, [client]);

  const name = (row: PendingSession) =>
    titleOf(row.sessionId) ||
    t("Session {id}", { id: row.sessionId.split(/[:#]/).at(-1)!.slice(0, 12) });
  const target = (row: PendingSession, turnId: string) => ({
    sessionId: row.sessionId,
    profileId: row.profileId,
    workspaceRoot: row.workspaceRoot,
    turnId,
  });
  const rows = sessions ?? [];
  const waiting: Item[] = rows.flatMap((row) =>
    [...row.approvals, ...row.questions].map((prompt) => ({
      ...target(row, prompt.turnId),
      key: `${row.sessionId}:${prompt.id}`,
      label: name(row),
      detail: prompt.title,
    })),
  );
  const failures: Item[] = rows.flatMap((row) =>
    row.failed
      ? [
          {
            ...target(row, row.failed.turnId),
            key: `${row.sessionId}:failed`,
            label: name(row),
            detail: row.failed.message || row.failed.code,
          },
        ]
      : [],
  );
  const files: Item[] = rows.flatMap((row) =>
    row.files.map((file) => ({
      ...target(row, file.turnId),
      key: `${row.sessionId}:${file.turnId}:${file.path}`,
      label: file.path.split("/").at(-1) || file.path,
      detail: name(row),
    })),
  );
  const group = (title: string, items: Item[]) =>
    items.length ? (
      <section className={styles.group} aria-label={t(title)}>
        <h3>
          {t(title)} · {items.length}
        </h3>
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                className={styles.item}
                onClick={() => onOpen(item)}
              >
                <strong>{item.label}</strong>
                {item.detail ? <span>{item.detail}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  return (
    <div className={styles.scroll}>
      <div className={styles.page}>
        <div className={styles.heading}>
          <h2>{t("Inbox")}</h2>
          <p className={styles.muted}>
            {t("What is waiting for you in all your sessions.")}
          </p>
        </div>
        {failed ? (
          <p className={styles.muted} role="alert">
            {t("Couldn’t read the inbox.")}
          </p>
        ) : sessions === null ? (
          <p className={styles.muted}>{t("Loading…")}</p>
        ) : waiting.length + failures.length + files.length === 0 ? (
          <p className={styles.muted}>{t("Nothing is waiting for you.")}</p>
        ) : (
          <>
            {group("Waiting for you", waiting)}
            {group("Failed", failures)}
            {group("New files", files)}
          </>
        )}
      </div>
    </div>
  );
}

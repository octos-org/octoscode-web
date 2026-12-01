import { useId, useMemo, useState } from "react";
import type { SessionOpened } from "@octos-org/octoscode-client/protocol";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  knownSessionKey,
  type KnownSessionRef,
} from "../session/known-session-registry.ts";
import type { WorkspaceCatalogState } from "../session/workspace-session-catalog.ts";
import styles from "./HistoryDialog.module.css";

export function SessionBranches({
  active,
  sessions,
  catalog,
  disabled,
  onSelect,
  sessionTitle,
}: {
  active: SessionOpened;
  sessions: readonly KnownSessionRef[];
  catalog?: WorkspaceCatalogState | undefined;
  disabled: boolean;
  sessionTitle: (row: KnownSessionRef) => string;
  onSelect: (key: string) => Promise<boolean>;
}) {
  const t = useUiText();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const family = useMemo(
    () => sessionFamily(active, sessions, catalog),
    [active, sessions, catalog],
  );
  if (family.length < 2) return null;
  const byId = new Map(family.map((row) => [row.sessionId, row]));
  const name = (row: KnownSessionRef) =>
    row.fork
      ? row.sessionId.split(/[:#]/).at(-1) || row.sessionId
      : sessionTitle(row);
  return (
    <>
      <button
        type="button"
        className={styles.branchTrigger}
        data-branches-trigger=""
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {t("Branches")}
      </button>
      {open && (
        <ModalSurface
          backdropClassName={styles.backdrop!}
          dialogClassName={styles.dialog!}
          labelledBy={titleId}
          closeOnBackdrop
          onEscape={() => setOpen(false)}
        >
          <header className={styles.header}>
            <h2 id={titleId}>{t("Session branches")}</h2>
            <CloseButton
              label={t("Close branches")}
              onClick={() => setOpen(false)}
            />
          </header>
          <p>{t("Visible branches in this workspace and profile.")}</p>
          <ul className={styles.branches}>
            {family.map((row) => {
              const current = row.sessionId === active.session_id;
              const label = name(row);
              const origin = row.fork;
              const parent = origin && byId.get(origin.parentSessionId);
              return (
                <li key={row.sessionId}>
                  <button
                    type="button"
                    aria-current={current ? "page" : undefined}
                    disabled={disabled || current}
                    onClick={async () => {
                      if (await onSelect(knownSessionKey(row))) setOpen(false);
                    }}
                  >
                    <strong>{label}</strong>
                    {current && <span>{t("Current session")}</span>}
                    {origin && parent && (
                      <small>
                        {t("From {parent}", {
                          parent: name(parent),
                        })}{" "}
                        ·{" "}
                        {origin.turn === null
                          ? t("{count} messages copied · turn unknown", {
                              count: origin.copiedMessages,
                            })
                          : origin.turn === 0
                            ? t("Before the first turn")
                            : t("After turn {turn}", { turn: origin.turn })}
                      </small>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </ModalSurface>
      )}
    </>
  );
}

function sessionFamily(
  active: SessionOpened,
  sessions: readonly KnownSessionRef[],
  catalog?: WorkspaceCatalogState,
): KnownSessionRef[] {
  const scoped = sessions.filter(
    (row) =>
      row.workspaceRoot === active.workspace_root &&
      row.profileId === active.active_profile_id,
  );
  const byId = new Map(scoped.map((row) => [row.sessionId, row]));
  // An authoritative listing can remove the last edge after a parent deletion
  // or ID reuse. Older servers still support this tab's confirmed fork receipts.
  if (catalog?.forkOriginsComplete) byId.clear();
  if (
    catalog?.status === "loaded" &&
    catalog.canonicalRoot === active.workspace_root
  ) {
    const rows = catalog.sessions.filter(
      (row) =>
        row.workspaceRoot === active.workspace_root &&
        row.profileId === active.active_profile_id,
    );
    const visible = new Set(rows.map((row) => row.sessionId));
    for (const row of rows) {
      const origin =
        row.fork && visible.has(row.fork.parentSessionId)
          ? row.fork
          : undefined;
      if (catalog.forkOriginsComplete || origin) {
        byId.set(row.sessionId, {
          sessionId: row.sessionId,
          profileId: row.profileId,
          workspaceRoot: row.workspaceRoot,
          lastOpenedAt: 0,
          ...(origin ? { fork: origin } : {}),
        });
      }
    }
  }
  const children = new Map<string, KnownSessionRef[]>();
  for (const row of byId.values()) {
    const parent = row.fork?.parentSessionId;
    if (!parent || !byId.has(parent)) continue;
    const siblings = children.get(parent);
    if (siblings) siblings.push(row);
    else children.set(parent, [row]);
  }
  let root = byId.get(active.session_id);
  if (!root || (!root.fork && !children.has(root.sessionId))) return [];
  const ancestors = new Set<string>();
  while (root.fork && byId.has(root.fork.parentSessionId)) {
    if (ancestors.has(root.sessionId)) return [];
    ancestors.add(root.sessionId);
    root = byId.get(root.fork.parentSessionId)!;
  }
  const family: KnownSessionRef[] = [root];
  for (const row of family) family.push(...(children.get(row.sessionId) ?? []));
  return family;
}

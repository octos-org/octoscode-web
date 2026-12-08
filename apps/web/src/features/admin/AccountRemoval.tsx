import { useEffect, useId, useRef, useState } from "react";
import {
  AdminRequestError,
  type AdminCommands,
  type AdminUser,
  type Invite,
  type PurgeResult,
} from "@octos-org/octoscode-client/admin";
import { formatApprovalBytes } from "../approval/approval-presentation.ts";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { adminNext } from "./admin-access.ts";
import styles from "./Admin.module.css";

export interface RemovalTarget {
  user: AdminUser;
  invite: Invite | undefined;
}

export function AccountRemoval({
  targets,
  commands,
  onClose,
}: {
  targets: RemovalTarget[];
  commands: AdminCommands;
  onClose: (submitted: boolean) => void;
}) {
  const t = useUiText();
  const title = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [removeInvites, setRemoveInvites] = useState(true);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [rows, setRows] = useState(() =>
    targets.map((target) => ({
      ...target,
      accountRemoved: false,
      inviteRemoved: false,
      freed: null as PurgeResult | null,
      error: "",
    })),
  );
  const hasInvites = targets.some((target) => target.invite);
  const finished = (row: (typeof rows)[number]) =>
    row.accountRemoved && (!row.invite || !removeInvites || row.inviteRemoved);

  async function submit() {
    setBusy(true);
    setSubmitted(true);
    // Reconcile an uncertain reply before issuing another DELETE. An account
    // or invitation recreated since confirmation requires a new selection.
    const next = rows.map((row) => ({ ...row }));
    try {
      const [users, invites] = await Promise.all([
        commands.users(),
        hasInvites && removeInvites ? commands.invites() : [],
      ]);
      const currentUsers = new Map(users.map((user) => [user.id, user]));
      const currentInvites = new Map(
        invites.map((invite) => [invite.email, invite]),
      );
      for (const row of next) {
        if (!active.current) return;
        if (finished(row)) continue;
        row.error = "";
        try {
          if (!row.accountRemoved) {
            const user = currentUsers.get(row.user.id);
            if (
              user &&
              (user.createdAt !== row.user.createdAt ||
                user.email !== row.user.email ||
                user.role !== row.user.role)
            ) {
              row.error = t("Account changed. Review it again.");
              continue;
            }
            // Purge removes the profile's data everywhere; an account without
            // a profile (404) is removed as an account only.
            if (user)
              row.freed = await commands.purgeMember(user.id).catch((error) => {
                if (error instanceof AdminRequestError && error.status === 404)
                  return commands.deleteUser(user.id).then(() => null);
                throw error;
              });
            row.accountRemoved = true;
          }
          if (
            active.current &&
            removeInvites &&
            row.invite &&
            !row.inviteRemoved
          ) {
            const invite = currentInvites.get(row.invite.email);
            if (invite && invite.createdAt !== row.invite.createdAt) {
              row.error = t("Invitation changed. Review it again.");
              continue;
            }
            if (invite) await commands.removeInvite(invite.email);
            row.inviteRemoved = true;
          }
        } catch (error) {
          row.error = adminNext(error, t);
        }
      }
    } catch (error) {
      for (const row of next)
        if (!finished(row)) row.error = adminNext(error, t);
    } finally {
      if (active.current) {
        setRows(next);
        setBusy(false);
      }
    }
  }
  function invitationStatus(row: (typeof rows)[number]) {
    if (!row.invite) return t("No invitation");
    if (!removeInvites) return t("Keep invitation");
    if (!submitted || busy) return t("Remove invitation");
    return row.inviteRemoved
      ? t("Invitation removed")
      : t("Invitation removal incomplete");
  }
  const close = () => {
    if (!busy) onClose(submitted);
  };
  return (
    <ModalSurface
      backdropClassName="review-backdrop"
      dialogClassName={styles.removalDialog!}
      labelledBy={title}
      initialFocusRef={cancel}
      busy={busy}
      onEscape={close}
    >
      <div className={styles.page}>
        <h2 id={title}>
          {submitted ? t("Deletion results") : t("Review account deletion")}
        </h2>
        {submitted && (
          <p role="status" className={styles.note}>
            {busy
              ? t("Deleting…")
              : t("{count} of {total} completed", {
                  count: rows.filter(finished).length,
                  total: rows.length,
                })}
          </p>
        )}
        {!submitted && (
          <p className={styles.note}>
            {t(
              "Deleting these accounts also deletes their profiles and stored data. This cannot be undone.",
            )}
          </p>
        )}
        {!submitted && hasInvites && (
          <label className={styles.inline}>
            <input
              type="checkbox"
              checked={removeInvites}
              onChange={(event) => setRemoveInvites(event.target.checked)}
            />
            {t("Also remove existing invitations")}
          </label>
        )}
        <ul className={styles.removalList} aria-label={t("Selected accounts")}>
          {rows.map((row) => (
            <li key={row.user.id}>
              <strong>{row.user.email}</strong>
              {submitted && !busy && (
                <span>
                  {row.accountRemoved
                    ? row.freed
                      ? t("Account removed: {files} files, {size} freed", {
                          files: row.freed.filesRemoved,
                          size: formatApprovalBytes(row.freed.bytesFreed),
                        })
                      : t("Account removed")
                    : t("Account removal incomplete")}
                </span>
              )}
              <span className={styles.muted}>{invitationStatus(row)}</span>
              {row.error && <span className={styles.warning}>{row.error}</span>}
            </li>
          ))}
        </ul>
        <div className={styles.actions}>
          <button type="button" ref={cancel} disabled={busy} onClick={close}>
            {submitted ? t("Close") : t("Cancel")}
          </button>
          {(!submitted || busy || rows.some((row) => !finished(row))) && (
            <button
              className={styles.danger}
              type="button"
              disabled={busy}
              onClick={() => void submit()}
            >
              {busy
                ? t("Deleting…")
                : submitted
                  ? t("Retry failed items")
                  : rows.length === 1
                    ? t("Delete account")
                    : t("Delete {count} accounts", { count: rows.length })}
            </button>
          )}
        </div>
      </div>
    </ModalSurface>
  );
}

import { useState } from "react";
import type {
  AdminAccess,
  AdminCommands,
  AdminUser,
  Invite,
  UserRole,
} from "@octos-org/octoscode-client/admin";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { adminNext, useAdminRead } from "./admin-access.ts";
import styles from "./Admin.module.css";

/** Accounts and invitations, from the former /admin/users page. */
export function AdminUsers({
  commands,
  access,
}: {
  commands: AdminCommands;
  access: AdminAccess;
}) {
  const t = useUiText();
  const { language } = usePreferences();
  const locale = language === "zh" ? "zh-CN" : "en-US";
  const [people, reload] = useAdminRead(async (signal) => {
    const [users, invites] = await Promise.all([
      commands.users(signal),
      commands.invites(signal),
    ]);
    return { users, invites };
  });
  const [query, setQuery] = useState("");
  const [error, setError] = useState<{ title: string; reason: unknown } | null>(
    null,
  );
  const date = (value: string | null) => {
    const parsed = value ? new Date(value) : null;
    return parsed && !Number.isNaN(parsed.getTime())
      ? parsed.toLocaleDateString(locale, { dateStyle: "medium" })
      : t("Never");
  };
  /** Runs one change, then reads the lists again; resolves to whether it worked. */
  const act = (title: string, run: () => Promise<unknown>) => {
    setError(null);
    return run().then(
      () => {
        reload();
        return true;
      },
      (reason: unknown) => {
        setError({ title, reason });
        reload();
        return false;
      },
    );
  };
  if (people.status !== "ready")
    return (
      <div className={styles.page}>
        <h2 className={styles.title}>{t("Users")}</h2>
        {people.status === "failed" ? (
          <ErrorNotice
            title={t("Couldn’t list the accounts on this server")}
            next={adminNext(people.error, t)}
            error={people.error}
            onRetry={reload}
          />
        ) : (
          <p className={styles.muted}>{t("Loading…")}</p>
        )}
      </div>
    );
  const words = query.trim().toLocaleLowerCase();
  const users = people.value.users
    .filter(
      (user) =>
        !words ||
        (user.email + " " + user.name).toLocaleLowerCase().includes(words),
    )
    .sort((a, b) => a.email.localeCompare(b.email));
  const invites = [...people.value.invites].sort((a, b) =>
    a.email.localeCompare(b.email),
  );
  return (
    <div className={styles.page}>
      <section data-settings-group="" data-setting="accounts">
        <div className={styles.heading}>
          <h2>{t("Accounts")}</h2>
          <button type="button" onClick={reload}>
            {t("Refresh")}
          </button>
        </div>
        <p className={styles.note}>
          {t(
            "Administrators can open these settings. Only the server's admin token can change a role.",
          )}
        </p>
        <input
          type="search"
          className={styles.search}
          aria-label={t("Search accounts")}
          placeholder={t("Search by email or name")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {error ? (
          <ErrorNotice
            title={error.title}
            next={adminNext(error.reason, t)}
            error={error.reason}
          />
        ) : null}
        <ul className={styles.rows} aria-label={t("Accounts")}>
          {users.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              self={user.id === access.userId}
              canChangeRole={access.adminToken}
              invited={invites.some((invite) => invite.email === user.email)}
              lastSignIn={date(user.lastLoginAt)}
              onRole={(role) =>
                act(t("The role was not changed"), () =>
                  commands.setRole(user.id, role),
                )
              }
              onDelete={(alsoInvite) =>
                act(t("The account was not deleted"), async () => {
                  await commands.deleteUser(user.id);
                  if (alsoInvite) await commands.removeInvite(user.email);
                })
              }
            />
          ))}
        </ul>
        {users.length === 0 ? (
          <p className={styles.muted}>{t("No account matches.")}</p>
        ) : null}
      </section>
      <section data-settings-group="" data-setting="invitations">
        <h2>{t("Invitations")}</h2>
        <p className={styles.note}>
          {t(
            "An invited email address can sign in with a code sent by email and gets its own account the first time.",
          )}
        </p>
        <InviteForm
          onInvite={(email, note) =>
            act(t("The invitation was not added"), () =>
              commands.invite(email, note),
            )
          }
        />
        <ul className={styles.rows} aria-label={t("Invitations")}>
          {invites.map((invite) => (
            <InviteRow
              key={invite.email}
              invite={invite}
              invitedOn={date(invite.createdAt)}
              onRemove={() =>
                act(t("The invitation was not removed"), () =>
                  commands.removeInvite(invite.email),
                )
              }
            />
          ))}
        </ul>
        {invites.length === 0 ? (
          <p className={styles.muted}>{t("No one is invited yet.")}</p>
        ) : null}
      </section>
    </div>
  );
}

function UserRow({
  user,
  self,
  canChangeRole,
  invited,
  lastSignIn,
  onRole,
  onDelete,
}: {
  user: AdminUser;
  self: boolean;
  canChangeRole: boolean;
  invited: boolean;
  lastSignIn: string;
  onRole: (role: UserRole) => Promise<unknown>;
  onDelete: (alsoInvite: boolean) => Promise<unknown>;
}) {
  const t = useUiText();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [alsoInvite, setAlsoInvite] = useState(true);
  const run = (work: Promise<unknown>) => {
    setBusy(true);
    void work.finally(() => setBusy(false));
  };
  return (
    <li className={styles.row} aria-busy={busy}>
      <div className={styles.rowMain}>
        <strong>{user.name || user.email}</strong>
        <span className={styles.muted}>
          {user.email} · {t("last signed in: {date}", { date: lastSignIn })}
          {self ? " · " + t("you") : ""}
        </span>
      </div>
      <div className={styles.rowActions}>
        <label className={styles.compactField}>
          <span className="sr-only">
            {t("Role of {email}", { email: user.email })}
          </span>
          <select
            value={user.role}
            disabled={busy || self || !canChangeRole}
            title={
              canChangeRole
                ? undefined
                : t("Only the server's admin token can change a role.")
            }
            onChange={(event) => run(onRole(event.target.value as UserRole))}
          >
            <option value="user">{t("User")}</option>
            <option value="admin">{t("Administrator")}</option>
          </select>
        </label>
        {self ? null : (
          <button
            type="button"
            disabled={busy}
            aria-expanded={confirming}
            onClick={() => setConfirming((value) => !value)}
          >
            {t("Delete…")}
          </button>
        )}
      </div>
      {confirming ? (
        <div
          className={styles.confirm}
          role="group"
          aria-label={t("Delete account")}
        >
          <p>
            {t(
              "Delete {email}? Their profile on this server and what it holds are deleted too. This can't be undone.",
              { email: user.email },
            )}
          </p>
          {invited ? (
            <label className={styles.inline}>
              <input
                type="checkbox"
                checked={alsoInvite}
                onChange={(event) => setAlsoInvite(event.target.checked)}
              />
              {t("Also remove their invitation, so they can't sign in again")}
            </label>
          ) : null}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.danger}
              disabled={busy}
              onClick={() => run(onDelete(invited && alsoInvite))}
            >
              {t("Delete account")}
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              {t("Cancel")}
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function InviteForm({
  onInvite,
}: {
  onInvite: (email: string, note: string) => Promise<boolean>;
}) {
  const t = useUiText();
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={styles.fieldRow}
      onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
        void onInvite(email.trim(), note.trim()).then((done) => {
          setBusy(false);
          if (!done) return;
          setEmail("");
          setNote("");
        });
      }}
    >
      <label className={styles.grow}>
        {t("Email address")}
        <input
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label className={styles.grow}>
        {t("Note (optional)")}
        <input
          value={note}
          maxLength={200}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <div className={styles.actions}>
        <button type="submit" disabled={busy || !email.trim()}>
          {t("Invite")}
        </button>
      </div>
    </form>
  );
}

function InviteRow({
  invite,
  invitedOn,
  onRemove,
}: {
  invite: Invite;
  invitedOn: string;
  onRemove: () => Promise<unknown>;
}) {
  const t = useUiText();
  const [busy, setBusy] = useState(false);
  return (
    <li className={styles.row}>
      <div className={styles.rowMain}>
        <strong>{invite.email}</strong>
        <span className={styles.muted}>
          {invite.registered ? t("has an account") : t("has not signed in yet")}{" "}
          · {t("invited {date}", { date: invitedOn })}
          {invite.note ? " · " + invite.note : ""}
        </span>
      </div>
      <div className={styles.rowActions}>
        <button
          type="button"
          disabled={busy}
          aria-label={t("Remove the invitation for {email}", {
            email: invite.email,
          })}
          onClick={() => {
            setBusy(true);
            void onRemove().finally(() => setBusy(false));
          }}
        >
          {t("Remove")}
        </button>
      </div>
    </li>
  );
}

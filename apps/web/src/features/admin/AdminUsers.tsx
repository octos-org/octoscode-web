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
import { AccountRemoval, type RemovalTarget } from "./AccountRemoval.tsx";
import { copyText } from "../team/TeamManagementSettings.tsx";
import styles from "./Admin.module.css";

/** Accounts and invitations, from the former /admin/users page. */
export function AdminUsers({
  commands,
  access,
  onMakeTeamOwner,
}: {
  commands: AdminCommands;
  access: AdminAccess;
  /** Present when the server runs team workspaces. */
  onMakeTeamOwner?: ((userId: string) => Promise<unknown>) | undefined;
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
  const [roleFilter, setRoleFilter] = useState<UserRole | "all">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [removal, setRemoval] = useState<RemovalTarget[] | null>(null);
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
        (roleFilter === "all" || user.role === roleFilter) &&
        (user.email + " " + user.name).toLocaleLowerCase().includes(words),
    )
    .sort((a, b) => a.email.localeCompare(b.email));
  const invites = [...people.value.invites].sort((a, b) =>
    a.email.localeCompare(b.email),
  );
  const selectable = users.filter((user) => user.id !== access.userId);
  const chosen = selectable.filter((user) => selected.has(user.id));
  const byEmail = new Map(invites.map((invite) => [invite.email, invite]));
  const review = (accounts: AdminUser[]) =>
    setRemoval(
      accounts.map((user) => ({ user, invite: byEmail.get(user.email) })),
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
        <div className={styles.filters}>
          <label>
            {t("Search accounts")}
            <input
              type="search"
              placeholder={t("Search by email or name")}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelected(new Set());
              }}
            />
          </label>
          <label>
            {t("Filter by role")}
            <select
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value as UserRole | "all");
                setSelected(new Set());
              }}
            >
              <option value="all">{t("All roles")}</option>
              <option value="user">{t("User")}</option>
              <option value="admin">{t("Administrator")}</option>
            </select>
          </label>
        </div>
        {selectable.length > 0 && (
          <div className={styles.actions}>
            <label className={styles.inline}>
              <input
                type="checkbox"
                checked={chosen.length === selectable.length}
                ref={(node) => {
                  if (node)
                    node.indeterminate =
                      chosen.length > 0 && chosen.length < selectable.length;
                }}
                onChange={(event) =>
                  setSelected(
                    new Set(
                      event.target.checked ? selectable.map((u) => u.id) : [],
                    ),
                  )
                }
              />
              {t("Select all matching accounts")}
            </label>
            <button
              type="button"
              disabled={!chosen.length}
              onClick={() => review(chosen)}
            >
              {t("Delete selected ({count})…", { count: chosen.length })}
            </button>
          </div>
        )}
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
              selected={selected.has(user.id)}
              onSelect={(checked) =>
                setSelected((previous) => {
                  const next = new Set(previous);
                  if (checked) next.add(user.id);
                  else next.delete(user.id);
                  return next;
                })
              }
              lastSignIn={date(user.lastLoginAt)}
              onRole={(role) =>
                act(t("The role was not changed"), () =>
                  commands.setRole(user.id, role),
                )
              }
              onDelete={() => review([user])}
              onLoginLink={() =>
                act(t("No login link was created"), async () => {
                  const login = new URL(window.location.origin);
                  login.pathname = window.location.pathname;
                  login.searchParams.set(
                    "login",
                    await commands.loginLink(user.id),
                  );
                  await copyText(
                    login.href,
                    t("Copy this one-time login link"),
                  );
                })
              }
              onExport={() =>
                act(t("The member's data was not exported"), async () => {
                  const bundle = await commands.exportMember(user.id);
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(
                    new Blob([JSON.stringify(bundle, null, 2)], {
                      type: "application/json",
                    }),
                  );
                  link.download = `octos-member-${user.id}-export.json`;
                  link.click();
                  URL.revokeObjectURL(link.href);
                })
              }
              {...(onMakeTeamOwner
                ? {
                    onMakeTeamOwner: () =>
                      act(t("The team owner was not set"), () =>
                        onMakeTeamOwner(user.id),
                      ),
                  }
                : {})}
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
      {removal && (
        <AccountRemoval
          targets={removal}
          commands={commands}
          onClose={(submitted) => {
            setRemoval(null);
            if (submitted) {
              setSelected(new Set());
              reload();
            }
          }}
        />
      )}
    </div>
  );
}

function UserRow({
  user,
  self,
  canChangeRole,
  selected,
  onSelect,
  lastSignIn,
  onRole,
  onDelete,
  onLoginLink,
  onExport,
  onMakeTeamOwner,
}: {
  user: AdminUser;
  self: boolean;
  canChangeRole: boolean;
  selected: boolean;
  onSelect: (checked: boolean) => void;
  lastSignIn: string;
  onRole: (role: UserRole) => Promise<unknown>;
  onDelete: () => void;
  onLoginLink: () => Promise<unknown>;
  onExport: () => Promise<unknown>;
  onMakeTeamOwner?: () => Promise<boolean>;
}) {
  const t = useUiText();
  const [busy, setBusy] = useState(false);
  const [madeOwner, setMadeOwner] = useState(false);
  const run = (work: Promise<unknown>) => {
    setBusy(true);
    void work.finally(() => setBusy(false));
  };
  return (
    <li className={styles.row} aria-busy={busy}>
      {!self && (
        <input
          type="checkbox"
          aria-label={t("Select {email}", { email: user.email })}
          checked={selected}
          disabled={busy}
          onChange={(event) => onSelect(event.target.checked)}
        />
      )}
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
        {madeOwner ? (
          <span className={styles.muted}>{t("Team owner")}</span>
        ) : onMakeTeamOwner ? (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(onMakeTeamOwner().then((done) => setMadeOwner(done)))
            }
          >
            {t("Make team owner")}
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          title={t("A one-time link that signs this person in, valid 24 hours")}
          onClick={() => run(onLoginLink())}
        >
          {t("Copy login link")}
        </button>
        <button
          type="button"
          disabled={busy}
          aria-label={t("Export the data of {email}", { email: user.email })}
          onClick={() => run(onExport())}
        >
          {t("Export data")}
        </button>
        {self ? null : (
          <button type="button" disabled={busy} onClick={onDelete}>
            {t("Delete…")}
          </button>
        )}
      </div>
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

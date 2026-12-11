import { useState } from "react";
import type {
  AdminAccess,
  AdminCommands,
  AdminUser,
  UserRole,
} from "@octos-org/octoscode-client/admin";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { adminNext, useAdminRead } from "./admin-access.ts";
import { copyText } from "../team/TeamManagementSettings.tsx";
import styles from "./Admin.module.css";

/** Minimal user accounts management and one-time login links. */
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
  const [people, reload] = useAdminRead(async (signal) =>
    commands.users(signal),
  );
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "all">("all");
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
  const users = people.value
    .filter(
      (user) =>
        (roleFilter === "all" || user.role === roleFilter) &&
        (user.email + " " + user.name).toLocaleLowerCase().includes(words),
    )
    .sort((a, b) => a.email.localeCompare(b.email));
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
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label>
            {t("Filter by role")}
            <select
              value={roleFilter}
              onChange={(event) =>
                setRoleFilter(event.target.value as UserRole | "all")
              }
            >
              <option value="all">{t("All roles")}</option>
              <option value="user">{t("User")}</option>
              <option value="admin">{t("Administrator")}</option>
            </select>
          </label>
        </div>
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
              lastSignIn={date(user.lastLoginAt)}
              onRole={(role) =>
                act(t("The role was not changed"), () =>
                  commands.setRole(user.id, role),
                )
              }
              onDelete={() => {
                if (
                  window.confirm(t("Delete {email}?", { email: user.email }))
                ) {
                  void act(t("The account was not deleted"), () =>
                    commands.deleteUser(user.id),
                  );
                }
              }}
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
    </div>
  );
}

function UserRow({
  user,
  self,
  canChangeRole,
  lastSignIn,
  onRole,
  onDelete,
  onLoginLink,
  onMakeTeamOwner,
}: {
  user: AdminUser;
  self: boolean;
  canChangeRole: boolean;
  lastSignIn: string;
  onRole: (role: UserRole) => Promise<unknown>;
  onDelete: () => void;
  onLoginLink: () => Promise<unknown>;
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
        {self ? null : (
          <button type="button" disabled={busy} onClick={onDelete}>
            {t("Delete…")}
          </button>
        )}
      </div>
    </li>
  );
}

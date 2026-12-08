import { useState } from "react";
import {
  AdminRequestError,
  type ActivityQuery,
  type AdminCommands,
  type AuditQuery,
} from "@octos-org/octoscode-client/admin";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { adminNext, useAdminRead } from "./admin-access.ts";
import styles from "./Admin.module.css";

const PAGE = 50;

// A day in the person's own time zone, as the server's RFC 3339 bounds.
function bound(day: FormDataEntryValue | null, end: boolean) {
  if (typeof day !== "string" || !day) return undefined;
  const at = new Date(day + (end ? "T23:59:59.999" : "T00:00:00"));
  return Number.isNaN(at.getTime()) ? undefined : at.toISOString();
}

function when(timestamp: string, locale: string) {
  const at = new Date(timestamp);
  return Number.isNaN(at.getTime())
    ? timestamp
    : at.toLocaleString(locale, { dateStyle: "medium", timeStyle: "medium" });
}

/** The server's record of administrative changes (former /admin/audit). */
export function AdminAudit({ commands }: { commands: AdminCommands }) {
  const t = useUiText();
  const { language } = usePreferences();
  const locale = language === "zh" ? "zh-CN" : "en-US";
  const [query, setQuery] = useState<AuditQuery>({ limit: PAGE, offset: 0 });
  const [page, reload] = useAdminRead(
    (signal) => commands.audit(query, signal),
    JSON.stringify(query),
  );
  const ask = setQuery;
  const shown =
    page.status === "ready" && page.value.entries.length
      ? {
          from: page.value.offset + 1,
          to: page.value.offset + page.value.entries.length,
        }
      : null;
  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <h2>{t("Audit log")}</h2>
        <button type="button" onClick={reload}>
          {t("Refresh")}
        </button>
      </div>
      <p className={styles.note}>
        {t(
          "Changes made through the server's administration: invitations, deleted accounts, profiles and other server settings.",
        )}
      </p>
      <form
        className={styles.filters}
        aria-label={t("Filter the audit log")}
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const word = (name: string) => String(fields.get(name) ?? "").trim();
          const from = bound(fields.get("from"), false);
          const to = bound(fields.get("to"), true);
          ask({
            limit: PAGE,
            offset: 0,
            ...(word("actor") ? { actor: word("actor") } : {}),
            ...(word("action") ? { action: word("action") } : {}),
            ...(from ? { from } : {}),
            ...(to ? { to } : {}),
          });
        }}
        onReset={() => ask({ limit: PAGE, offset: 0 })}
      >
        <label>
          {t("By")}
          <input name="actor" placeholder={t("e.g. admin-token")} />
        </label>
        <label>
          {t("Action")}
          <input name="action" placeholder={t("e.g. user.delete")} />
        </label>
        <label>
          {t("From")}
          <input name="from" type="date" />
        </label>
        <label>
          {t("To")}
          <input name="to" type="date" />
        </label>
        <div className={styles.actions}>
          <button type="submit">{t("Filter")}</button>
          <button type="reset">{t("Clear")}</button>
        </div>
      </form>
      {page.status === "failed" ? (
        <ErrorNotice
          title={t("Couldn’t read the audit log")}
          next={adminNext(page.error, t)}
          error={page.error}
          onRetry={reload}
        />
      ) : page.status === "loading" ? (
        <p className={styles.muted}>{t("Loading…")}</p>
      ) : page.value.entries.length === 0 ? (
        <p className={styles.muted}>
          {query.actor || query.action || query.from || query.to
            ? t("Nothing recorded matches these filters.")
            : t("Nothing recorded yet.")}
        </p>
      ) : (
        <ol className={styles.rows} aria-label={t("Audit entries")}>
          {page.value.entries.map((entry) => {
            return (
              <li key={entry.id} className={styles.row}>
                <div className={styles.rowMain}>
                  <strong>
                    <code>{entry.action}</code> · {entry.targetId}
                  </strong>
                  <span className={styles.muted}>
                    {t("by {actor}", { actor: entry.actor })} ·{" "}
                    <time dateTime={entry.timestamp}>
                      {when(entry.timestamp, locale)}
                    </time>
                  </span>
                </div>
                {entry.before !== null || entry.after !== null ? (
                  <details className={styles.details}>
                    <summary>{t("Before and after")}</summary>
                    {entry.before !== null ? (
                      <>
                        <p>{t("Before")}</p>
                        <pre>{JSON.stringify(entry.before, null, 2)}</pre>
                      </>
                    ) : null}
                    {entry.after !== null ? (
                      <>
                        <p>{t("After")}</p>
                        <pre>{JSON.stringify(entry.after, null, 2)}</pre>
                      </>
                    ) : null}
                  </details>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
      {page.status === "ready" && page.value.total > PAGE ? (
        <nav className={styles.pager} aria-label={t("Audit pages")}>
          <button
            type="button"
            disabled={query.offset === 0}
            onClick={() =>
              ask({ ...query, offset: Math.max(0, query.offset - PAGE) })
            }
          >
            {t("Newer")}
          </button>
          <span role="status">
            {shown
              ? t("{from}–{to} of {total}", {
                  ...shown,
                  total: page.value.total,
                })
              : ""}
          </span>
          <button
            type="button"
            disabled={query.offset + PAGE >= page.value.total}
            onClick={() => ask({ ...query, offset: query.offset + PAGE })}
          >
            {t("Older")}
          </button>
        </nav>
      ) : null}
      <AdminActivity commands={commands} locale={locale} />
    </div>
  );
}

/** Tool calls by member, tool and visited site (`/api/admin/audit/activity`). */
function AdminActivity({
  commands,
  locale,
}: {
  commands: AdminCommands;
  locale: string;
}) {
  const t = useUiText();
  const [query, setQuery] = useState<ActivityQuery>({ limit: PAGE, offset: 0 });
  const [page, reload] = useAdminRead(
    (signal) => commands.activity(query, signal),
    JSON.stringify(query),
  );
  // Shown once the server answers: one without the activity query (404)
  // shows nothing here.
  if (
    page.status === "loading" ||
    (page.status === "failed" &&
      page.error instanceof AdminRequestError &&
      page.error.kind === "unsupported")
  )
    return null;
  const facets = page.status === "ready" ? page.value.facets : null;
  const choice = (name: "member" | "tool" | "site", label: string) => (
    <label>
      {label}
      <select name={name} defaultValue={query[name] ?? ""}>
        <option value="">{t("All")}</option>
        {(facets?.[`${name}s`] ?? []).map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <section data-settings-group="" data-setting="activity">
      <div className={styles.heading}>
        <h2>{t("Activity")}</h2>
        <button type="button" onClick={reload}>
          {t("Refresh")}
        </button>
      </div>
      <p className={styles.note}>
        {t("Tools members ran in their sessions, and the sites they visited.")}
      </p>
      <form
        key={JSON.stringify(facets)}
        className={styles.filters}
        aria-label={t("Filter the activity")}
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const word = (name: string) => String(fields.get(name) ?? "").trim();
          const from = bound(fields.get("from"), false);
          const to = bound(fields.get("to"), true);
          setQuery({
            limit: PAGE,
            offset: 0,
            ...(word("member") ? { member: word("member") } : {}),
            ...(word("tool") ? { tool: word("tool") } : {}),
            ...(word("site") ? { site: word("site") } : {}),
            ...(from ? { from } : {}),
            ...(to ? { to } : {}),
          });
        }}
        onReset={() => setQuery({ limit: PAGE, offset: 0 })}
      >
        {choice("member", t("Member"))}
        {choice("tool", t("Tool"))}
        {choice("site", t("Site"))}
        <label>
          {t("From")}
          <input name="from" type="date" />
        </label>
        <label>
          {t("To")}
          <input name="to" type="date" />
        </label>
        <div className={styles.actions}>
          <button type="submit">{t("Filter")}</button>
          <button type="reset">{t("Clear")}</button>
        </div>
      </form>
      {page.status === "failed" ? (
        <ErrorNotice
          title={t("Couldn’t read the activity")}
          next={adminNext(page.error, t)}
          error={page.error}
          onRetry={reload}
        />
      ) : page.value.entries.length === 0 ? (
        <p className={styles.muted}>
          {t("Nothing recorded matches these filters.")}
        </p>
      ) : (
        <ol className={styles.rows} aria-label={t("Activity entries")}>
          {page.value.entries.map((entry, index) => (
            <li key={`${entry.timestamp}:${index}`} className={styles.row}>
              <div className={styles.rowMain}>
                <strong>
                  <code>{entry.tool}</code> · {entry.member}
                  {entry.sites.length ? ` · ${entry.sites.join(", ")}` : ""}
                </strong>
                <span className={styles.muted}>
                  <time dateTime={entry.timestamp}>
                    {when(entry.timestamp, locale)}
                  </time>
                  {entry.sessionId ? ` · ${entry.sessionId}` : ""}
                </span>
                {entry.summary ? <span>{entry.summary}</span> : null}
              </div>
            </li>
          ))}
        </ol>
      )}
      {page.status === "ready" && page.value.total > PAGE ? (
        <nav className={styles.pager} aria-label={t("Activity pages")}>
          <button
            type="button"
            disabled={query.offset === 0}
            onClick={() =>
              setQuery({ ...query, offset: Math.max(0, query.offset - PAGE) })
            }
          >
            {t("Newer")}
          </button>
          <span role="status">
            {t("{from}–{to} of {total}", {
              from: page.value.offset + 1,
              to: page.value.offset + page.value.entries.length,
              total: page.value.total,
            })}
          </span>
          <button
            type="button"
            disabled={query.offset + PAGE >= page.value.total}
            onClick={() => setQuery({ ...query, offset: query.offset + PAGE })}
          >
            {t("Older")}
          </button>
        </nav>
      ) : null}
    </section>
  );
}

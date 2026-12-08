import { useCallback, useEffect, useState } from "react";
import type {
  TeamAuditPage,
  TeamAuditQuery,
  TeamManagementCommands,
} from "@octos-org/octoscode-client/team-management";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./TeamManagementSettings.module.css";

const PAGE_SIZE = 20;
const ACTIONS = [
  "owner.set",
  "ownership.transfer.create",
  "ownership.transfer.accept",
  "ownership.transfer.cancel",
  "workspace.create",
  "invitation.create",
  "invitation.accept",
  "invitation.revoke",
  "invitation.resend",
  "member.seat.set",
  "member.remove",
  "account.delete.revoke",
  "file.read",
  "file.write",
  "preview.sign",
  "file.preview",
  "file.download",
  "workspace.read",
  "workspace.write",
  "workspace.run",
  "workspace.approve",
  "workspace.schedule",
  "spend.limits.set",
  "spend.override.request",
  "spend.override.approve",
  "spend.override.deny",
  "audit.list",
] as const;

export function TeamAuditSection({
  commands,
  workspaces,
  refreshKey = 0,
}: {
  commands: TeamManagementCommands;
  workspaces: { id: string; label: string }[];
  refreshKey?: number;
}) {
  const t = useUiText();
  const [actor, setActor] = useState("");
  const [action, setAction] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [outcome, setOutcome] = useState<"" | "allowed" | "denied">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [applied, setApplied] = useState<TeamAuditQuery>({
    limit: PAGE_SIZE,
    offset: 0,
  });
  const [page, setPage] = useState<TeamAuditPage>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async (query: TeamAuditQuery) => {
      setLoading(true);
      setError("");
      try {
        setPage(await commands.listAudit(query));
      } catch {
        setError("Could not load the team audit log.");
      } finally {
        setLoading(false);
      }
    },
    [commands],
  );

  useEffect(() => {
    void load(applied);
  }, [load, applied, refreshKey]);

  const wsName = (id?: string) =>
    id ? (workspaces.find((w) => w.id === id)?.label ?? id) : "";
  const currentPage = Math.floor((applied.offset ?? 0) / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil((page?.total ?? 0) / PAGE_SIZE));

  function applyFilters() {
    setApplied({
      actor,
      action,
      workspace_id: workspaceId,
      outcome,
      from,
      to,
      limit: PAGE_SIZE,
      offset: 0,
    });
  }

  function resetFilters() {
    setActor("");
    setAction("");
    setWorkspaceId("");
    setOutcome("");
    setFrom("");
    setTo("");
    setApplied({ limit: PAGE_SIZE, offset: 0 });
  }

  function stepPage(delta: number) {
    const nextOffset = Math.max(0, (applied.offset ?? 0) + delta * PAGE_SIZE);
    setApplied((prev) => ({ ...prev, offset: nextOffset }));
  }

  return (
    <section className={styles.list} aria-label={t("Team audit")}>
      <div className={styles.row}>
        <h3>{t("Team audit")}</h3>
        <button
          type="button"
          className="button button-sm"
          disabled={loading}
          onClick={() => void load(applied)}
        >
          {t("Refresh")}
        </button>
      </div>
      <p>
        {t(
          "Privilege changes, workspace access, and denied attempts for this team. No tokens or file contents are stored.",
        )}
      </p>
      {page && (
        <p>
          {t("Retention: {days} days · Total: {total}", {
            days: page.retention_days,
            total: page.total,
          })}
        </p>
      )}
      <div className={styles.card}>
        <div className={styles.auditFilters}>
          <label>
            {t("Actor")}
            <input
              type="text"
              value={actor}
              placeholder={t("User or member ID")}
              onChange={(e) => setActor(e.target.value)}
            />
          </label>
          <label>
            {t("Action")}
            <select value={action} onChange={(e) => setAction(e.target.value)}>
              <option value="">{t("All actions")}</option>
              {ACTIONS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Workspace")}
            <select
              value={workspaceId}
              onChange={(e) => setWorkspaceId(e.target.value)}
            >
              <option value="">{t("All workspaces")}</option>
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Outcome")}
            <select
              value={outcome}
              onChange={(e) =>
                setOutcome(e.target.value as "" | "allowed" | "denied")
              }
            >
              <option value="">{t("All outcomes")}</option>
              <option value="allowed">{t("Allowed")}</option>
              <option value="denied">{t("Denied")}</option>
            </select>
          </label>
          <label>
            {t("From date")}
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            {t("To date")}
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className="button button-primary"
            disabled={loading}
            onClick={applyFilters}
          >
            {t("Apply filters")}
          </button>
          <button
            type="button"
            className="button"
            disabled={loading}
            onClick={resetFilters}
          >
            {t("Reset")}
          </button>
        </div>
      </div>
      {error && <p role="alert">{t(error)}</p>}
      {loading && !page ? (
        <p role="status">{t("Loading audit log…")}</p>
      ) : !page || page.entries.length === 0 ? (
        <p>{t("No audit events match the current filters.")}</p>
      ) : (
        <>
          <ul>
            {page.entries.map((entry) => (
              <li key={entry.id}>
                <div className={styles.row}>
                  <strong>{entry.action}</strong>
                  <span
                    className={
                      entry.outcome === "denied"
                        ? styles.outcomeDenied
                        : styles.outcomeAllowed
                    }
                  >
                    {entry.outcome === "denied" ? t("Denied") : t("Allowed")}
                  </span>
                </div>
                <p>
                  {entry.actor_user_id}
                  {entry.workspace_id ? ` · ${wsName(entry.workspace_id)}` : ""}
                  {entry.target_id ? ` · ${entry.target_id}` : ""}
                </p>
                {entry.reason_kind && (
                  <p>{t("Reason: {reason}", { reason: entry.reason_kind })}</p>
                )}
                <p className={styles.auditMeta}>
                  {new Date(entry.timestamp).toLocaleString(
                    document.documentElement.lang || undefined,
                    { dateStyle: "medium", timeStyle: "medium" },
                  )}{" "}
                  · {entry.correlation_id}
                </p>
              </li>
            ))}
          </ul>
          <div className={styles.row}>
            <span>
              {t("Page {page} of {pages}", {
                page: currentPage,
                pages: totalPages,
              })}
            </span>
            <div className={styles.actions}>
              <button
                type="button"
                className="button button-sm"
                disabled={loading || currentPage <= 1}
                onClick={() => stepPage(-1)}
              >
                {t("Previous")}
              </button>
              <button
                type="button"
                className="button button-sm"
                disabled={loading || currentPage >= totalPages}
                onClick={() => stepPage(1)}
              >
                {t("Next")}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

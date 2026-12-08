import { useCallback, useEffect, useState } from "react";
import {
  teamSpendErrorKind,
  type TeamSpendCommands,
  type TeamSpendLimitsView,
  type TeamSpendOverride,
  type TeamSpendPolicy,
  type TeamSpendTarget,
  type TeamUsageSummary,
} from "@octos-org/octoscode-client/team-spend";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./TeamManagementSettings.module.css";

function formatUsd(microusd: number): string {
  return `$${(microusd / 1_000_000).toFixed(4)}`;
}

function parseUsdInput(raw: string): number | null | "invalid" {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return "invalid";
  const micro = Math.round(num * 1_000_000);
  if (!Number.isSafeInteger(micro) || micro < 0) return "invalid";
  return micro;
}

function microToInput(value: number | null | undefined): string {
  return value === null || value === undefined
    ? ""
    : String(Number((value / 1_000_000).toFixed(6)));
}

export function TeamSpendSection({
  commands,
  onChanged,
  refreshKey = 0,
}: {
  commands: TeamSpendCommands;
  onChanged?: () => void;
  refreshKey?: number;
}) {
  const t = useUiText();
  const [limits, setLimits] = useState<TeamSpendLimitsView>();
  const [usage, setUsage] = useState<TeamUsageSummary>();
  const [overrides, setOverrides] = useState<TeamSpendOverride[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [drafts, setDrafts] = useState<
    Record<string, { daily: string; session: string }>
  >({});
  const [capDrafts, setCapDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [lim, usg, ovr] = await Promise.all([
        commands.getLimits(),
        commands.getUsage(),
        commands.listOverrides("pending"),
      ]);
      setLimits(lim);
      setUsage(usg);
      setOverrides(ovr);
      const nextDrafts: Record<string, { daily: string; session: string }> = {};
      if (lim.team) {
        nextDrafts["team"] = {
          daily: microToInput(lim.team.daily_microusd),
          session: "",
        };
      }
      for (const m of lim.members) {
        if (m.target.kind === "member") {
          nextDrafts[`member:${m.target.membership_id}`] = {
            daily: microToInput(m.daily_microusd),
            session: microToInput(m.per_session_microusd),
          };
        }
      }
      setDrafts(nextDrafts);
      const nextCaps: Record<string, string> = {};
      for (const o of ovr) {
        nextCaps[o.override_id] =
          o.estimated_max_microusd !== null
            ? microToInput(o.estimated_max_microusd)
            : "";
      }
      setCapDrafts(nextCaps);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Could not load team spend."),
      );
    } finally {
      setLoading(false);
    }
  }, [commands, t]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function savePolicy(policy: TeamSpendPolicy, key: string) {
    const draft = drafts[key] ?? { daily: "", session: "" };
    const daily = parseUsdInput(draft.daily);
    const session =
      policy.target.kind === "member" ? parseUsdInput(draft.session) : null;
    if (daily === "invalid" || session === "invalid") {
      setError(t("Enter non-negative USD limits or leave blank for no cap."));
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await commands.setLimits({
        target: policy.target as TeamSpendTarget,
        expected_revision: policy.revision,
        daily_microusd: daily,
        ...(policy.target.kind === "member"
          ? { per_session_microusd: session }
          : {}),
      });
      setNotice(t("Spend limits saved."));
      onChanged?.();
      await load();
    } catch (err) {
      const kind = teamSpendErrorKind(err);
      if (kind === "team_revision_conflict") {
        setError(
          t("Spend policy changed elsewhere; reloaded the latest values."),
        );
        await load();
      } else {
        setError(
          err instanceof Error
            ? err.message
            : t("Could not save spend limits."),
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function decideOverride(
    override: TeamSpendOverride,
    decision: "approve" | "deny",
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      let approved_max_microusd: number | undefined;
      if (decision === "approve") {
        const parsed = parseUsdInput(capDrafts[override.override_id] ?? "");
        if (parsed === null || parsed === "invalid") {
          setError(
            t("Enter a valid maximum USD cap to approve this override."),
          );
          setBusy(false);
          return;
        }
        approved_max_microusd = parsed;
      }
      await commands.respondOverride({
        override_id: override.override_id,
        decision,
        ...(approved_max_microusd !== undefined
          ? { approved_max_microusd }
          : {}),
      });
      setNotice(
        decision === "approve"
          ? t("Bounded spend override approved.")
          : t("Spend override denied."),
      );
      onChanged?.();
      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Could not resolve spend override."),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={styles.section}
      aria-labelledby="team-spend-heading"
      data-testid="team-spend-section"
    >
      <div className={styles.header}>
        <h3 id="team-spend-heading">{t("Team spend & caps")}</h3>
        <button
          type="button"
          className="button button-sm"
          disabled={loading || busy}
          onClick={() => void load()}
        >
          {t("Refresh")}
        </button>
      </div>
      {notice ? <p role="status">{notice}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {loading ? (
        <p role="status">{t("Loading team spend…")}</p>
      ) : (
        <>
          {limits?.team ? (
            <div className={styles.grant} data-testid="team-daily-cap-row">
              <p>
                <strong>{t("Team daily cap (UTC)")}</strong>{" "}
                {limits.team.daily_balance
                  ? t("Today: {charged} charged · {reserved} reserved", {
                      charged: formatUsd(
                        limits.team.daily_balance.charged_microusd,
                      ),
                      reserved: formatUsd(
                        limits.team.daily_balance.reserved_microusd,
                      ),
                    })
                  : null}
              </p>
              <div className={styles.actions}>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={t("Team daily cap (USD)")}
                  placeholder={t("No cap")}
                  value={drafts["team"]?.daily ?? ""}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      team: { daily: e.target.value, session: "" },
                    }))
                  }
                />
                <button
                  type="button"
                  className="button button-sm"
                  disabled={busy}
                  onClick={() => void savePolicy(limits.team!, "team")}
                >
                  {t("Save")}
                </button>
              </div>
            </div>
          ) : null}

          {limits && limits.members.length > 0 ? (
            <>
              <h4>{t("Member spend caps")}</h4>
              <ul className={styles.list}>
                {limits.members.map((m) => {
                  const key =
                    m.target.kind === "member"
                      ? `member:${m.target.membership_id}`
                      : "member";
                  const draft = drafts[key] ?? { daily: "", session: "" };
                  return (
                    <li className={styles.row} key={key}>
                      <div className={styles.meta}>
                        <strong>
                          {m.member_email ?? m.member_user_id ?? key}
                        </strong>
                        {m.daily_balance ? (
                          <span>
                            {t(
                              "Today: {charged} charged · {reserved} reserved",
                              {
                                charged: formatUsd(
                                  m.daily_balance.charged_microusd,
                                ),
                                reserved: formatUsd(
                                  m.daily_balance.reserved_microusd,
                                ),
                              },
                            )}
                          </span>
                        ) : null}
                      </div>
                      <div className={styles.actions}>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={t("Daily cap (USD) for {member}", {
                            member: m.member_email ?? m.member_user_id ?? key,
                          })}
                          placeholder={t("Daily USD")}
                          value={draft.daily}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [key]: { ...draft, daily: e.target.value },
                            }))
                          }
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={t("Session cap (USD) for {member}", {
                            member: m.member_email ?? m.member_user_id ?? key,
                          })}
                          placeholder={t("Session USD")}
                          value={draft.session}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [key]: { ...draft, session: e.target.value },
                            }))
                          }
                        />
                        <button
                          type="button"
                          className="button button-sm"
                          disabled={busy}
                          onClick={() => void savePolicy(m, key)}
                        >
                          {t("Save")}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}

          <h4>{t("Pending spend overrides")}</h4>
          {overrides.length === 0 ? (
            <p className={styles.empty}>{t("No pending spend overrides.")}</p>
          ) : (
            <ul className={styles.list} data-testid="team-spend-overrides-list">
              {overrides.map((ovr) => {
                const isUnknown =
                  ovr.reason_kind === "unknown_price" ||
                  ovr.estimated_max_microusd === null;
                return (
                  <li className={styles.row} key={ovr.override_id}>
                    <div className={styles.meta}>
                      <strong>
                        {ovr.charged_email ?? ovr.charged_user_id} · {ovr.model}{" "}
                        ({ovr.origin_kind})
                      </strong>
                      <span>
                        {isUnknown
                          ? t(
                              "Unknown price: Core cannot enforce a USD ceiling until model pricing is configured or a priced model is chosen.",
                            )
                          : t("Estimated max: {amount}", {
                              amount: formatUsd(ovr.estimated_max_microusd!),
                            })}
                      </span>
                      {ovr.affected_limits.map((lim) => (
                        <span key={lim.scope}>
                          {t("{scope}: limit {limit}, remaining {remaining}", {
                            scope: lim.scope,
                            limit: formatUsd(lim.limit_microusd),
                            remaining: formatUsd(lim.remaining_microusd),
                          })}
                        </span>
                      ))}
                    </div>
                    <div className={styles.actions}>
                      {!isUnknown ? (
                        <>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={t("Approved max (USD)")}
                            value={capDrafts[ovr.override_id] ?? ""}
                            onChange={(e) =>
                              setCapDrafts((prev) => ({
                                ...prev,
                                [ovr.override_id]: e.target.value,
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="button button-sm"
                            disabled={busy}
                            onClick={() => void decideOverride(ovr, "approve")}
                          >
                            {t("Approve bounded")}
                          </button>
                        </>
                      ) : null}
                      <button
                        type="button"
                        className="button button-sm"
                        disabled={busy}
                        onClick={() => void decideOverride(ovr, "deny")}
                      >
                        {t("Deny")}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {usage ? (
            <>
              <h4>{t("Usage attribution")}</h4>
              {usage.team_total ? (
                <p data-testid="team-usage-total">
                  <strong>{t("Team total")}:</strong>{" "}
                  {formatUsd(usage.team_total.known_microusd)} ·{" "}
                  {t("{count} runs", {
                    count: String(usage.team_total.total_runs),
                  })}
                  {usage.team_total.unknown_runs > 0
                    ? ` · ${t("Unknown price")}: ${usage.team_total.unknown_runs}`
                    : ""}
                </p>
              ) : null}
              <ul className={styles.list} data-testid="team-usage-members">
                {usage.members.map((m) => (
                  <li className={styles.row} key={m.membership_id}>
                    <strong>{m.email ?? m.user_id ?? m.membership_id}</strong>
                    <span>
                      {formatUsd(m.totals.known_microusd)} ·{" "}
                      {t("{count} runs", {
                        count: String(m.totals.total_runs),
                      })}
                      {m.totals.unknown_runs > 0
                        ? ` · ${t("Unknown price")}: ${m.totals.unknown_runs}`
                        : ""}
                    </span>
                  </li>
                ))}
                {usage.unattributed && usage.unattributed.total_runs > 0 ? (
                  <li className={styles.row} key="unattributed">
                    <strong>{t("Unattributed")}</strong>
                    <span>
                      {formatUsd(usage.unattributed.known_microusd)} ·{" "}
                      {t("{count} runs", {
                        count: String(usage.unattributed.total_runs),
                      })}
                      {usage.unattributed.unknown_runs > 0
                        ? ` · ${t("Unknown price")}: ${usage.unattributed.unknown_runs}`
                        : ""}
                    </span>
                  </li>
                ) : null}
              </ul>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}

export function TeamMemberSpendCard({
  commands,
}: {
  commands: TeamSpendCommands;
}) {
  const t = useUiText();
  const [usage, setUsage] = useState<TeamUsageSummary>();
  const [limits, setLimits] = useState<TeamSpendLimitsView>();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([commands.getUsage(), commands.getLimits()])
      .then(([u, l]) => {
        if (!active) return;
        setUsage(u);
        setLimits(l);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : t("Could not load team spend."),
        );
      });
    return () => {
      active = false;
    };
  }, [commands, t]);

  if (error || !usage || usage.is_owner || limits?.is_owner) return null;
  const ownPolicy = limits?.members[0];
  const ownMemberId =
    ownPolicy?.target.kind === "member"
      ? ownPolicy.target.membership_id
      : undefined;
  const own = ownMemberId
    ? usage.members.find((m) => m.membership_id === ownMemberId)
    : usage.members.length === 1
      ? usage.members[0]
      : undefined;
  return (
    <section className={styles.section} data-testid="team-member-spend-card">
      <h4>{t("My team spend")}</h4>
      {own ? (
        <p>
          {formatUsd(own.totals.known_microusd)} ·{" "}
          {t("{count} runs", { count: String(own.totals.total_runs) })}
          {own.totals.unknown_runs > 0
            ? ` · ${t("Unknown price")}: ${own.totals.unknown_runs}`
            : ""}
        </p>
      ) : null}
      {ownPolicy?.daily_microusd !== null &&
      ownPolicy?.daily_microusd !== undefined ? (
        <p>
          {t("Daily cap: {limit} (today: {charged} charged)", {
            limit: formatUsd(ownPolicy.daily_microusd),
            charged: formatUsd(ownPolicy.daily_balance?.charged_microusd ?? 0),
          })}
        </p>
      ) : null}
    </section>
  );
}

import { useEffect, useRef, useState } from "react";
import { EXPERT_TEAMS } from "../experts/expert-teams.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  loadDiscovery,
  type DiscoveryEntry,
  type DiscoveryTarget,
} from "./registry.ts";
import styles from "./DiscoveryPage.module.css";

const groups = {
  connector: "Connectors",
  skill: "Skills",
  team: "Expert teams",
} as const;
type Group = keyof typeof groups;
const categories = Object.keys(groups) as Group[];

export function DiscoveryPage({
  canReviewSkills,
  canAddConnectors,
  canUseTeams,
  onSelect,
  onSkillSource,
  onConnectorSource,
}: {
  canReviewSkills: boolean;
  canAddConnectors: boolean;
  canUseTeams: boolean;
  onSelect: (target: DiscoveryTarget) => void;
  onSkillSource: () => void;
  onConnectorSource: () => void;
}) {
  const t = useUiText();
  const [entries, setEntries] = useState<DiscoveryEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group | "all">("all");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    const request = new AbortController();
    setFailed(false);
    setEntries(null);
    void loadDiscovery(request.signal).then(
      (rows) => {
        if (!request.signal.aborted) setEntries(rows);
      },
      () => {
        if (!request.signal.aborted) setFailed(true);
      },
    );
    return () => request.abort();
  }, [attempt]);

  const term = query.trim().toLocaleLowerCase();
  const matches =
    entries?.filter(
      (entry) =>
        (group === "all" || entry.kind === group) &&
        [entry.name, entry.repo, entry.description, t(groups[entry.kind])].some(
          (value) => value.toLocaleLowerCase().includes(term),
        ),
    ) ?? [];

  return (
    <div className={styles.scroll}>
      <section className={styles.page} aria-labelledby="discover-heading">
        <header>
          <h2 ref={heading} tabIndex={-1} id="discover-heading">
            {t("Discover")}
          </h2>
          <p>{t("Browse reviewed connectors, skills and expert teams.")}</p>
        </header>
        <div className={styles.filters}>
          <label>
            {t("Search the registry")}
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label>
            {t("Category")}
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value as Group | "all")}
            >
              <option value="all">{t("All categories")}</option>
              {categories.map((kind) => (
                <option key={kind} value={kind}>
                  {t(groups[kind])}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p role="status" className={styles.status}>
          {failed
            ? t("The discovery registry could not be loaded.")
            : entries === null
              ? t("Loading registry…")
              : entries.length === 0
                ? t("0 reviewed entries in this registry.")
                : t("{shown} of {total} reviewed entries", {
                    shown: matches.length,
                    total: entries.length,
                  })}
        </p>
        {failed && (
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            {t("Try again")}
          </button>
        )}
        {categories.map((kind) => {
          const rows = matches.filter((row) => row.kind === kind);
          if (!rows.length) return null;
          return (
            <section key={kind} aria-label={t(groups[kind])}>
              <h3>{t(groups[kind])}</h3>
              {rows.map((entry) => {
                const target = entry.target;
                const available =
                  target.kind === "skill"
                    ? canReviewSkills
                    : target.kind === "team"
                      ? canUseTeams &&
                        EXPERT_TEAMS.some((team) => team.id === target.template)
                      : canAddConnectors;
                return (
                  <details
                    key={entry.repo + "/" + entry.name}
                    className={styles.entry}
                  >
                    <summary>
                      <strong>{entry.name}</strong>
                      <span>{entry.description}</span>
                    </summary>
                    <dl>
                      <dt>{t("Source")}</dt>
                      <dd>
                        {/^[\w.-]+\/[\w.-]+$/.test(entry.repo) ? (
                          <a
                            href={`https://github.com/${entry.repo}/tree/${entry.commit}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {entry.repo}
                          </a>
                        ) : (
                          entry.repo
                        )}
                        <code>{entry.commit}</code>
                      </dd>
                      <dt>{t("Permissions")}</dt>
                      <dd>
                        {entry.permissions ??
                          t("The registry does not specify permissions.")}
                      </dd>
                      <dt>{t("Review record")}</dt>
                      <dd>
                        <time dateTime={entry.reviewedAt}>
                          {entry.reviewedAt}
                        </time>
                        <p>
                          {entry.summary ??
                            t("No written review summary was published.")}
                        </p>
                      </dd>
                      {target.kind === "connector" ? (
                        <>
                          <dt>{t("Connector URL")}</dt>
                          <dd>{target.url}</dd>
                        </>
                      ) : null}
                      {target.kind === "stdio" ? (
                        <>
                          <dt>{t("Allowlist entry")}</dt>
                          <dd>{target.entryId}</dd>
                        </>
                      ) : null}
                    </dl>
                    {available ? (
                      <button type="button" onClick={() => onSelect(target)}>
                        {kind === "skill"
                          ? t("Review source")
                          : kind === "connector"
                            ? t("Add connector")
                            : t("Choose team")}
                      </button>
                    ) : (
                      <p>
                        {t(
                          "This action is unavailable in the current session.",
                        )}
                      </p>
                    )}
                  </details>
                );
              })}
            </section>
          );
        })}
        <section className={styles.sources}>
          <h3>{t("Add by source")}</h3>
          <div>
            {canReviewSkills && (
              <button type="button" onClick={onSkillSource}>
                {t("Review a skill source")}
              </button>
            )}
            {canAddConnectors && (
              <button type="button" onClick={onConnectorSource}>
                {t("Add connector")}
              </button>
            )}
            {!canReviewSkills && !canAddConnectors && (
              <p>
                {t("This session cannot add skills or connectors by source.")}
              </p>
            )}
          </div>
        </section>
      </section>
    </div>
  );
}

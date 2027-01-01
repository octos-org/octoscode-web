import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octospace-client/protocol";
import type { RuntimeMcpServer } from "@octos-org/octospace-client/inventory";
import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CheckIcon,
  ChevronDownIcon,
  ConnectorsIcon,
  FileIcon,
  GlobeIcon,
  LayersIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
  SparkIcon,
} from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { useOutsideDismiss } from "../product-controls/SessionControlBar.tsx";
import {
  loadDiscovery,
  type DiscoveryEntry,
  type DiscoveryTarget,
} from "./registry.ts";
import styles from "./DiscoveryPage.module.css";

const ImChannelsSection = lazy(() =>
  import("./ImChannelsSection.tsx").then((m) => ({
    default: m.ImChannelsSection,
  })),
);

const groups = {
  connector: "Plugins",
  skill: "Skills",
  im: "IM Channels",
} as const;
type Group = keyof typeof groups;
type ManageGroup = "connector" | "skill";
const filters = {
  all: "All",
  installed: "Installed",
  available: "Available",
} as const;
type Filter = keyof typeof filters;

interface DiscoveryProps {
  client: OctosUiClient | null;
  capabilities: UiProtocolCapabilities | undefined;
  sessionId: string;
  profileId: string;
  workspaceRoot?: string;
  canViewSkills: boolean;
  canViewConnectors: boolean;
  canReviewSkills: boolean;
  canAddConnectors: boolean;
  onSelect: (target: DiscoveryTarget) => void;
  onSkillSource: () => void;
  onConnectorSource: () => void;
  onManage: (group: ManageGroup) => void;
  onBack: () => void;
  refresh: boolean;
}

function PluginIcon({ name, kind }: { name: string; kind: Group }) {
  const label = name.toLocaleLowerCase();
  const [Icon, tone] = /web|crawl|search/.test(label)
    ? [label.includes("research") ? BookOpenIcon : GlobeIcon, styles.blue]
    : /office|pptx|slide/.test(label)
      ? [FileIcon, styles.orange]
      : /solid|design/.test(label)
        ? [LayersIcon, styles.green]
        : kind === "connector"
          ? [ConnectorsIcon, styles.green]
          : [SparkIcon, styles.purple];
  return (
    <span className={`${styles.tile} ${tone}`} aria-hidden="true">
      <Icon size={21} />
    </span>
  );
}

export function DiscoveryPage({
  client,
  capabilities,
  sessionId,
  profileId,
  workspaceRoot,
  canViewSkills,
  canViewConnectors,
  canReviewSkills,
  canAddConnectors,
  onSelect,
  onSkillSource,
  onConnectorSource,
  onManage,
  onBack,
  refresh,
}: DiscoveryProps) {
  const t = useUiText();
  const [entries, setEntries] = useState<DiscoveryEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [skills, setSkills] = useState<InstalledSkill[]>([]);
  const [servers, setServers] = useState<RuntimeMcpServer[]>([]);
  const [loading, setLoading] = useState(false);
  const [inventoryErrors, setInventoryErrors] = useState<Group[]>([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group>("connector");
  const [filter, setFilter] = useState<Filter>("all");
  const [popup, setPopup] = useState<"filter" | "add" | null>(null);
  const addRoot = useRef<HTMLDivElement>(null);
  const filterRoot = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useOutsideDismiss(popup === "add", addRoot, () => setPopup(null));
  useOutsideDismiss(popup === "filter", filterRoot, () => setPopup(null));

  useEffect(() => {
    heading.current?.focus();
  }, []);

  // A remote registry outage must not hide the active profile's installations.
  useEffect(() => {
    if (
      refresh ||
      !client ||
      !capabilities ||
      (!canViewSkills && !canViewConnectors)
    )
      return;
    let current = true;
    setLoading(true);
    setInventoryErrors([]);
    const failedList = (kind: Group) => {
      if (current) setInventoryErrors((previous) => [...previous, kind]);
    };
    const tasks = [];
    if (canViewSkills) {
      tasks.push(
        client
          .skillCommands(profileId, capabilities)
          .then((commands) => commands.list())
          .then((list) => {
            if (current) setSkills(list);
          })
          .catch(() => {
            if (current) setSkills([]);
            failedList("skill");
          }),
      );
    }
    if (canViewConnectors) {
      tasks.push(
        client
          .inventoryCommands(sessionId, profileId, capabilities)
          .then((commands) => commands.mcp())
          .then((result) => {
            if (current) setServers(result.servers);
          })
          .catch(() => {
            if (current) setServers([]);
            failedList("connector");
          }),
      );
    }
    void Promise.all(tasks).then(() => {
      if (current) setLoading(false);
    });
    return () => {
      current = false;
    };
  }, [
    client,
    capabilities,
    sessionId,
    profileId,
    canViewConnectors,
    canViewSkills,
    refresh,
    attempt,
  ]);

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
  const matches = (...values: (string | null | undefined)[]) =>
    !term || values.some((value) => value?.toLocaleLowerCase().includes(term));
  const installed = filter !== "available";
  const showSkills = group === "skill" || (!term && filter === "all");
  const visibleServers =
    installed && group === "connector" && canViewConnectors
      ? servers.filter((server) =>
          matches(server.displayName, server.id, ...server.tools),
        )
      : [];
  const visibleSkills =
    installed && showSkills && canViewSkills
      ? skills.filter((skill) =>
          matches(skill.name, skill.description, skill.sourceRepo),
        )
      : [];
  const reviewed =
    filter === "installed"
      ? []
      : (entries?.filter(
          (entry) =>
            entry.kind === group &&
            matches(entry.name, entry.repo, entry.description),
        ) ?? []);
  const searchLabel =
    group === "skill" ? t("Search skills") : t("Search plugins");
  const canView = group === "skill" ? canViewSkills : canViewConnectors;
  const switchGroup = (next: Group) => {
    setGroup(next);
    setQuery("");
    setFilter("all");
    setPopup(null);
  };

  return (
    <div
      className={styles.scroll}
      onKeyDown={(event) => {
        if (event.key === "Escape" && popup) {
          event.stopPropagation();
          (popup === "add" ? addRoot : filterRoot).current
            ?.querySelector("button")
            ?.focus();
          setPopup(null);
        }
      }}
    >
      <section className={styles.page} aria-labelledby="discover-heading">
        <header className={styles.heading}>
          <button
            type="button"
            onClick={onBack}
            className={styles.back}
            title={t("Back")}
            aria-label={t("Back")}
          >
            <ArrowLeftIcon size={18} />
          </button>
          <h2 ref={heading} tabIndex={-1} id="discover-heading">
            {t("Plugins")}
          </h2>
          {group !== "im" && (
            <label className={styles.search}>
              <SearchIcon size={15} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchLabel}
                aria-label={searchLabel}
              />
            </label>
          )}
          {group !== "im" && (canReviewSkills || canAddConnectors) && (
            <div ref={addRoot} className={styles.menuRoot}>
              <button
                type="button"
                className={styles.add}
                aria-expanded={popup === "add"}
                onClick={() => setPopup(popup === "add" ? null : "add")}
              >
                {t("Add")} <ChevronDownIcon size={13} />
              </button>
              {popup === "add" && (
                <div className={styles.menu}>
                  {canAddConnectors && (
                    <button
                      type="button"
                      onClick={() => {
                        setPopup(null);
                        onConnectorSource();
                      }}
                    >
                      <ConnectorsIcon />
                      {t("Add connector")}
                    </button>
                  )}
                  {canReviewSkills && (
                    <button
                      type="button"
                      onClick={() => {
                        setPopup(null);
                        onSkillSource();
                      }}
                    >
                      <SparkIcon />
                      {t("Review a skill source")}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </header>
        <div className={styles.toolbar}>
          {(["connector", "skill", "im"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              aria-pressed={group === kind}
              onClick={() => switchGroup(kind)}
            >
              {t(groups[kind])}
            </button>
          ))}
          {group !== "im" && sessionId && canView && (
            <button
              className={styles.manage}
              type="button"
              onClick={() => onManage(group)}
            >
              {t("Manage")}{" "}
              <ArrowLeftIcon className={styles.diagonal} size={14} />
            </button>
          )}
          {group !== "im" && (
            <div ref={filterRoot} className={styles.menuRoot}>
              <button
                className={styles.filter}
                type="button"
                aria-expanded={popup === "filter"}
                title={t("Filter")}
                aria-label={t("Filter")}
                onClick={() => setPopup(popup === "filter" ? null : "filter")}
              >
                <SlidersIcon size={18} />
                {filter !== "all" && <span className={styles.marker} />}
              </button>
              {popup === "filter" && (
                <div className={styles.menu}>
                  {(["all", "installed", "available"] as const).map((key) => (
                    <button
                      key={key}
                      aria-pressed={filter === key}
                      type="button"
                      onClick={() => {
                        setFilter(key);
                        setPopup(null);
                        filterRoot.current?.querySelector("button")?.focus();
                      }}
                    >
                      {t(filters[key])}
                      {filter === key && <CheckIcon size={14} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        {group === "im" ? (
          <Suspense
            fallback={
              <div role="status" className={styles.status}>
                <p>{t("Loading…")}</p>
              </div>
            }
          >
            <ImChannelsSection
              client={client}
              {...(workspaceRoot ? { workspaceRoot } : {})}
            />
          </Suspense>
        ) : (
          <>
            {visibleServers.length > 0 && (
              <section className={styles.group}>
                <div className={styles.groupHead}>
                  <h3>{t("Connected tools (MCP)")}</h3>
                  <p className={styles.groupSub}>
                    {t(
                      "Tool servers connected to Octos; click any row to inspect its tools.",
                    )}
                  </p>
                </div>
                <div className={styles.grid}>
                  {visibleServers.map((server) => {
                    const name = server.displayName?.trim() || server.id;
                    const status = !server.enabled
                      ? t("disabled")
                      : server.authorization &&
                          server.authorization !== "authorized"
                        ? t("Authorization required")
                        : t(server.status);
                    return (
                      <details key={server.id} className={styles.entry}>
                        <summary className={styles.row}>
                          <PluginIcon kind="connector" name={name} />
                          <span className={styles.info}>
                            <strong>{name}</strong>
                            <span>
                              {status} ·{" "}
                              {t("{count} tools", { count: server.toolCount })}
                            </span>
                          </span>
                          <ChevronDownIcon size={15} />
                        </summary>
                        <div className={styles.details}>
                          {server.tools.length > 0 && (
                            <ul>
                              {server.tools.map((tool) => (
                                <li key={tool}>{tool}</li>
                              ))}
                            </ul>
                          )}
                          {sessionId && (
                            <button
                              type="button"
                              onClick={() => onManage("connector")}
                            >
                              {t("Manage connectors")}
                            </button>
                          )}
                        </div>
                      </details>
                    );
                  })}
                </div>
              </section>
            )}
            {visibleSkills.length > 0 && (
              <section className={styles.group}>
                <div className={styles.groupHead}>
                  <h3>
                    {group === "connector" ? (
                      <button
                        type="button"
                        onClick={() => switchGroup("skill")}
                      >
                        {t("Installed skills")}{" "}
                        <ChevronDownIcon className={styles.right} size={16} />
                      </button>
                    ) : (
                      t("Installed skills")
                    )}
                  </h3>
                  <p className={styles.groupSub}>
                    {t(
                      "All skills below are active automatically in chat; click any row to view full details.",
                    )}
                  </p>
                </div>
                <div className={styles.grid}>
                  {visibleSkills.map((skill) => {
                    const summary =
                      skill.description ||
                      skill.sourceRepo ||
                      t("Installed skill");
                    return (
                      <details key={skill.name} className={styles.entry}>
                        <summary className={styles.row}>
                          <PluginIcon name={skill.name} kind="skill" />
                          <span className={styles.info}>
                            <strong>{skill.name}</strong>
                            <span title={summary}>{summary}</span>
                          </span>
                          <ChevronDownIcon size={15} />
                        </summary>
                        <div className={styles.details}>
                          {skill.description ? (
                            <p>{skill.description}</p>
                          ) : null}
                          {skill.sourceRepo || skill.version ? (
                            <dl>
                              {skill.version ? (
                                <>
                                  <dt>{t("Version")}</dt>
                                  <dd>{skill.version}</dd>
                                </>
                              ) : null}
                              {skill.sourceRepo ? (
                                <>
                                  <dt>{t("Source")}</dt>
                                  <dd>{skill.sourceRepo}</dd>
                                </>
                              ) : null}
                            </dl>
                          ) : null}
                          {sessionId && (
                            <button
                              type="button"
                              onClick={() => onManage("skill")}
                            >
                              {t("Manage skills")}
                            </button>
                          )}
                        </div>
                      </details>
                    );
                  })}
                </div>
              </section>
            )}
            {reviewed.length > 0 && (
              <section className={styles.group}>
                <h3>{t("Available to install")}</h3>
                <div className={styles.grid}>
                  {reviewed.map((entry) => {
                    const target = entry.target;
                    const available =
                      target.kind === "skill"
                        ? canReviewSkills
                        : canAddConnectors;
                    return (
                      <details
                        key={entry.repo + "/" + entry.name}
                        className={styles.entry}
                      >
                        <summary className={styles.row}>
                          <PluginIcon name={entry.name} kind={group} />
                          <span className={styles.info}>
                            <strong>{entry.name}</strong>
                            <span>{entry.description}</span>
                          </span>
                          <PlusIcon size={18} />
                        </summary>
                        <div className={styles.details}>
                          <p>{entry.description}</p>{" "}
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
                            <button
                              type="button"
                              onClick={() => onSelect(target)}
                            >
                              {group === "skill"
                                ? t("Review source")
                                : t("Add connector")}
                            </button>
                          ) : (
                            <p>
                              {t(
                                "This action is unavailable in the current session.",
                              )}
                            </p>
                          )}
                        </div>
                      </details>
                    );
                  })}
                </div>
              </section>
            )}
            <div role="status" className={styles.status}>
              {loading && installed && <p>{t("Loading…")}</p>}
              {entries === null && !failed && filter !== "installed" && (
                <p>{t("Loading registry…")}</p>
              )}
              {inventoryErrors.includes("skill") && showSkills && installed && (
                <p>{t("Installed skills could not be read.")}</p>
              )}
              {inventoryErrors.includes("connector") &&
                group === "connector" &&
                installed && <p>{t("Installed plugins could not be read.")}</p>}
              {failed && filter !== "installed" && (
                <p>{t("The discovery registry could not be loaded.")}</p>
              )}
              {((failed && filter !== "installed") ||
                (inventoryErrors.length > 0 && installed)) && (
                <button type="button" onClick={() => setAttempt((n) => n + 1)}>
                  {t("Try again")}
                </button>
              )}
              {!(
                visibleServers.length ||
                visibleSkills.length ||
                reviewed.length ||
                loading
              ) &&
                (entries !== null || filter === "installed") &&
                !inventoryErrors.includes(group) && (
                  <p>
                    {term
                      ? t("No matches found.")
                      : installed && !canView
                        ? t(
                            "Open a session to see its installed plugins and skills.",
                          )
                        : t("No items in this view.")}
                  </p>
                )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

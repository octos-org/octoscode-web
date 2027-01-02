import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  APPUI_SKILL_METHODS,
  supportsMethod,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octospace-client/protocol";
import type { Goal } from "@octos-org/octospace-client/goals";
import type { ImChannelView } from "@octos-org/octospace-client/im-channels";
import type { RuntimeMcpServer } from "@octos-org/octospace-client/inventory";
import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CheckIcon,
  ChevronDownIcon,
  ConnectorsIcon,
  DownloadIcon,
  FileIcon,
  GlobeIcon,
  LayersIcon,
  LinkIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
  SparkIcon,
  TrashIcon,
} from "../../ui/Icon.tsx";
import { errorMessage } from "../../shared/errors.ts";
import { useUiLanguage, useUiText } from "../preferences/ui-text.tsx";
import { OctoAppsGallery } from "../octo-apps/OctoAppsGallery.tsx";
import { useOutsideDismiss } from "../product-controls/SessionControlBar.tsx";
import {
  loadDiscovery,
  type DiscoveryEntry,
  type DiscoveryTarget,
} from "./registry.ts";
import {
  OfficialExtensionsSection,
  useOfficialExtensions,
} from "./OfficialExtensionsSection.tsx";
import {
  classifySkillFeature,
  groupSkillsByFeature,
  SKILL_FEATURES,
  type SkillFeatureId,
} from "./skill-categories.ts";
import styles from "./DiscoveryPage.module.css";

const ImChannelsSection = lazy(() =>
  import("./ImChannelsSection.tsx").then((m) => ({
    default: m.ImChannelsSection,
  })),
);

const groups = {
  connector: "Plugins",
  apps: "Apps",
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
  onOpenGoals?: () => void;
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
  onOpenGoals,
  onBack,
  refresh,
}: DiscoveryProps) {
  const t = useUiText();
  const language = useUiLanguage();
  const zh = language === "zh";
  const [entries, setEntries] = useState<DiscoveryEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [inventoryAttempt, setInventoryAttempt] = useState(0);
  const [registryAttempt, setRegistryAttempt] = useState(0);
  const [skills, setSkills] = useState<InstalledSkill[]>([]);
  const [servers, setServers] = useState<RuntimeMcpServer[]>([]);
  const [appGoals, setAppGoals] = useState<Goal[]>([]);
  const [appChannels, setAppChannels] = useState<ImChannelView[]>([]);
  const [loading, setLoading] = useState(false);
  const [inventoryErrors, setInventoryErrors] = useState<Group[]>([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group>("connector");
  const [filter, setFilter] = useState<Filter>("all");
  const [popup, setPopup] = useState<"filter" | "add" | null>(null);
  const [skillUrl, setSkillUrl] = useState("");
  const [skillInstallingKey, setSkillInstallingKey] = useState<string | null>(
    null,
  );
  const [skillInstallNotice, setSkillInstallNotice] = useState<{
    key: string;
    text: string;
  } | null>(null);
  const [skillInstallError, setSkillInstallError] = useState<{
    key: string;
    text: string;
  } | null>(null);
  const [confirmRemoveSkill, setConfirmRemoveSkill] = useState<string | null>(
    null,
  );
  const [removingSkill, setRemovingSkill] = useState<string | null>(null);
  const [skillFeatureFilter, setSkillFeatureFilter] = useState<
    SkillFeatureId | "all"
  >("all");
  const [skillViewMode, setSkillViewMode] = useState<"grouped" | "flat">(
    "grouped",
  );
  const [confirmRemoveGroup, setConfirmRemoveGroup] =
    useState<SkillFeatureId | null>(null);
  const [removingGroup, setRemovingGroup] = useState<SkillFeatureId | null>(
    null,
  );
  const [skillContentMap, setSkillContentMap] = useState<
    Record<string, { open: boolean; loading: boolean; content?: string; error?: string }>
  >({});
  const [copiedSkill, setCopiedSkill] = useState<string | null>(null);
  const addRoot = useRef<HTMLDivElement>(null);
  const filterRoot = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const skillUrlInput = useRef<HTMLInputElement>(null);
  const confirmSkillTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmGroupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const officialExt = useOfficialExtensions(client, () =>
    setInventoryAttempt((n) => n + 1),
  );
  useOutsideDismiss(popup === "add", addRoot, () => setPopup(null));
  useOutsideDismiss(popup === "filter", filterRoot, () => setPopup(null));

  const canDirectInstallSkill = Boolean(
    client &&
    capabilities &&
    supportsMethod(capabilities, APPUI_SKILL_METHODS.SLIM_INSTALL),
  );
  const canReadSkillContent = Boolean(
    client &&
    capabilities &&
    supportsMethod(capabilities, APPUI_SKILL_METHODS.SLIM_READ),
  );
  const canDirectRemoveSkill = Boolean(
    client &&
    capabilities &&
    profileId.trim() &&
    (supportsMethod(capabilities, APPUI_SKILL_METHODS.SLIM_REMOVE) ||
      supportsMethod(capabilities, APPUI_SKILL_METHODS.REMOVE)),
  );

  useEffect(() => {
    heading.current?.focus();
    return () => {
      if (confirmSkillTimer.current) clearTimeout(confirmSkillTimer.current);
      if (confirmGroupTimer.current) clearTimeout(confirmGroupTimer.current);
    };
  }, []);

  const installSkillFromUrl = async (
    source: string,
    rev?: string,
    busyKey = "custom",
  ) => {
    if (!client || !capabilities || !source.trim()) return;
    setSkillInstallingKey(busyKey);
    setSkillInstallError(null);
    setSkillInstallNotice(null);
    try {
      const commands = await client.skillCommands(profileId, capabilities);
      const installedList = await commands.installFromSource({
        source: source.trim(),
        ...(rev ? { rev } : {}),
      });
      if (busyKey === "custom") setSkillUrl("");
      const names = installedList.map((s) => s.name).join(", ");
      setSkillInstallNotice({
        key: busyKey,
        text: t("Installed {count} skill(s): {names}", {
          count: installedList.length,
          names,
        }),
      });
      setInventoryAttempt((n) => n + 1);
    } catch (reason) {
      setSkillInstallError({ key: busyKey, text: errorMessage(reason) });
    } finally {
      setSkillInstallingKey(null);
    }
  };

  const armRemoveSkill = (skillName: string) => {
    if (!client || !capabilities) return;
    if (confirmSkillTimer.current) clearTimeout(confirmSkillTimer.current);
    if (confirmRemoveSkill === skillName) {
      setConfirmRemoveSkill(null);
      setRemovingSkill(skillName);
      setSkillInstallError(null);
      setSkillInstallNotice(null);
      void client
        .skillCommands(profileId, capabilities)
        .then((commands) => commands.remove(skillName))
        .then(() => {
          setInventoryAttempt((n) => n + 1);
        })
        .catch((reason: unknown) => {
          setSkillInstallError({ key: "custom", text: errorMessage(reason) });
        })
        .finally(() => {
          setRemovingSkill(null);
        });
      return;
    }
    setConfirmRemoveSkill(skillName);
    confirmSkillTimer.current = setTimeout(() => {
      setConfirmRemoveSkill((current) =>
        current === skillName ? null : current,
      );
    }, 4000);
  };

  const armRemoveGroup = (
    featureId: SkillFeatureId,
    groupSkills: readonly InstalledSkill[],
  ) => {
    if (!client || !capabilities || groupSkills.length === 0) return;
    if (confirmGroupTimer.current) clearTimeout(confirmGroupTimer.current);
    if (confirmRemoveGroup === featureId) {
      setConfirmRemoveGroup(null);
      setRemovingGroup(featureId);
      setSkillInstallError(null);
      setSkillInstallNotice(null);
      void client
        .skillCommands(profileId, capabilities)
        .then(async (commands) => {
          const removed: string[] = [];
          const errors: string[] = [];
          for (const s of groupSkills) {
            try {
              await commands.remove(s.name);
              removed.push(s.name);
            } catch (reason: unknown) {
              errors.push(`${s.name}: ${errorMessage(reason)}`);
            }
          }
          if (removed.length > 0) {
            setSkillInstallNotice({
              key: "custom",
              text: t("Removed {count} skill(s)", { count: removed.length }),
            });
            setInventoryAttempt((n) => n + 1);
          }
          if (errors.length > 0) {
            setSkillInstallError({
              key: "custom",
              text: errors.slice(0, 3).join("; "),
            });
          }
        })
        .catch((reason: unknown) => {
          setSkillInstallError({ key: "custom", text: errorMessage(reason) });
        })
        .finally(() => {
          setRemovingGroup(null);
        });
      return;
    }
    setConfirmRemoveGroup(featureId);
    confirmGroupTimer.current = setTimeout(() => {
      setConfirmRemoveGroup((current) =>
        current === featureId ? null : current,
      );
    }, 4500);
  };

  const toggleSkillContent = (skill: InstalledSkill) => {
    if (!client || !capabilities || !skill.path) return;
    const existing = skillContentMap[skill.name];
    if (existing?.open) {
      setSkillContentMap((prev) => ({
        ...prev,
        [skill.name]: { ...existing, open: false },
      }));
      return;
    }
    if (existing?.content !== undefined) {
      setSkillContentMap((prev) => ({
        ...prev,
        [skill.name]: { ...existing, open: true },
      }));
      return;
    }
    setSkillContentMap((prev) => ({
      ...prev,
      [skill.name]: { open: true, loading: true },
    }));
    void client
      .skillCommands(profileId, capabilities)
      .then((commands) => commands.readContent(skill.path!))
      .then((content) => {
        setSkillContentMap((prev) => ({
          ...prev,
          [skill.name]: { open: true, loading: false, content },
        }));
      })
      .catch((reason: unknown) => {
        setSkillContentMap((prev) => ({
          ...prev,
          [skill.name]: {
            open: true,
            loading: false,
            error: errorMessage(reason),
          },
        }));
      });
  };

  const copySkillContent = (skillName: string, content: string) => {
    void navigator.clipboard?.writeText(content).then(() => {
      setCopiedSkill(skillName);
      setTimeout(() => {
        setCopiedSkill((cur) => (cur === skillName ? null : cur));
      }, 1800);
    });
  };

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
    inventoryAttempt,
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
  }, [registryAttempt]);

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
  const visibleOfficialExtensions =
    group === "connector"
      ? officialExt.extensions.filter((ext) => {
          if (
            !matches(
              ext.name,
              ext.package,
              ext.description,
              ext.repo,
              ...ext.skills,
            )
          ) {
            return false;
          }
          if (ext.job?.running) return true;
          if (filter === "installed") return ext.installed;
          if (filter === "available") return !ext.installed;
          return true;
        })
      : [];
  const skillCategoryCtx = {
    extensions: officialExt.extensions,
    registryEntries: entries,
  };
  const visibleSkills =
    installed && showSkills && canViewSkills
      ? skills.filter((skill) => {
          const featureId = classifySkillFeature(skill, skillCategoryCtx);
          const featureMeta = SKILL_FEATURES.find((f) => f.id === featureId);
          return matches(
            skill.name,
            skill.description,
            skill.sourceRepo,
            featureMeta?.label,
            featureMeta ? t(featureMeta.label) : undefined,
          );
        })
      : [];
  const groupedVisibleSkills = groupSkillsByFeature(
    visibleSkills,
    skillCategoryCtx,
  );
  const activeFeatureFilter =
    skillFeatureFilter !== "all" &&
    !groupedVisibleSkills.some((g) => g.feature.id === skillFeatureFilter)
      ? "all"
      : skillFeatureFilter;
  const displayedSkills =
    activeFeatureFilter === "all"
      ? visibleSkills
      : (groupedVisibleSkills.find((g) => g.feature.id === activeFeatureFilter)
          ?.skills ?? []);
  const installedSkillNames = new Set(skills.map((skill) => skill.name));
  const installedServerNames = new Set(
    servers.flatMap((server) =>
      [server.id, server.displayName ?? ""]
        .map((v) => v.trim().toLocaleLowerCase())
        .filter(Boolean),
    ),
  );
  const entryInstallStatus = (entry: DiscoveryEntry) => {
    if (entry.kind === "skill") {
      if (entry.skills.length > 0) {
        const count = entry.skills.filter((s) =>
          installedSkillNames.has(s),
        ).length;
        return {
          installed: count === entry.skills.length,
          installedCount: count,
          totalCount: entry.skills.length,
        };
      }
      const has = installedSkillNames.has(entry.name);
      return { installed: has, installedCount: has ? 1 : 0, totalCount: 1 };
    }
    if (entry.kind === "connector") {
      const has = installedServerNames.has(entry.name.toLocaleLowerCase());
      return { installed: has, installedCount: has ? 1 : 0, totalCount: 1 };
    }
    return { installed: false, installedCount: 0, totalCount: 0 };
  };
  const reviewed =
    filter === "installed"
      ? []
      : (entries?.filter(
          (entry) =>
            entry.kind === group &&
            !entryInstallStatus(entry).installed &&
            matches(entry.name, entry.repo, entry.description, ...entry.skills),
        ) ?? []);
  useEffect(() => {
    if (group !== "apps" || !client) return;
    let cancelled = false;
    void Promise.all([
      client
        .goalCommands()
        .then((api) => api.list())
        .catch(() => [] as Goal[]),
      client
        .imChannelCommands()
        .then((api) => api.list())
        .catch(() => [] as ImChannelView[]),
    ]).then(([loadedGoals, loadedChannels]) => {
      if (cancelled) return;
      setAppGoals(loadedGoals);
      setAppChannels(loadedChannels);
    });
    return () => {
      cancelled = true;
    };
  }, [group, client, inventoryAttempt]);

  const searchLabel =
    group === "skill"
      ? t("Search skills")
      : group === "apps"
        ? t("Search apps")
        : t("Search plugins");
  const canView = group === "skill" ? canViewSkills : canViewConnectors;
  const switchGroup = (next: Group) => {
    setGroup(next);
    setQuery("");
    setFilter("all");
    setSkillFeatureFilter("all");
    setPopup(null);
  };

  const renderSkillCard = (skill: InstalledSkill, showCategoryTag: boolean) => {
    const summary =
      skill.description || skill.sourceRepo || t("Installed skill");
    const featureId = classifySkillFeature(skill, skillCategoryCtx);
    const featureMeta = SKILL_FEATURES.find((f) => f.id === featureId);
    const contentState = skillContentMap[skill.name];
    return (
      <details key={skill.name} className={styles.entry}>
        <summary className={styles.row}>
          <PluginIcon name={skill.name} kind="skill" />
          <span className={styles.info}>
            <strong>
              {skill.name}
              {showCategoryTag && featureMeta ? (
                <span className={styles.skillTag}>{t(featureMeta.label)}</span>
              ) : null}
            </strong>
            <span title={summary}>{summary}</span>
          </span>
          <ChevronDownIcon size={15} />
        </summary>
        <div className={styles.details}>
          {skill.description ? <p>{skill.description}</p> : null}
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
          <div className={styles.detailActions}>
            {canReadSkillContent && skill.path ? (
              <button
                type="button"
                onClick={() => toggleSkillContent(skill)}
              >
                <FileIcon size={13} />
                {contentState?.open
                  ? t("Hide SKILL.md")
                  : t("View SKILL.md")}
              </button>
            ) : null}
            {sessionId && (
              <button type="button" onClick={() => onManage("skill")}>
                {t("Manage skills")}
              </button>
            )}
            {canDirectRemoveSkill && (
              <button
                type="button"
                className={
                  confirmRemoveSkill === skill.name
                    ? styles.dangerBtn
                    : undefined
                }
                disabled={
                  removingSkill === skill.name || removingGroup !== null
                }
                onClick={() => armRemoveSkill(skill.name)}
              >
                <TrashIcon size={13} />
                {removingSkill === skill.name
                  ? t("Removing…")
                  : confirmRemoveSkill === skill.name
                    ? t("Confirm remove")
                    : t("Remove")}
              </button>
            )}
          </div>
          {contentState?.open ? (
            <div className={styles.skillSourceBox}>
              <div className={styles.skillSourceHead}>
                <code title={skill.path ?? ""}>{skill.path}</code>
                {contentState.content ? (
                  <button
                    type="button"
                    className={styles.skillCopyBtn}
                    onClick={() =>
                      copySkillContent(skill.name, contentState.content!)
                    }
                  >
                    {copiedSkill === skill.name
                      ? t("Copied")
                      : t("Copy content")}
                  </button>
                ) : null}
              </div>
              {contentState.loading ? (
                <p className={styles.skillSourcePre}>{t("Loading…")}</p>
              ) : contentState.error ? (
                <p className={styles.skillError}>{contentState.error}</p>
              ) : (
                <pre className={styles.skillSourcePre}>
                  {contentState.content}
                </pre>
              )}
            </div>
          ) : null}
        </div>
      </details>
    );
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
          {group !== "im" &&
            (canReviewSkills || canAddConnectors || canDirectInstallSkill) && (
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
                    {canDirectInstallSkill && (
                      <button
                        type="button"
                        onClick={() => {
                          setPopup(null);
                          switchGroup("skill");
                          requestAnimationFrame(() =>
                            skillUrlInput.current?.focus(),
                          );
                        }}
                      >
                        <LinkIcon />
                        {t("Install skill from URL")}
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
          {(["connector", "apps", "skill", "im"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              aria-pressed={group === kind}
              onClick={() => switchGroup(kind)}
            >
              {t(groups[kind])}
            </button>
          ))}
          {group !== "im" && group !== "apps" && sessionId && canView && (
            <button
              className={styles.manage}
              type="button"
              onClick={() => onManage(group)}
            >
              {t("Manage")}{" "}
              <ArrowLeftIcon className={styles.diagonal} size={14} />
            </button>
          )}
          {group !== "im" && group !== "apps" && (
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
        ) : group === "apps" ? (
          <section className={styles.group}>
            <div className={styles.groupHead}>
              <h3>{t("Octo Apps")}</h3>
              <p className={styles.groupSub}>
                {t(
                  "Ready-to-use proactive assistants powered by your plugins and IM channels.",
                )}
              </p>
            </div>
            <OctoAppsGallery
              goalCommands={client ? client.goalCommands() : null}
              goals={appGoals}
              connectors={servers.map((s) => ({
                id: s.id,
                name: s.displayName?.trim() || s.id,
                status: s.status,
                enabled: s.enabled,
                tools: s.tools,
              }))}
              channels={appChannels}
              workspaceRoot={workspaceRoot ?? null}
              zh={zh}
              searchQuery={query}
              onEnabled={(created) =>
                setAppGoals((prev) => [
                  created,
                  ...prev.filter((g) => g.id !== created.id),
                ])
              }
              onOpenConnectors={() => onManage("connector")}
              onOpenImSettings={() => switchGroup("im")}
              {...(onOpenGoals ? { onOpenGoals } : {})}
            />
          </section>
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
            {group === "connector" && (
              <OfficialExtensionsSection
                extensions={visibleOfficialExtensions}
                canManage={officialExt.canManage}
                loading={officialExt.loading}
                supported={officialExt.supported}
                error={officialExt.error}
                actionError={officialExt.actionError}
                busyNames={officialExt.busyNames}
                onInstall={officialExt.install}
                onRemove={officialExt.remove}
                onRetry={officialExt.retry}
              />
            )}
            {group === "skill" && canDirectInstallSkill && (
              <section className={styles.group}>
                <div className={styles.groupHead}>
                  <h3>{t("Install skill from URL")}</h3>
                  <p className={styles.groupSub}>
                    {t(
                      "Paste a GitHub repo (owner/repo or URL) or direct SKILL.md URL; multi-skill repos (skills/*/SKILL.md) are installed automatically.",
                    )}
                  </p>
                </div>
                <form
                  className={styles.skillInstallBar}
                  onSubmit={(event) => {
                    event.preventDefault();
                    void installSkillFromUrl(skillUrl);
                  }}
                >
                  <label className={styles.skillUrlField}>
                    <LinkIcon size={15} />
                    <input
                      ref={skillUrlInput}
                      type="text"
                      value={skillUrl}
                      onChange={(e) => setSkillUrl(e.target.value)}
                      placeholder={t("owner/repo, GitHub URL, or SKILL.md URL")}
                      aria-label={t("Install skill from URL")}
                      disabled={skillInstallingKey !== null}
                    />
                  </label>
                  <button
                    type="submit"
                    className={styles.skillInstallBtn}
                    disabled={
                      skillInstallingKey !== null || !skillUrl.trim().length
                    }
                  >
                    <DownloadIcon size={14} />
                    {skillInstallingKey === "custom"
                      ? t("Installing…")
                      : t("Install")}
                  </button>
                </form>
                {skillInstallNotice ? (
                  <p role="status" className={styles.skillNotice}>
                    {skillInstallNotice.text}
                  </p>
                ) : null}
                {skillInstallError?.key === "custom" ? (
                  <p role="alert" className={styles.skillError}>
                    {skillInstallError.text}
                  </p>
                ) : null}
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
                      "All skills below are active automatically in chat; click any row to inspect SKILL.md content or manage.",
                    )}
                  </p>
                </div>
                {group === "skill" && groupedVisibleSkills.length > 1 ? (
                  <div className={styles.skillControls}>
                    <div
                      className={styles.featureChips}
                      role="group"
                      aria-label={t("Filter skills by feature")}
                    >
                      <button
                        type="button"
                        className={styles.featureChip}
                        aria-pressed={activeFeatureFilter === "all"}
                        onClick={() => setSkillFeatureFilter("all")}
                      >
                        {t("All")}
                        <span className={styles.featureChipCount}>
                          {visibleSkills.length}
                        </span>
                      </button>
                      {groupedVisibleSkills.map(({ feature, skills: list }) => (
                        <button
                          key={feature.id}
                          type="button"
                          className={styles.featureChip}
                          aria-pressed={activeFeatureFilter === feature.id}
                          onClick={() => setSkillFeatureFilter(feature.id)}
                        >
                          {t(feature.label)}
                          <span className={styles.featureChipCount}>
                            {list.length}
                          </span>
                        </button>
                      ))}
                    </div>
                    {activeFeatureFilter === "all" ? (
                      <div
                        className={styles.viewSwitch}
                        role="group"
                        aria-label={t("Skill layout")}
                      >
                        <button
                          type="button"
                          className={styles.viewSwitchBtn}
                          aria-pressed={skillViewMode === "grouped"}
                          onClick={() => setSkillViewMode("grouped")}
                        >
                          {t("Grouped")}
                        </button>
                        <button
                          type="button"
                          className={styles.viewSwitchBtn}
                          aria-pressed={skillViewMode === "flat"}
                          onClick={() => setSkillViewMode("flat")}
                        >
                          {t("Flat")}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {group === "skill" &&
                activeFeatureFilter === "all" &&
                skillViewMode === "grouped" &&
                groupedVisibleSkills.length > 1 ? (
                  <div className={styles.featureGroups}>
                    {groupedVisibleSkills.map(({ feature, skills: list }) => (
                      <details
                        key={feature.id}
                        open
                        className={styles.featureSection}
                        data-feature-group={feature.id}
                      >
                        <summary className={styles.featureSummary}>
                          <ChevronDownIcon size={15} />
                          <span className={styles.featureSummaryTitle}>
                            {t(feature.label)}
                          </span>
                          <span className={styles.partialBadge}>
                            {list.length}
                          </span>
                          <span className={styles.featureSummaryDesc}>
                            {t(feature.description)}
                          </span>
                          {canDirectRemoveSkill && list.length > 1 ? (
                            <button
                              type="button"
                              className={`${styles.groupRemoveBtn} ${
                                confirmRemoveGroup === feature.id
                                  ? styles.dangerBtn
                                  : ""
                              }`}
                              disabled={removingGroup !== null}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                armRemoveGroup(feature.id, list);
                              }}
                            >
                              <TrashIcon size={12} />
                              {removingGroup === feature.id
                                ? t("Removing group…")
                                : confirmRemoveGroup === feature.id
                                  ? t("Confirm remove ({count})", {
                                      count: list.length,
                                    })
                                  : t("Remove group")}
                            </button>
                          ) : null}
                        </summary>
                        <div className={styles.featureSectionBody}>
                          <div className={styles.grid}>
                            {list.map((skill) => renderSkillCard(skill, false))}
                          </div>
                        </div>
                      </details>
                    ))}
                  </div>
                ) : (
                  <div className={styles.grid}>
                    {displayedSkills.map((skill) =>
                      renderSkillCard(skill, activeFeatureFilter === "all"),
                    )}
                  </div>
                )}
              </section>
            )}
            {reviewed.length > 0 && (
              <section className={styles.group}>
                <h3>{t("Available to install")}</h3>
                <div className={styles.grid}>
                  {reviewed.map((entry) => {
                    const target = entry.target;
                    const entryKey = entry.repo + "/" + entry.name;
                    const entryStatus = entryInstallStatus(entry);
                    const directSkillInstall =
                      target.kind === "skill" && canDirectInstallSkill;
                    const available =
                      target.kind === "skill"
                        ? canDirectInstallSkill || canReviewSkills
                        : canAddConnectors;
                    const isEntryInstalling = skillInstallingKey === entryKey;
                    return (
                      <details key={entryKey} className={styles.entry}>
                        <summary className={styles.row}>
                          <PluginIcon name={entry.name} kind={group} />
                          <span className={styles.info}>
                            <strong>{entry.name}</strong>
                            <span>{entry.description}</span>
                          </span>
                          {entryStatus.installedCount > 0 &&
                          entryStatus.totalCount > 1 ? (
                            <span className={styles.partialBadge}>
                              {entryStatus.installedCount}/
                              {entryStatus.totalCount}
                            </span>
                          ) : (
                            <PlusIcon size={18} />
                          )}
                        </summary>
                        <div className={styles.details}>
                          <p>{entry.description}</p>{" "}
                          <dl>
                            {entry.skills.length > 0 ? (
                              <>
                                <dt>{t("Skills included")}</dt>
                                <dd>{entry.skills.join(", ")}</dd>
                              </>
                            ) : null}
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
                              disabled={
                                directSkillInstall &&
                                skillInstallingKey !== null
                              }
                              onClick={() => {
                                if (
                                  directSkillInstall &&
                                  target.kind === "skill"
                                ) {
                                  void installSkillFromUrl(
                                    target.repo,
                                    target.commit,
                                    entryKey,
                                  );
                                } else {
                                  onSelect(target);
                                }
                              }}
                            >
                              {directSkillInstall
                                ? isEntryInstalling
                                  ? t("Installing…")
                                  : t("Install")
                                : group === "skill"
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
                          {skillInstallError?.key === entryKey ? (
                            <p role="alert" className={styles.skillError}>
                              {skillInstallError.text}
                            </p>
                          ) : null}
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
                <button
                  type="button"
                  onClick={() => {
                    setInventoryAttempt((n) => n + 1);
                    setRegistryAttempt((n) => n + 1);
                  }}
                >
                  {t("Try again")}
                </button>
              )}
              {!(
                visibleServers.length ||
                visibleOfficialExtensions.length ||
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

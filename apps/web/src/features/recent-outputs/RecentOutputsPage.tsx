import { useEffect, useMemo, useRef, useState } from "react";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octospace-client/protocol";
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  PlusIcon,
  SearchIcon,
} from "../../ui/Icon.tsx";
import { CloseIcon, RefreshIcon } from "../../ui/ShellIcons.tsx";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { useOutsideDismiss } from "../product-controls/SessionControlBar.tsx";
import type { TaskTemplate } from "../templates/task-templates.ts";
import {
  TemplatePreview,
  type TemplateUseSource,
} from "../templates/TaskTemplateHome.tsx";
import {
  formatTypeLabel,
  type RecentOutputRecord,
  type RecentOutputSession,
} from "./recent-outputs-model.ts";
import {
  fileDate,
  fileKinds,
  locationKey,
  matchesTerms,
  parentFolder,
  rootKey,
  spaceTitle,
  suggestedFile,
  type SpaceFile,
  type SpaceTab,
} from "./space-model.ts";
import { SpaceGlyph, TemplateArt } from "./SpaceIcons.tsx";
import { SpacePreview, SpaceThumbnail } from "./SpacePreview.tsx";
import { useSpaceFiles } from "./use-space-files.ts";
import styles from "./RecentOutputsPage.module.css";

export interface RecentOutputsPageProps {
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities;
  sessions: readonly RecentOutputSession[];
  profileId: string;
  onBack: () => void;
  onOpenSourceSession: (record: RecentOutputRecord) => Promise<boolean>;
  onOpenMediaStudio?: ((kind: "podcast" | "video") => void) | undefined;
  initialSelectedId?: string | undefined;
  catalog: readonly TaskTemplate[];
  workspaceName?: string | undefined;
  canCreate: boolean;
  onUseTemplate: (template: TaskTemplate, by: TemplateUseSource) => void;
}

const tabs = {
  suggested: "Suggested",
  all: "All",
  folders: "Folders",
  ...fileKinds,
} as const;
const sorts = {
  newest: "Newest first",
  oldest: "Oldest first",
  name: "File name",
} as const;
function tabGroup(tab: SpaceTab) {
  if (!(tab in fileKinds)) return "main";
  if (tab === "research" || tab === "slides" || tab === "site")
    return "featured";
  return "more";
}
function otherLabel(file: SpaceFile) {
  const type = formatTypeLabel(file.reference, file.kind);
  return type.literal ?? type.key;
}
function fileSize(bytes: number | undefined) {
  if (bytes === undefined) return "";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.ceil(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}
function mediaDurationLabel(sec: number | undefined) {
  if (sec === undefined || !Number.isFinite(sec) || sec <= 0) return "";
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const total = Math.round(sec);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function RecentOutputsPage({
  client,
  capabilities,
  sessions,
  profileId,
  onBack,
  onOpenSourceSession,
  onOpenMediaStudio,
  initialSelectedId,
  catalog,
  workspaceName,
  canCreate,
  onUseTemplate,
}: RecentOutputsPageProps) {
  const t = useUiText();
  const { language } = usePreferences();
  const locale = language === "zh" ? "zh-CN" : "en-US";
  const [tab, setTab] = useState<SpaceTab>(
    initialSelectedId ? "all" : "suggested",
  );
  const [query, setQuery] = useState("");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [sort, setSort] = useState<keyof typeof sorts>("newest");
  const [includeSources, setIncludeSources] = useState(false);
  const [onlyDelivered, setOnlyDelivered] = useState(false);
  const [workspace, setWorkspace] = useState("");
  const [folder, setFolder] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(
    initialSelectedId ?? null,
  );
  const [menu, setMenu] = useState<"filter" | "create" | null>(null);
  const [showTemplates, setShowTemplates] = useState(true);
  const [gallery, setGallery] = useState(false);
  const [preview, setPreview] = useState<TaskTemplate | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const filterRoot = useRef<HTMLDivElement>(null);
  const createRoot = useRef<HTMLDivElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  useOutsideDismiss(menu === "filter", filterRoot, () => setMenu(null));
  useOutsideDismiss(menu === "create", createRoot, () => setMenu(null));
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  const { page, loading, failed, refresh, loadMore } = useSpaceFiles(
    client,
    capabilities,
    sessions,
    profileId,
  );
  const file = page?.files.find((item) => item.id === selected);
  const activeFilters = Boolean(
    workspace || onlyDelivered || sort !== "newest",
  );
  const featured = catalog.filter((template) => template.output);
  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale],
  );
  const relative = useMemo(
    () =>
      new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" }),
    [locale],
  );
  const when = (ms: number | null) => {
    if (ms === null) return "";
    const minutes = Math.floor((Date.now() - ms) / 60000);
    if (minutes < 1) return t("Just now");
    if (minutes < 60) return relative.format(-minutes, "minute");
    if (minutes < 1440)
      return relative.format(-Math.floor(minutes / 60), "hour");
    if (minutes < 7 * 1440)
      return relative.format(-Math.floor(minutes / 1440), "day");
    return new Date(ms).toLocaleDateString(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };
  const roots = useMemo(
    () =>
      new Map(
        (page?.files ?? []).map((item) => [
          rootKey(item),
          item.origin === "podcast"
            ? language === "zh"
              ? "播客工作室"
              : t("Podcast Studio")
            : item.origin === "video"
              ? language === "zh"
                ? "视频工作室"
                : t("Video Studio")
              : item.profileId +
                " · " +
                (item.workspaceRoot || item.workspaceLabel),
        ]),
      ),
    [language, page, t],
  );
  const matching = useMemo(() => {
    const entries = (page?.files ?? []).filter((item) => {
      if (workspace && rootKey(item) !== workspace) return false;
      if (onlyDelivered && item.origin !== "delivery") return false;
      if (tab === "suggested" && !query.trim() && !suggestedFile(item))
        return false;
      if (
        tab !== "suggested" &&
        tab !== "all" &&
        tab !== "folders" &&
        item.group !== tab
      )
        return false;
      if (tab === "folders" && folder && locationKey(item) !== folder)
        return false;
      const context = page?.sessions.get(item.sessionId);
      return matchesTerms(query, [
        item.path,
        item.name,
        item.mediaTitle,
        item.mediaSummary,
        item.workspaceLabel,
        item.profileId,
        otherLabel(item),
        fileKinds[item.group],
        t(fileKinds[item.group]),
        item.origin === "delivery" ? context?.title : null,
      ]);
    });
    const collator = new Intl.Collator(locale, {
      numeric: true,
      sensitivity: "base",
    });
    return entries.sort((a, b) => {
      const x = fileDate(a),
        y = fileDate(b);
      if (sort !== "name" && x !== y) {
        if (x === null) return 1;
        if (y === null) return -1;
        return sort === "newest" ? y - x : x - y;
      }
      return collator.compare(a.path, b.path);
    });
  }, [page, tab, query, sort, locale, t, workspace, onlyDelivered, folder]);
  const folders = useMemo(() => {
    const grouped = new Map<string, SpaceFile[]>();
    if (tab === "folders" && !folder)
      for (const item of matching) {
        const key = locationKey(item);
        const list = grouped.get(key);
        if (list) list.push(item);
        else grouped.set(key, [item]);
      }
    return grouped;
  }, [matching, tab, folder]);
  const activeFolder =
    folder && page?.files.find((item) => locationKey(item) === folder);
  const switchTab = (next: SpaceTab) => {
    setTab(next);
    setIncludeSources(false);
    setFolder(null);
    setGallery(false);
    setMenu(null);
  };
  const clear = () => {
    setWorkspace("");
    setOnlyDelivered(false);
    setQuery("");
    switchTab("all");
  };
  const openGallery = () => {
    setMenu(null);
    setQuery("");
    setGallery(true);
  };
  const isSearching = Boolean(query.trim());
  const starter =
    canCreate && !isSearching && !onlyDelivered && !workspace
      ? featured.find((template) => template.output === tab)
      : undefined;
  const sourceCount =
    !isSearching && (tab === "research" || tab === "site")
      ? matching.filter((item) => item.support).length
      : 0;
  const visibleFiles =
    sourceCount && !includeSources
      ? matching.filter((item) => !item.support)
      : matching;
  const visibleTemplates = gallery
    ? catalog.filter((template) =>
        matchesTerms(query, [
          template.copy[language].title,
          template.copy[language].summary,
        ]),
      )
    : [];
  const templateTitle = (template: TaskTemplate) =>
    template.copy[language].title;
  const toggleMenu = (next: "create" | "filter") =>
    setMenu(menu === next ? null : next);

  return (
    <div
      className={styles.scroll}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || preview || file) return;
        if (menu) {
          e.preventDefault();
          (menu === "create" ? createButton : filterButton).current?.focus();
          setMenu(null);
        } else if (query) setQuery("");
        else if (gallery) setGallery(false);
        else if (folder) setFolder(null);
      }}
    >
      <section className={styles.page} aria-label={t("Library")}>
        <header className={styles.heading}>
          <button
            type="button"
            className={styles.back}
            aria-label={t("Back")}
            data-tip={t("Back")}
            data-tip-side="bottom"
            onClick={() => {
              if (gallery) {
                setGallery(false);
                setQuery("");
              } else if (folder) setFolder(null);
              else onBack();
            }}
          >
            <ArrowLeftIcon size={18} />
          </button>
          <h2 ref={heading} tabIndex={-1}>
            {t(gallery ? "Templates" : "Library")}
          </h2>
          <label className={styles.search}>
            <SearchIcon size={17} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(gallery ? "Search templates" : "Search library")}
              aria-label={t(gallery ? "Search templates" : "Search library")}
            />
          </label>
          {canCreate && catalog.length > 0 && !gallery && (
            <div ref={createRoot} className={styles.menuRoot}>
              <button
                ref={createButton}
                className={styles.create}
                type="button"
                aria-expanded={menu === "create"}
                onClick={() => toggleMenu("create")}
              >
                <PlusIcon size={17} />
                {t("Create")}
              </button>
              {menu === "create" && (
                <div className={styles.popover}>
                  {featured.map((template) => (
                    <button
                      type="button"
                      key={template.id}
                      onClick={() => {
                        setMenu(null);
                        setPreview(template);
                      }}
                    >
                      <SpaceGlyph name={template.output!} />
                      {templateTitle(template)}
                    </button>
                  ))}
                  <button type="button" onClick={openGallery}>
                    <SpaceGlyph name="grid" />
                    {t("Browse all templates")}
                  </button>
                </div>
              )}
            </div>
          )}
          {!gallery && (
            <button
              type="button"
              className={styles.icon}
              data-tip={t("Refresh")}
              data-tip-side="bottom"
              aria-label={t("Refresh")}
              onClick={refresh}
              disabled={loading}
            >
              <RefreshIcon size={18} />
            </button>
          )}
        </header>
        {!gallery && (
          <div className={styles.tools}>
            <nav aria-label={t("File categories")} className={styles.tabs}>
              {(Object.keys(tabs) as SpaceTab[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  data-group={tabGroup(key)}
                  aria-pressed={tab === key}
                  onClick={(e) => {
                    switchTab(key);
                    e.currentTarget.scrollIntoView({
                      block: "nearest",
                      inline: "nearest",
                    });
                  }}
                >
                  {t(tabs[key])}
                </button>
              ))}
            </nav>
            <label className={styles.category} data-group={tabGroup(tab)}>
              <span className={styles.chooseType}>{t("File type")}</span>
              <span className={styles.smallCategory}>{t(tabs[tab])}</span>
              <ChevronDownIcon />
              <select
                aria-label={t("File categories")}
                value={tab}
                onChange={(event) => switchTab(event.target.value as SpaceTab)}
              >
                {(Object.keys(tabs) as SpaceTab[]).map((key) => (
                  <option value={key} key={key}>
                    {t(tabs[key])}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.view}>
              <div ref={filterRoot} className={styles.menuRoot}>
                <button
                  type="button"
                  ref={filterButton}
                  className={styles.icon}
                  data-tip={t("Sort and filter")}
                  data-tip-side="bottom"
                  aria-label={t("Sort and filter")}
                  aria-expanded={menu === "filter"}
                  data-active={activeFilters}
                  onClick={() => toggleMenu("filter")}
                >
                  <SpaceGlyph name="filter" />
                </button>
                {menu === "filter" && (
                  <div className={styles.popover}>
                    <strong>{t("Sort by")}</strong>
                    {(Object.keys(sorts) as (keyof typeof sorts)[]).map(
                      (key) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={key === sort}
                          onClick={() => {
                            setSort(key);
                            setMenu(null);
                          }}
                        >
                          {t(sorts[key])}
                          {key === sort && <CheckIcon size={16} />}
                        </button>
                      ),
                    )}
                    <hr />
                    {roots.size > 1 && (
                      <label>
                        {t("Workspace")}
                        <select
                          value={workspace}
                          onChange={(e) => {
                            setWorkspace(e.target.value);
                            setFolder(null);
                          }}
                        >
                          <option value="">{t("All workspaces")}</option>
                          {[...roots].map(([id, name]) => (
                            <option key={id} value={id}>
                              {name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <button
                      type="button"
                      aria-pressed={onlyDelivered}
                      onClick={() => {
                        setOnlyDelivered(!onlyDelivered);
                        setMenu(null);
                      }}
                    >
                      {t("Attached to replies")}
                      {onlyDelivered && <CheckIcon size={16} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSort("newest");
                        setWorkspace("");
                        setOnlyDelivered(false);
                        setMenu(null);
                      }}
                    >
                      {t("Reset filters")}
                    </button>
                  </div>
                )}
              </div>
              <span className={styles.divider} />
              {(["grid", "list"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={styles.icon}
                  aria-label={t(key === "grid" ? "Grid view" : "List view")}
                  data-tip={t(key === "grid" ? "Grid view" : "List view")}
                  data-tip-side="bottom"
                  aria-pressed={layout === key}
                  onClick={() => setLayout(key)}
                >
                  <SpaceGlyph name={key} />
                </button>
              ))}
            </div>
          </div>
        )}
        {gallery ? (
          <div className={styles.gallery}>
            {visibleTemplates.map((template) => (
              <button
                type="button"
                key={template.id}
                onClick={() => setPreview(template)}
              >
                <SpaceGlyph
                  name={
                    template.category === "code"
                      ? "code"
                      : template.category === "office"
                        ? "document"
                        : "research"
                  }
                />
                <strong>{templateTitle(template)}</strong>
                <span>{template.copy[language].summary}</span>
              </button>
            ))}
            {visibleTemplates.length === 0 && <p>{t("No matches found.")}</p>}
          </div>
        ) : (
          <>
            {canCreate &&
              featured.length > 0 &&
              tab === "suggested" &&
              !isSearching &&
              showTemplates && (
                <section className={styles.starters}>
                  <header>
                    <h3>{t("Start with a template")}</h3>
                    <button
                      type="button"
                      aria-label={t("Hide templates")}
                      onClick={() => setShowTemplates(false)}
                    >
                      <CloseIcon size={13} />
                    </button>
                  </header>
                  <div className={styles.cards}>
                    {featured.map((template) => (
                      <button
                        key={template.id}
                        type="button"
                        title={template.copy[language].summary}
                        onClick={() => setPreview(template)}
                        aria-haspopup="dialog"
                      >
                        <TemplateArt kind={template.output!} />
                        <strong>{templateTitle(template)}</strong>
                        <span>
                          {template.output === "research"
                            ? t("Report template")
                            : template.output === "slides"
                              ? t("Slides template")
                              : t("Site template")}
                        </span>
                      </button>
                    ))}
                    <button type="button" onClick={openGallery}>
                      <TemplateArt kind="gallery" />
                      <strong>{t("Browse all templates")}</strong>
                    </button>
                  </div>
                </section>
              )}
            {activeFolder && (
              <button
                type="button"
                className={styles.crumb}
                onClick={() => setFolder(null)}
              >
                <ArrowLeftIcon size={16} />
                {parentFolder(activeFolder.path) || activeFolder.workspaceLabel}
              </button>
            )}
            {(onlyDelivered || workspace) && (
              <div className={styles.filters}>
                {workspace && (
                  <button type="button" onClick={() => setWorkspace("")}>
                    {roots.get(workspace)}
                    <CloseIcon size={12} />
                  </button>
                )}
                {onlyDelivered && (
                  <button type="button" onClick={() => setOnlyDelivered(false)}>
                    {t("Attached to replies")}
                    <CloseIcon size={12} />
                  </button>
                )}
              </div>
            )}
            {sourceCount > 0 && (
              <div className={styles.sourceOption}>
                <button
                  type="button"
                  aria-pressed={includeSources}
                  onClick={() => setIncludeSources((include) => !include)}
                >
                  {includeSources && <CheckIcon size={14} />}
                  {t("Include source files")} · {sourceCount}
                </button>
              </div>
            )}
            {visibleFiles.length > 0 && (
              <ul
                className={styles.files}
                data-view={layout}
                aria-label={t("Files in library")}
              >
                {folders.size > 0
                  ? [...folders].map(([key, items]) => {
                      const item = items[0]!;
                      const path = parentFolder(item.path);
                      return (
                        <li key={key}>
                          <button
                            type="button"
                            className={styles.fileRow}
                            onClick={() => setFolder(key)}
                          >
                            <span
                              className={styles.fileIcon}
                              data-kind="folder"
                            >
                              <SpaceGlyph name="folder" />
                            </span>
                            <span className={styles.info}>
                              <strong>
                                {path.split("/").at(-1) || item.workspaceLabel}
                              </strong>
                              <span>
                                {path && parentFolder(path)
                                  ? parentFolder(path) + " · "
                                  : ""}
                                {t("{count} files", { count: items.length })}
                              </span>
                            </span>
                            <span
                              className={styles.workspace}
                              title={item.workspaceRoot}
                            >
                              {item.workspaceLabel}
                            </span>
                          </button>
                        </li>
                      );
                    })
                  : visibleFiles.map((item) => {
                      const updated = fileDate(item);
                      const title = spaceTitle(item);
                      const label = otherLabel(item);
                      const info = [
                        t(label),
                        mediaDurationLabel(item.durationSec),
                        when(updated),
                        fileSize(item.sizeBytes),
                      ]
                        .filter(Boolean)
                        .join(" · ");
                      const locationLabel =
                        item.origin === "podcast"
                          ? language === "zh"
                            ? "播客工作室"
                            : t("Podcast Studio")
                          : item.origin === "video"
                            ? language === "zh"
                              ? "视频工作室"
                              : t("Video Studio")
                            : (roots.size > 1 && parentFolder(item.path)
                                ? item.workspaceLabel + " / "
                                : "") +
                              (parentFolder(item.path) || item.workspaceLabel);
                      return (
                        <li
                          key={item.id}
                          data-library-file-origin={item.origin}
                        >
                          <button
                            type="button"
                            className={styles.fileRow}
                            title={item.path}
                            onClick={() => setSelected(item.id)}
                            aria-haspopup="dialog"
                          >
                            <span
                              className={styles.fileIcon}
                              data-kind={item.group}
                            >
                              <SpaceGlyph name={item.group} />
                              {layout === "grid" && <span>{t(label)}</span>}
                              {layout === "grid" &&
                                item.kind === "image" &&
                                item.sizeBytes !== undefined &&
                                item.sizeBytes <= 2 * 1024 * 1024 && (
                                  <SpaceThumbnail
                                    client={client}
                                    capabilities={capabilities}
                                    file={item}
                                  />
                                )}
                            </span>
                            <span className={styles.info}>
                              <strong>{title}</strong>
                              <span
                                title={
                                  updated === null
                                    ? undefined
                                    : dateFormat.format(updated)
                                }
                              >
                                {!item.mediaTitle &&
                                  !item.name.startsWith(title) &&
                                  item.name + " · "}
                                {info}
                              </span>
                            </span>
                            <span
                              className={styles.workspace}
                              title={
                                item.origin === "delivery"
                                  ? page?.sessions.get(item.sessionId)?.title ||
                                    item.workspaceLabel
                                  : locationLabel
                              }
                            >
                              <SpaceGlyph name="folder" size={15} />
                              <bdi>{locationLabel}</bdi>
                            </span>
                          </button>
                        </li>
                      );
                    })}
              </ul>
            )}
            {(failed || Boolean(page?.failed)) && (
              <p className={styles.notice} role="status">
                {t("Some files could not be listed.")}{" "}
                <button type="button" onClick={refresh}>
                  {t("Retry")}
                </button>
              </p>
            )}
            {loading ? (
              <p className={styles.notice} role="status">
                {t("Loading files…")}
              </p>
            ) : (
              !visibleFiles.length &&
              !failed && (
                <div className={styles.empty}>
                  <SpaceGlyph
                    name={
                      isSearching
                        ? "folder"
                        : tab in fileKinds
                          ? (tab as SpaceFile["group"])
                          : "folder"
                    }
                    size={32}
                  />
                  <strong>
                    {t(
                      isSearching
                        ? "No matches found."
                        : "No files in this view",
                    )}
                  </strong>
                  {starter && (
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      className={styles.create}
                      onClick={() => setPreview(starter)}
                    >
                      <PlusIcon size={16} />
                      {starter.output === "slides"
                        ? t("Create a presentation")
                        : starter.output === "research"
                          ? t("Start a research report")
                          : t("Create a website")}
                    </button>
                  )}
                  {page?.files.length ? (
                    <button type="button" onClick={clear}>
                      {t("View all files")}
                    </button>
                  ) : (
                    <p>
                      {t(
                        "Reports, slides, sites and other workspace files will appear here.",
                      )}
                    </p>
                  )}
                </div>
              )
            )}
            {page?.more && !loading && (
              <button type="button" className={styles.more} onClick={loadMore}>
                {t("Load more files")}
              </button>
            )}
          </>
        )}
        {preview && (
          <TemplatePreview
            preview={preview}
            language={language}
            workspaceName={workspaceName}
            onClose={() => setPreview(null)}
            onUse={onUseTemplate}
          />
        )}
        {file && (
          <SpacePreview
            key={file.id}
            file={file}
            client={client}
            capabilities={capabilities}
            sessionTitle={
              file.origin === "delivery"
                ? page?.sessions.get(file.sessionId)?.title
                : undefined
            }
            onOpenSourceSession={onOpenSourceSession}
            onOpenMediaStudio={onOpenMediaStudio}
            onClose={() => setSelected(null)}
          />
        )}
      </section>
    </div>
  );
}

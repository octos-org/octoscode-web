import { useSessionHistorySearch } from "./use-session-history-search.ts";
import type { OctosUiClient } from "@octos-org/octospace-client/protocol";
/**
 * Product sidebar adapted from DeepSeek Harness' sidebar/workspace browser.
 * Source revision: b150a551b8d465e31e418e1b2eaf5e79bbb7d28e
 * Copyright (c) 2026 DeepSeek. Licensed under the MIT License.
 * See ../../../../../THIRD_PARTY_NOTICES.md.
 *
 * This component intentionally owns presentation state only (search and local
 * "show more" disclosure). Workspace, session, selection, and product actions
 * arrive through props so the Octos protocol adapter remains outside the UI.
 */
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import {
  CheckIcon,
  CronIcon,
  FileIcon,
  GearIcon,
  SearchIcon,
  SlidersIcon,
  BookOpenIcon,
  MoonIcon,
  PluginsIcon,
  SpaceIcon,
  SunIcon,
  PencilIcon,
} from "../../ui/Icon.tsx";
import { OctopusLogo } from "../../ui/OctopusLogo.tsx";
import { CloseIcon, HelpIcon, MoreIcon } from "../../ui/ShellIcons.tsx";
import { svgProps } from "../../ui/svg-props.ts";
import { CloudIcon } from "../../ui/ShellIcons.tsx";
import { isDotWindow } from "../connection/dot.ts";
import styles from "./ProductSidebar.module.css";
import {
  DeleteSessionDialog,
  SessionActionsMenu,
  SessionRenameField,
  type SessionRowActions,
} from "./SessionActions.tsx";
import { SessionTagsDialog } from "./SessionTagsDialog.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { sessionMatchesQuery } from "./session-search.ts";
import type { RowError } from "../error/failure.ts";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import type { BulkRow, SessionBulkActions } from "./SessionBulkBar.tsx";
import type { SharedWorkspace } from "@octos-org/octospace-client/team";
import { sharedWorkspaceFor } from "../team/shared-workspaces.ts";

// N77: only a sidebar that picks sessions loads the batch actions. Not
// React.lazy: a new Suspense boundary holds its reveal for 300 ms, so the bar
// would trail the checkboxes it acts on.
let bulkBarModule: typeof import("./SessionBulkBar.tsx") | undefined;
const loadBulkBar = () =>
  import("./SessionBulkBar.tsx").then((module) => (bulkBarModule = module));

type ProductSessionStatus =
  "idle" | "running" | "waiting" | "completed" | "attention" | "failed";

export type ProductSidebarViewMode = "grouped" | "flat";
export type ProductSidebarOrderMode = "manual" | "updated" | "oldest";

export interface ProductSidebarSession {
  id: string;
  title: string;
  lastPrompt?: string | null | undefined;
  blank?: boolean | undefined;
  opening?: boolean;
  /** Last-opened time, as epoch milliseconds or an ISO timestamp. */
  updatedAt?: number | string | undefined;
  updatedLabel?: string | undefined;
  status?: ProductSessionStatus | undefined;
  statusLabel?: string | undefined;
  /** N91: browser-local pin & tag preferences. */
  pinned?: boolean | undefined;
  tags?: readonly string[] | undefined;
}

export interface ProductSidebarWorkspace {
  id: string;
  label: string;
  path?: string | undefined;
  searchRoot?: string | undefined;
  expanded?: boolean | undefined;
  sessionCatalogStatus?:
    | "unknown"
    | "loading"
    | "loaded"
    | "error"
    | "current-only"
    | "known-only"
    | undefined;
  sessionCatalogError?: string | undefined;
  sessions: readonly ProductSidebarSession[];
}

export interface ProductSidebarProps {
  activity?: ReactNode;
  collapsed: boolean;
  workspaces: readonly ProductSidebarWorkspace[];
  selectedSessionId: string | null;
  loading?: boolean;
  error?: string | null;
  brandName?: string;
  cloudAddress?: string | undefined;
  sessionLimit?: number;
  settingsActive?: boolean;
  onDiscover?: () => void;
  onNotebook?: (() => void) | undefined;
  notebookActive?: boolean;
  notebookBusy?: boolean;
  podcastAvailable?: boolean;
  podcastActive?: boolean;
  podcastBusy?: boolean;
  podcastLiveLabel?: string | undefined;
  podcastPlaying?: boolean;
  onPodcast?: (() => void) | undefined;
  videoAvailable?: boolean;
  videoActive?: boolean;
  videoBusy?: boolean;
  onVideo?: (() => void) | undefined;
  voiceAvailable?: boolean;
  voiceActive?: boolean;
  voiceLive?: boolean;
  onVoice?: (() => void) | undefined;
  discoverActive?: boolean;
  recentOutputsAvailable?: boolean;
  recentOutputsActive?: boolean;
  onRecentOutputs?: (() => void) | undefined;
  goalsAvailable?: boolean;
  goalsActive?: boolean;
  onGoals?: (() => void) | undefined;
  onSharedWorkspaces?: (() => void) | undefined;
  sharedByRoot?: ReadonlyMap<string, SharedWorkspace> | undefined;
  /** N86: opens the search palette, the Ctrl+K of a phone. */
  onSearchEverything?: (() => void) | undefined;
  /** Monotonic presentation intent from the /sessions command. */
  searchRequest?: number;
  historyClient?: OctosUiClient | null | undefined;
  historyAuthority?: string | undefined;
  historyProfile?: string | undefined;
  sessionCreationAvailable?: boolean;
  /**
   * The Chat / Code switch, shown above the brand (two-modes flag). Absent:
   * nothing changes.
   */
  modeSwitch?: ReactNode;
  /**
   * Chat lists its chats flat and has no folders: no New session or Add
   * workspace here, and no grouping options; `onNewChat` adds New chat.
   */
  chatMode?: boolean;
  /** Chat only: starts a new chat in its own folder (two-modes T-D). */
  onNewChat?: (() => void) | undefined;
  viewMode?: ProductSidebarViewMode | undefined;
  orderMode?: ProductSidebarOrderMode | undefined;
  onCollapsedChange: (collapsed: boolean) => void;
  onNewSession: (workspaceId?: string) => void;
  onAddWorkspace: () => void;
  onViewModeChange?: ((viewMode: ProductSidebarViewMode) => void) | undefined;
  onOrderModeChange?:
    ((orderMode: ProductSidebarOrderMode) => void) | undefined;
  onWorkspaceExpandedChange: (workspaceId: string, expanded: boolean) => void;
  onSessionSelect: (sessionId: string) => void;
  /**
   * Renames a session row. Resolves to the error to show beside the field,
   * or null once the server accepted the title. Absent: no Rename action.
   */
  onSessionRename?:
    | ((sessionId: string, title: string) => Promise<RowError | null>)
    | undefined;
  /**
   * Deletes a session row after the user confirmed. Resolves to the error to
   * show in the dialog, or null once the server deleted it. Absent: no
   * Delete action.
   */
  onSessionDelete?:
    ((sessionId: string) => Promise<RowError | null>) | undefined;
  /** Opens the full conversation export dialog (Copy / Markdown / PDF) for a row. */
  onSessionExport?: ((sessionId: string, title: string) => void) | undefined;
  /** N91: browser-local pin and tag preference handlers. */
  onTogglePin?: ((sessionId: string) => void) | undefined;
  onAddTag?: ((sessionId: string, tag: string) => void) | undefined;
  onRenameTag?:
    ((sessionId: string, oldTag: string, newTag: string) => void) | undefined;
  onRemoveTag?: ((sessionId: string, tag: string) => void) | undefined;
  /** N77: archive, delete and export picked sessions. Absent: no Select. */
  bulk?: SessionBulkActions | undefined;
  /** Sessions archived in this browser, and where to find them again. */
  archivedCount?: number;
  onOpenArchived?: (() => void) | undefined;
  /** Opens Help: starting a task, getting files back, and shortcuts. */
  onHelp?: (() => void) | undefined;
  onSettings: () => void;
  onRetry?: () => void;
  /** Integrated Sources tab inside the far-left sidebar (desktop Notebook). */
  sourcesTab?: "sessions" | "sources" | undefined;
  onSourcesTabChange?: ((tab: "sessions" | "sources") => void) | undefined;
  sourcesBadge?: string | undefined;
  sourcesContent?: ReactNode | undefined;
  /** Quick language & theme toggles placed in the top-left sidebar header. */
  language?: "en" | "zh" | undefined;
  onToggleLanguage?: (() => void) | undefined;
  darkTheme?: boolean | undefined;
  onToggleTheme?: (() => void) | undefined;
}

interface SearchResult {
  session: ProductSidebarSession;
  workspace: ProductSidebarWorkspace;
}

const DEFAULT_SESSION_LIMIT = 5;
// Search results and the one-list view build this many rows at a time. With
// hundreds of listed sessions, building every row took more than 300 ms on
// a phone (N70).
const LIST_PAGE = 50;
const PINNED_FILTER = "__pinned__";
const MAX_VISIBLE_ROW_TAGS = 2;

interface ProductSidebarViewOptionsMenuProps {
  viewMode: ProductSidebarViewMode;
  orderMode: ProductSidebarOrderMode;
  onViewModeChange: (viewMode: ProductSidebarViewMode) => void;
  onOrderModeChange: (orderMode: ProductSidebarOrderMode) => void;
  onSelectComplete?: (() => void) | undefined;
}

export function ProductSidebar({
  activity,
  collapsed,
  workspaces,
  selectedSessionId,
  loading = false,
  error = null,
  brandName = isDotWindow ? "Octo" : "OctoSpace",
  cloudAddress,
  sessionLimit = DEFAULT_SESSION_LIMIT,
  settingsActive = false,
  onDiscover,
  onNotebook,
  notebookActive,
  notebookBusy = false,
  podcastAvailable = false,
  podcastActive = false,
  podcastBusy = false,
  podcastLiveLabel,
  podcastPlaying = false,
  onPodcast,
  videoAvailable = false,
  videoActive = false,
  videoBusy = false,
  onVideo,
  voiceAvailable = false,
  voiceActive = false,
  voiceLive = false,
  onVoice,
  discoverActive,
  recentOutputsAvailable = false,
  recentOutputsActive = false,
  onRecentOutputs,
  goalsAvailable = false,
  goalsActive = false,
  onGoals,
  onSharedWorkspaces,
  sharedByRoot,
  onSearchEverything,
  searchRequest = 0,
  historyClient,
  historyAuthority,
  historyProfile,
  sessionCreationAvailable: creationOffered = true,
  modeSwitch = null,
  chatMode = false,
  onNewChat,
  viewMode: controlledViewMode,
  orderMode: controlledOrderMode,
  onCollapsedChange,
  onNewSession,
  onAddWorkspace,
  onViewModeChange,
  onOrderModeChange,
  onWorkspaceExpandedChange,
  onSessionSelect,
  onSessionRename,
  onSessionDelete,
  onSessionExport,
  onTogglePin,
  onAddTag,
  onRenameTag,
  onRemoveTag,
  bulk,
  archivedCount = 0,
  onOpenArchived,
  onHelp,
  onSettings,
  onRetry,
  sourcesTab,
  onSourcesTabChange,
  sourcesBadge,
  sourcesContent,
  language,
  onToggleLanguage,
  darkTheme,
  onToggleTheme,
}: ProductSidebarProps) {
  const sessionCreationAvailable = creationOffered && !chatMode;
  const hasSourcesTab = Boolean(sourcesContent);
  const activeRegionTab =
    hasSourcesTab && sourcesTab === "sources" ? "sources" : "sessions";
  const t = useUiText();
  const [moreOpen, setMoreOpen] = useState(false);
  const accountLabel = historyProfile || t("Settings");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [viewOptionsOpen, setViewOptionsOpen] = useState(false);
  const [uncontrolledViewMode, setUncontrolledViewMode] =
    useState<ProductSidebarViewMode>("grouped");
  const [uncontrolledOrderMode, setUncontrolledOrderMode] =
    useState<ProductSidebarOrderMode>("manual");
  const [revealedWorkspaceIds, setRevealedWorkspaceIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [listPage, setListPage] = useState({ key: "", rows: LIST_PAGE });
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const viewOptionsButton = useRef<HTMLButtonElement>(null);
  const viewOptionsMenu = useRef<HTMLDivElement>(null);
  const treeRef = useRef<HTMLDivElement>(null);
  const viewOptionsMenuId = useId();
  // Roving focus via aria-activedescendant: the tree container keeps DOM
  // focus while Arrow keys move the active row (WAI-ARIA tree pattern).
  const [activeTreeItemId, setActiveTreeItemId] = useState<string | null>(null);
  const treeBodyRef = useRef<HTMLDivElement>(null);
  const sessionMenuId = useId();
  const [sessionMenu, setSessionMenu] = useState<{
    sessionId: string;
    anchor: HTMLElement;
    trigger: HTMLElement | null;
  } | null>(null);
  const [renaming, setRenaming] = useState<{
    sessionId: string;
    rowId: string;
    saving: boolean;
    error: RowError | null;
  } | null>(null);
  const [deleting, setDeleting] = useState<{
    sessionId: string;
    rowId: string;
    title: string;
    busy: boolean;
    error: RowError | null;
  } | null>(null);
  const [tagging, setTagging] = useState<{
    sessionId: string;
    rowId: string;
  } | null>(null);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [pinAnnouncement, setPinAnnouncement] = useState("");
  // A saved title shows at once; the server's list catches up on refresh.
  /** N77: the picked rows while selecting, or null when not selecting. */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [, setBulkBarLoaded] = useState(false);
  useEffect(() => {
    if (!picked || bulkBarModule) return;
    let live = true;
    loadBulkBar().then(
      () => live && setBulkBarLoaded(true),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [picked]);
  const SessionBulkBar = picked ? bulkBarModule?.SessionBulkBar : undefined;
  const selectButton = useRef<HTMLButtonElement>(null);
  const [titleOverrides, setTitleOverrides] = useState<
    ReadonlyMap<string, string>
  >(() => new Map());
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleSessionLimit = Math.max(1, Math.floor(sessionLimit));
  const viewMode = controlledViewMode ?? uncontrolledViewMode;
  const orderMode = controlledOrderMode ?? uncontrolledOrderMode;

  const changeViewMode = (next: ProductSidebarViewMode) => {
    if (controlledViewMode === undefined) setUncontrolledViewMode(next);
    onViewModeChange?.(next);
  };
  const changeOrderMode = (next: ProductSidebarOrderMode) => {
    if (controlledOrderMode === undefined) setUncontrolledOrderMode(next);
    onOrderModeChange?.(next);
  };

  const { hasPinned, availableTags } = useMemo(() => {
    let anyPinned = false;
    const tagMap = new Map<string, string>();
    for (const workspace of workspaces) {
      for (const session of workspace.sessions) {
        if (session.pinned) anyPinned = true;
        if (session.tags) {
          for (const tag of session.tags) {
            const folded = tag.toLocaleLowerCase();
            if (!tagMap.has(folded)) tagMap.set(folded, tag);
          }
        }
      }
    }
    const tags = [...tagMap.values()].sort((a, b) => a.localeCompare(b));
    return { hasPinned: anyPinned, availableTags: tags };
  }, [workspaces]);

  const matchesActiveFilter = useCallback(
    (session: ProductSidebarSession): boolean => {
      if (activeFilter === null) return true;
      if (activeFilter === PINNED_FILTER) return Boolean(session.pinned);
      const needle = activeFilter.toLocaleLowerCase();
      return Boolean(
        session.tags?.some((tag) => tag.toLocaleLowerCase() === needle),
      );
    },
    [activeFilter],
  );

  const needsFlatSessions =
    viewMode === "flat" || Boolean(normalizedQuery || activeFilter || picked);
  const flatSessions = useMemo<SearchResult[]>(() => {
    if (!needsFlatSessions) return [];
    const sessions = workspaces.flatMap((workspace) =>
      workspace.sessions
        .filter(matchesActiveFilter)
        .map((session) => ({ session, workspace })),
    );
    return orderSearchResults(sessions, orderMode);
  }, [matchesActiveFilter, needsFlatSessions, orderMode, workspaces]);

  const history = useSessionHistorySearch(
    historyClient,
    historyAuthority,
    historyProfile,
    workspaces,
    chatMode,
    searchOpen && !collapsed ? query.trim() : "",
  );
  const searchResults = useMemo<SearchResult[]>(() => {
    if (!normalizedQuery) return [];
    return flatSessions.filter(
      ({ session, workspace }) =>
        history.hits.has(session.id) ||
        sessionMatchesQuery(
          {
            title: titleOverrides.get(session.id) ?? session.title,
            lastPrompt: session.lastPrompt,
            workspaceLabel: workspace.label,
            workspacePath: workspace.path,
            tags: session.tags,
          },
          normalizedQuery,
        ),
    );
  }, [flatSessions, normalizedQuery, titleOverrides, history.hits]);
  const matchLabel = ({ session, workspace }: SearchResult) => {
    const hit = history.hits.get(session.id);
    if (hit?.matched === "assistant")
      return t("Assistant reply · {excerpt}", { excerpt: hit.excerpt });
    if (hit?.matched === "user")
      return t("Your message · {excerpt}", { excerpt: hit.excerpt });
    return session.lastPrompt?.toLocaleLowerCase().includes(normalizedQuery)
      ? `${session.lastPrompt} · ${workspace.label}`
      : workspace.label;
  };
  // A new query, filter, or view starts again from the first page.
  const listKey = `${normalizedQuery ? `search\n${normalizedQuery}` : viewMode}\n${activeFilter ?? ""}`;
  const listRows = listPage.key === listKey ? listPage.rows : LIST_PAGE;
  const showMoreRows = (visibleRows: number) =>
    setListPage({ key: listKey, rows: visibleRows + LIST_PAGE });
  const flatRows = Math.max(
    listRows,
    flatSessions.findIndex(({ session }) => session.id === selectedSessionId) +
      1,
  );
  function renderShowMoreRows(
    count: number,
    nextRowId: string,
    reveal: () => void,
  ) {
    const id = `tree-more-${nextRowId}`;
    return (
      <button
        id={id}
        type="button"
        role="treeitem"
        className={`${styles.showMore} ${activeTreeItemId === id ? styles.treeActive : ""}`}
        onClick={() => {
          treeRef.current?.focus();
          reveal();
          setActiveTreeItemId(nextRowId);
        }}
      >
        {t("Show {count} more", { count })}
      </button>
    );
  }
  const sessionsById = useMemo(
    () =>
      new Map(
        workspaces.flatMap((workspace) =>
          workspace.sessions.map((session) => [session.id, session] as const),
        ),
      ),
    [workspaces],
  );
  useEffect(() => {
    setTitleOverrides((current) => {
      const stale = [...current].filter(
        ([sessionId, title]) => sessionsById.get(sessionId)?.title !== title,
      );
      if (stale.length === current.size) return current;
      return new Map(stale);
    });
  }, [sessionsById]);
  const displayTitle = (session: ProductSidebarSession) =>
    titleOverrides.get(session.id) ?? session.title;
  const canManageTags = Boolean(onAddTag && onRenameTag && onRemoveTag);
  const rowActions = (
    session: ProductSidebarSession,
  ): SessionRowActions | null => {
    if (
      picked ||
      session.blank ||
      (!onTogglePin &&
        !canManageTags &&
        !onSessionRename &&
        !onSessionExport &&
        !onSessionDelete)
    )
      return null;
    const status = session.opening ? "running" : session.status;
    return {
      pin: onTogglePin ? (session.pinned ? "unpin" : "pin") : null,
      tags: canManageTags,
      rename: Boolean(onSessionRename),
      export: Boolean(onSessionExport),
      delete: !onSessionDelete
        ? null
        : status === "running" || status === "waiting"
          ? "running"
          : "available",
    };
  };

  /** Puts keyboard focus back on the tree with `rowId` as its active row. */
  const focusTreeRow = (rowId: string | null) => {
    if (rowId && document.getElementById(rowId)) setActiveTreeItemId(rowId);
    treeRef.current?.focus();
  };

  const openSessionMenu = (
    sessionId: string,
    anchor: HTMLElement,
    trigger: HTMLElement | null,
  ) => {
    if (sessionMenu?.sessionId === sessionId && sessionMenu.anchor === anchor) {
      setSessionMenu(null);
      return;
    }
    setActiveTreeItemId(anchor.id);
    setSessionMenu({ sessionId, anchor, trigger });
  };

  const closeSessionMenu = (restoreFocus: boolean) => {
    const menu = sessionMenu;
    setSessionMenu(null);
    if (!restoreFocus || !menu) return;
    if (menu.trigger?.isConnected && menu.trigger.offsetParent !== null) {
      menu.trigger.focus();
    } else {
      focusTreeRow(menu.anchor.id);
    }
  };

  const startRename = (sessionId: string, rowId: string) => {
    setSessionMenu(null);
    setActiveTreeItemId(rowId);
    setRenaming({ sessionId, rowId, saving: false, error: null });
  };

  /** Focus returns to the tree only if the field still had it. */
  const finishRename = (rowId: string) => {
    const row = document.getElementById(rowId);
    const hadFocus = Boolean(row?.contains(document.activeElement));
    setRenaming(null);
    if (hadFocus) focusTreeRow(rowId);
  };

  const saveRename = async (sessionId: string, title: string) => {
    if (!onSessionRename || !renaming) return;
    const { rowId } = renaming;
    setRenaming({ sessionId, rowId, saving: true, error: null });
    let error: RowError | null;
    try {
      error = await onSessionRename(sessionId, title);
    } catch {
      error = t("Could not rename this session.");
    }
    if (error) {
      setRenaming({ sessionId, rowId, saving: false, error });
      return;
    }
    setTitleOverrides((current) => new Map(current).set(sessionId, title));
    finishRename(rowId);
  };

  const startDelete = (sessionId: string, rowId: string) => {
    const session = sessionsById.get(sessionId);
    if (!session) return;
    setSessionMenu(null);
    setDeleting({
      sessionId,
      rowId,
      title: displayTitle(session),
      busy: false,
      error: null,
    });
  };

  const confirmDelete = async () => {
    if (!onSessionDelete || !deleting || deleting.busy) return;
    const target = deleting;
    setDeleting({ ...target, busy: true, error: null });
    let error: RowError | null;
    try {
      error = await onSessionDelete(target.sessionId);
    } catch {
      error = t("Could not delete this session.");
    }
    if (error) {
      setDeleting({ ...target, busy: false, error });
      return;
    }
    setDeleting(null);
    // The row is gone; keep the keyboard in the list.
    requestAnimationFrame(() => focusTreeRow(null));
  };

  const cancelDelete = () => {
    const rowId = deleting?.rowId ?? null;
    setDeleting(null);
    requestAnimationFrame(() => focusTreeRow(rowId));
  };

  const handleTogglePin = (sessionId: string) => {
    if (!onTogglePin) return;
    const session = sessionsById.get(sessionId);
    const wasPinned = Boolean(session?.pinned);
    const title = session ? displayTitle(session) : "";
    onTogglePin(sessionId);
    if (title) {
      setPinAnnouncement(
        wasPinned
          ? t("Unpinned “{title}”.", { title })
          : t("Pinned “{title}”.", { title }),
      );
    }
    closeSessionMenu(true);
  };

  const startTagging = (sessionId: string, rowId: string) => {
    if (!canManageTags) return;
    setSessionMenu(null);
    setActiveTreeItemId(rowId);
    setTagging({ sessionId, rowId });
  };

  const closeTagging = () => {
    const rowId = tagging?.rowId ?? null;
    setTagging(null);
    requestAnimationFrame(() => focusTreeRow(rowId));
  };

  // N77: picking works on the current result: the search results while
  // searching, otherwise every listed session, shown or folded.
  const resultRows = (normalizedQuery ? searchResults : flatSessions).filter(
    ({ session }) => !session.blank,
  );
  const togglePicked = (sessionId: string) =>
    setPicked((current) => {
      if (!current) return current;
      const next = new Set(current);
      if (!next.delete(sessionId)) next.add(sessionId);
      return next;
    });
  // The open session goes last, so a batch moves away from it only once.
  const pickedRows: BulkRow[] = picked
    ? [
        ...flatSessions.filter(
          ({ session }) => session.id !== selectedSessionId,
        ),
        ...flatSessions.filter(
          ({ session }) => session.id === selectedSessionId,
        ),
      ].flatMap(({ session, workspace }) =>
        picked.has(session.id)
          ? [
              {
                id: session.id,
                title: displayTitle(session),
                workspace: workspace.label,
                busy:
                  session.opening === true ||
                  session.status === "running" ||
                  session.status === "waiting",
              },
            ]
          : [],
      )
    : [];

  // The event handlers close over current navigation and menu state. Keep that
  // state current without repainting every unchanged session row.
  const rowEvents = useRef({ onSessionSelect, togglePicked, openSessionMenu });
  useLayoutEffect(() => {
    rowEvents.current = { onSessionSelect, togglePicked, openSessionMenu };
  });
  const renderSessionRow = (
    session: ProductSidebarSession,
    rowId: string,
    meta?: string,
  ) => {
    const actions = rowActions(session);
    return (
      <SessionRow
        key={rowId}
        id={rowId}
        active={activeTreeItemId === rowId}
        sessionId={session.id}
        blank={session.blank}
        opening={session.opening}
        status={session.status}
        statusLabel={session.statusLabel}
        updatedLabel={session.updatedLabel}
        pinned={session.pinned}
        tags={session.tags}
        title={displayTitle(session)}
        {...(meta === undefined ? {} : { meta })}
        selected={session.id === selectedSessionId}
        events={rowEvents}
        {...(picked && !session.blank
          ? { checked: picked.has(session.id) }
          : {})}
        actions={Boolean(actions)}
        menuOpen={
          sessionMenu?.sessionId === session.id &&
          sessionMenu.anchor.id === rowId
        }
        menuId={sessionMenuId}
        rename={
          renaming?.sessionId === session.id && renaming.rowId === rowId ? (
            <SessionRenameField
              initialTitle={displayTitle(session)}
              saving={renaming.saving}
              error={renaming.error}
              onSave={(title) => void saveRename(session.id, title)}
              onCancel={() => finishRename(rowId)}
            />
          ) : null
        }
      />
    );
  };

  const catalogProgress = useMemo(() => {
    let pending = 0;
    let failed = 0;
    let limited = 0;
    for (const workspace of workspaces) {
      if (
        workspace.sessionCatalogStatus === "unknown" ||
        workspace.sessionCatalogStatus === "loading"
      ) {
        pending += 1;
      } else if (workspace.sessionCatalogStatus === "error") {
        failed += 1;
      } else if (
        workspace.sessionCatalogStatus === "current-only" ||
        workspace.sessionCatalogStatus === "known-only"
      ) {
        limited += 1;
      }
    }
    return { pending, failed, limited };
  }, [workspaces]);
  const catalogsIncomplete =
    catalogProgress.pending > 0 ||
    catalogProgress.failed > 0 ||
    catalogProgress.limited > 0;

  const closeViewOptions = useCallback((restoreFocus = false) => {
    setViewOptionsOpen(false);
    if (restoreFocus) viewOptionsButton.current?.focus();
  }, []);

  useEffect(() => {
    if (!collapsed && searchOpen) searchInput.current?.focus();
  }, [collapsed, searchOpen, searchRequest]);
  useEffect(() => {
    if (searchRequest > 0) setSearchOpen(true);
  }, [searchRequest]);

  useLayoutEffect(() => {
    if (
      activeTreeItemId &&
      !treeRef.current?.contains(document.getElementById(activeTreeItemId))
    ) {
      setActiveTreeItemId(null);
    }
  }, [activeTreeItemId, normalizedQuery, viewMode, workspaces]);

  useEffect(() => {
    if (!viewOptionsOpen) return;
    viewOptionsMenu.current
      ?.querySelector<HTMLButtonElement>("[role='menuitemradio']")
      ?.focus();

    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (viewOptionsButton.current?.contains(event.target)) return;
      if (viewOptionsMenu.current?.contains(event.target)) return;
      closeViewOptions();
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.keyCode === 229)
        return;
      event.preventDefault();
      closeViewOptions(true);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [closeViewOptions, viewOptionsOpen]);

  useEffect(() => {
    if (collapsed || searchOpen) closeViewOptions();
  }, [closeViewOptions, collapsed, searchOpen]);

  const openSearch = () => {
    if (collapsed) onCollapsedChange(false);
    closeViewOptions();
    setSearchOpen(true);
  };

  const closeSearch = () => {
    setQuery("");
    setSearchOpen(false);
    searchButton.current?.focus();
  };

  const onSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (
      event.key !== "Escape" ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    closeSearch();
  };

  const treeItems = () =>
    Array.from(
      treeRef.current?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [],
    );

  const moveTreeActive = (next: HTMLElement) => {
    // Hand focus from a clicked row back to the tree, which tracks the
    // active row from here on.
    if (document.activeElement?.getAttribute("role") === "treeitem")
      treeRef.current?.focus();
    setActiveTreeItemId(next.id);
    next.scrollIntoView({ block: "nearest", inline: "start" });
  };

  const onTreeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // The tree owns its roving focus keys. Nested buttons and the rename
    // field keep their own keys (New session, Show more, row actions). A row
    // that took focus from a click is not a button any more, so its keys are
    // the tree's too, acting on that row.
    const focusedRow =
      event.target instanceof HTMLElement &&
      event.target !== event.currentTarget &&
      event.target.getAttribute("role") === "treeitem" &&
      event.target.id
        ? event.target
        : null;
    if (
      (event.target !== event.currentTarget && !focusedRow) ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    )
      return;
    const activeId = focusedRow?.id ?? activeTreeItemId;
    if (
      event.key === "F2" ||
      event.key === "Delete" ||
      event.key === "ContextMenu" ||
      (event.key === "F10" && event.shiftKey)
    ) {
      const row = activeId ? document.getElementById(activeId) : null;
      const sessionId = row?.getAttribute("data-session-id");
      const session = sessionId ? sessionsById.get(sessionId) : undefined;
      const actions = session ? rowActions(session) : null;
      if (!row || !session || !actions) return;
      event.preventDefault();
      if (event.key === "F2") {
        if (actions.rename) startRename(session.id, row.id);
      } else if (event.key === "Delete" && actions.delete === "available") {
        startDelete(session.id, row.id);
      } else {
        // The menu also explains why Delete is unavailable.
        openSessionMenu(session.id, row, null);
      }
      return;
    }
    const keys = [
      "ArrowDown",
      "ArrowUp",
      "ArrowLeft",
      "ArrowRight",
      "Home",
      "End",
      "Enter",
      ...(picked ? [" "] : []),
    ];
    if (!keys.includes(event.key)) return;
    const items = treeItems();
    const first = items[0];
    if (!first) return;
    // With no active row yet, the first ArrowDown/ArrowUp activates the
    // first/last item instead of skipping past it.
    const currentIndex = activeId
      ? items.findIndex((el) => el.id === activeId)
      : -1;
    const activeElement =
      (activeId ? document.getElementById(activeId) : undefined) ?? first;

    const focusNext = (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(items.length - 1, nextIndex));
      const next = items[clamped];
      if (!next) return;
      event.preventDefault();
      moveTreeActive(next);
    };

    switch (event.key) {
      case "ArrowDown":
        focusNext(currentIndex < 0 ? 0 : currentIndex + 1);
        return;
      case "ArrowUp":
        focusNext(currentIndex < 0 ? items.length - 1 : currentIndex - 1);
        return;
      case "Home":
        focusNext(0);
        return;
      case "End":
        focusNext(items.length - 1);
        return;
      case " ":
      case "Enter": {
        event.preventDefault();
        const expanded = activeElement.getAttribute("aria-expanded");
        const workspaceId = activeElement.getAttribute("data-workspace-id");
        if (workspaceId !== null && expanded !== null) {
          onWorkspaceExpandedChange(workspaceId, expanded !== "true");
        } else {
          activeElement.click();
        }
        return;
      }
      case "ArrowRight": {
        const workspaceId = activeElement.getAttribute("data-workspace-id");
        if (
          workspaceId !== null &&
          activeElement.getAttribute("aria-expanded") === "false"
        ) {
          event.preventDefault();
          onWorkspaceExpandedChange(workspaceId, true);
        } else if (activeElement.getAttribute("aria-expanded") === "true") {
          const owned = activeElement.getAttribute("aria-owns");
          const child = owned
            ? document
                .getElementById(owned)
                ?.querySelector<HTMLElement>('[role="treeitem"]')
            : null;
          if (child) {
            event.preventDefault();
            moveTreeActive(child);
          }
        }
        return;
      }
      case "ArrowLeft": {
        const workspaceId = activeElement.getAttribute("data-workspace-id");
        if (
          workspaceId !== null &&
          activeElement.getAttribute("aria-expanded") === "true"
        ) {
          event.preventDefault();
          onWorkspaceExpandedChange(workspaceId, false);
          return;
        }
        const groupId = activeElement.closest('[role="group"][id]')?.id;
        const parent = groupId
          ? items.find((item) => item.getAttribute("aria-owns") === groupId)
          : undefined;
        if (parent instanceof HTMLElement) {
          event.preventDefault();
          moveTreeActive(parent);
        }
        return;
      }
    }
  };

  const syncTreeActiveFromClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const item = (event.target as HTMLElement).closest('[role="treeitem"]');
    if (item?.id) setActiveTreeItemId(item.id);
  };

  const revealWorkspace = (workspaceId: string) => {
    setRevealedWorkspaceIds((current) => {
      const next = new Set(current);
      next.add(workspaceId);
      return next;
    });
  };

  const onViewOptionsKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
      return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeViewOptions(true);
      return;
    }
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const items = Array.from(
      viewOptionsMenu.current?.querySelectorAll<HTMLButtonElement>(
        "[role='menuitemradio']",
      ) ?? [],
    );
    if (items.length === 0) return;
    event.preventDefault();
    const currentIndex = items.indexOf(
      document.activeElement as HTMLButtonElement,
    );
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : event.key === "ArrowUp"
            ? (currentIndex - 1 + items.length) % items.length
            : (currentIndex + 1) % items.length;
    items[nextIndex]?.focus();
  };

  const globalSearch = onSearchEverything ? (
    <button
      type="button"
      className={`${styles.iconButton}${!collapsed ? ` ${styles.headerUtilityButton}` : ""}`}
      aria-label={t("Search everything")}
      aria-keyshortcuts="Control+K Meta+K"
      data-tip={t("Search everything")}
      data-tip-side={collapsed ? "right" : "bottom"}
      onClick={onSearchEverything}
    >
      <SearchIcon size={18} />
    </button>
  ) : null;

  return (
    <aside
      className={`${styles.root} ${collapsed ? styles.collapsed : ""}`}
      aria-label={t("Product navigation")}
    >
      <div className={styles.logoRow}>
        {!collapsed ? (
          sessionCreationAvailable ? (
            <button
              type="button"
              className={styles.brand}
              // WCAG 2.5.3: the visible brand name must be part of the
              // accessible name of the control it labels.
              aria-label={`${t("New session")} — ${brandName}`}
              data-tip={t("New session")}
              data-tip-side="bottom"
              onClick={() => onNewSession()}
            >
              <span className={styles.brandIdentity} aria-hidden="true">
                <span className={styles.brandMark}>
                  {isDotWindow ? (
                    <CloudIcon size={24} />
                  ) : (
                    <OctopusLogo size={24} />
                  )}
                </span>
                <span className={styles.brandName}>{brandName}</span>
              </span>
            </button>
          ) : (
            <div className={`${styles.brand} ${styles.brandStatic}`}>
              <span className={styles.brandIdentity}>
                <span className={styles.brandMark}>
                  {isDotWindow ? (
                    <CloudIcon size={24} />
                  ) : (
                    <OctopusLogo size={24} />
                  )}
                </span>
                <span className={styles.brandName}>{brandName}</span>
              </span>
            </div>
          )
        ) : null}
        {!collapsed && onToggleLanguage ? (
          <button
            type="button"
            className={`${styles.iconButton} ${styles.headerUtilityButton} ${styles.langButton}`}
            aria-label={
              language === "zh"
                ? `EN · ${t("Switch to English")}`
                : `中文 · ${t("Switch to Chinese")}`
            }
            data-tip={
              language === "zh"
                ? t("Switch to English")
                : t("Switch to Chinese")
            }
            data-tip-side="bottom"
            onClick={onToggleLanguage}
          >
            {language === "zh" ? "EN" : "中"}
          </button>
        ) : null}
        {!collapsed && onToggleTheme ? (
          <button
            type="button"
            className={`${styles.iconButton} ${styles.headerUtilityButton}`}
            aria-label={
              darkTheme ? t("Switch to light mode") : t("Switch to dark mode")
            }
            data-tip={
              darkTheme ? t("Switch to light mode") : t("Switch to dark mode")
            }
            data-tip-side="bottom"
            onClick={onToggleTheme}
          >
            {darkTheme ? <SunIcon size={15} /> : <MoonIcon size={15} />}
          </button>
        ) : null}
        {!collapsed && globalSearch}
        <button
          type="button"
          className={`${styles.iconButton} ${styles.headerUtilityButton} ${styles.toggle}`}
          aria-label={collapsed ? t("Expand sidebar") : t("Collapse sidebar")}
          data-tip={collapsed ? t("Expand sidebar") : t("Collapse sidebar")}
          data-tip-side={collapsed ? "right" : "bottom"}
          onClick={() => onCollapsedChange(!collapsed)}
        >
          {collapsed ? (
            <>
              <span className={styles.railMark} aria-hidden="true">
                {isDotWindow ? (
                  <CloudIcon size={24} />
                ) : (
                  <OctopusLogo size={24} />
                )}
              </span>
              <PanelIcon className={styles.panelIcon} />
            </>
          ) : (
            <PanelIcon />
          )}
        </button>
      </div>

      {cloudAddress && !collapsed && (
        <button
          type="button"
          className={styles.cloudAddress}
          onClick={onSettings}
          aria-label={`${t("Cloud server address")} · ${cloudAddress} · ${t("Settings")}`}
          title={cloudAddress}
        >
          <span>{cloudAddress}</span>
        </button>
      )}
      {modeSwitch && !collapsed ? modeSwitch : null}

      <div
        className={`${styles.primaryNav}${hasSourcesTab ? ` ${styles.primaryNavCompact}` : ""}`}
      >
        {sessionCreationAvailable ? (
          <button
            type="button"
            className={styles.newSession}
            aria-label={t("New session")}
            data-tip={collapsed ? t("New session") : undefined}
            data-tip-side="right"
            onClick={() => onNewSession()}
          >
            <PencilIcon size={18} />
            {!collapsed ? <span>{t("New session")}</span> : null}
          </button>
        ) : chatMode && onNewChat ? (
          <button
            type="button"
            className={styles.newSession}
            aria-label={t("New chat")}
            data-tip={collapsed ? t("New chat") : undefined}
            data-tip-side="right"
            onClick={onNewChat}
          >
            <PencilIcon size={18} />
            {!collapsed ? <span>{t("New chat")}</span> : null}
          </button>
        ) : null}

        {!isDotWindow && (
          <a
            className={styles.settings}
            href="?octo=1"
            target="_blank"
            rel="noopener noreferrer"
            data-tip={t("Open Octo in a new tab")}
            data-tip-side="right"
            aria-label={t("Open Octo in a new tab")}
          >
            <CloudIcon size={20} />
            {!collapsed && <span>Octo</span>}
          </a>
        )}
        {recentOutputsAvailable && onRecentOutputs ? (
          <button
            type="button"
            className={`${styles.settings} ${recentOutputsActive ? styles.settingsActive : ""}`}
            aria-current={recentOutputsActive ? "page" : undefined}
            aria-label={t("Library")}
            data-tip={collapsed ? t("Library") : undefined}
            data-tip-side="right"
            data-recent-outputs-nav="entry"
            onClick={onRecentOutputs}
          >
            <SpaceIcon size={19} />
            {!collapsed ? <span>{t("Library")}</span> : null}
          </button>
        ) : null}
        {onNotebook ? (
          <button
            type="button"
            className={`${styles.settings} ${notebookActive ? styles.settingsActive : ""}`}
            aria-label={t("Notebook")}
            aria-current={notebookActive ? "page" : undefined}
            data-tip={
              collapsed
                ? notebookBusy
                  ? `${t("Notebook")} · ${t("Running")}`
                  : t("Notebook")
                : undefined
            }
            data-tip-side="right"
            onClick={onNotebook}
          >
            <BookOpenIcon size={18} />
            {!collapsed && <span>{t("Notebook")}</span>}
            {notebookBusy ? (
              <span
                className={styles.navBusyDot}
                data-notebook-nav-busy="true"
                data-tip={!collapsed ? t("Running") : undefined}
                data-tip-side="right"
                aria-label={t("Running")}
              />
            ) : null}
          </button>
        ) : null}
        {voiceAvailable && onVoice ? (
          <button
            type="button"
            className={`${styles.settings} ${voiceActive ? styles.settingsActive : ""}`}
            aria-label={t("Voice Call")}
            aria-current={voiceActive ? "page" : undefined}
            data-tip={collapsed ? t("Voice Call") : undefined}
            data-tip-side="right"
            data-voice-call-nav="entry"
            onClick={onVoice}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
            </svg>
            {!collapsed && <span>{t("Voice")}</span>}
            {voiceLive ? (
              <span className={styles.navStatusGroup}>
                <span className={styles.navPlayingEq} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className={styles.navBusyDot} aria-hidden="true" />
              </span>
            ) : null}
          </button>
        ) : null}
        {podcastAvailable && onPodcast ? (
          <button
            type="button"
            className={`${styles.settings} ${podcastActive ? styles.settingsActive : ""}`}
            aria-label={t("Podcast Studio")}
            aria-current={podcastActive ? "page" : undefined}
            data-tip={
              podcastLiveLabel
                ? podcastLiveLabel
                : collapsed
                  ? t("Podcast Studio")
                  : undefined
            }
            data-tip-side="right"
            data-podcast-studio-nav="entry"
            onClick={onPodcast}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" x2="12" y1="19" y2="22" />
            </svg>
            {!collapsed && <span>{t("Podcast")}</span>}
            {podcastPlaying || podcastBusy ? (
              <span className={styles.navStatusGroup}>
                {podcastPlaying ? (
                  <span
                    className={styles.navPlayingEq}
                    data-podcast-nav-playing="true"
                    data-tip={!collapsed ? t("Playing") : undefined}
                    data-tip-side="right"
                    aria-label={t("Playing")}
                  >
                    <i />
                    <i />
                    <i />
                  </span>
                ) : null}
                {podcastBusy ? (
                  <span
                    className={styles.navBusyDot}
                    data-podcast-nav-busy="true"
                    data-tip={!collapsed ? t("Running") : undefined}
                    data-tip-side="right"
                    aria-label={t("Running")}
                  />
                ) : null}
              </span>
            ) : null}
          </button>
        ) : null}
        {videoAvailable && onVideo ? (
          <button
            type="button"
            className={`${styles.settings} ${videoActive ? styles.settingsActive : ""}`}
            aria-label={t("Video Studio")}
            aria-current={videoActive ? "page" : undefined}
            data-tip={collapsed ? t("Video Studio") : undefined}
            data-tip-side="right"
            data-video-studio-nav="entry"
            onClick={onVideo}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <path d="M7 3v18M17 3v18M3 7.5h4M3 12h18M3 16.5h4M17 7.5h4M17 16.5h4" />
            </svg>
            {!collapsed && <span>{t("Video")}</span>}
            {videoBusy ? (
              <span
                className={styles.navBusyDot}
                data-video-nav-busy="true"
                data-tip={!collapsed ? t("Running") : undefined}
                data-tip-side="right"
                aria-label={t("Running")}
              />
            ) : null}
          </button>
        ) : null}
        {onDiscover && (
          <button
            type="button"
            className={`${styles.settings} ${discoverActive ? styles.settingsActive : ""}`}
            aria-current={discoverActive ? "page" : undefined}
            aria-label={t("Plugins")}
            data-tip={collapsed ? t("Plugins") : undefined}
            data-tip-side="right"
            onClick={onDiscover}
          >
            <PluginsIcon size={19} />
            {!collapsed && <span>{t("Plugins")}</span>}
          </button>
        )}

        {onSharedWorkspaces || (goalsAvailable && onGoals) || onHelp ? (
          <button
            type="button"
            className={styles.settings}
            aria-expanded={moreOpen}
            aria-label={t("More")}
            data-tip={collapsed ? t("More") : undefined}
            data-tip-side="right"
            onClick={() => setMoreOpen(!moreOpen)}
          >
            <MoreIcon size={18} />
            {!collapsed && <span>{t("More")}</span>}
          </button>
        ) : null}
        {moreOpen ? (
          <div className={styles.moreActions}>
            {onSharedWorkspaces ? (
              <button
                type="button"
                className={styles.settings}
                aria-label={t("Shared workspaces")}
                data-tip={collapsed ? t("Shared workspaces") : undefined}
                data-tip-side="right"
                onClick={onSharedWorkspaces}
              >
                <FileIcon />
                {!collapsed ? <span>{t("Shared workspaces")}</span> : null}
              </button>
            ) : null}
            {goalsAvailable && onGoals ? (
              <button
                type="button"
                className={`${styles.settings} ${goalsActive ? styles.settingsActive : ""}`}
                aria-current={goalsActive ? "page" : undefined}
                aria-label={t("Goals")}
                data-tip={collapsed ? t("Goals") : undefined}
                data-tip-side="right"
                onClick={onGoals}
              >
                <CronIcon />
                {!collapsed ? <span>{t("Goals")}</span> : null}
              </button>
            ) : null}
            {onHelp ? (
              <button
                type="button"
                className={styles.settings}
                aria-label={t("Help")}
                data-tip={collapsed ? t("Help") : undefined}
                data-tip-side="right"
                aria-haspopup="dialog"
                onClick={onHelp}
              >
                <HelpIcon />
                {!collapsed ? <span>{t("Help")}</span> : null}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className={styles.regionArea}>
        {collapsed ? (
          <div className={styles.railActions}>
            {onToggleLanguage ? (
              <button
                type="button"
                className={`${styles.railButton} ${styles.langButton}`}
                aria-label={
                  language === "zh"
                    ? `EN · ${t("Switch to English")}`
                    : `中文 · ${t("Switch to Chinese")}`
                }
                data-tip={
                  language === "zh"
                    ? t("Switch to English")
                    : t("Switch to Chinese")
                }
                data-tip-side="right"
                onClick={onToggleLanguage}
              >
                {language === "zh" ? "EN" : "中"}
              </button>
            ) : null}
            {onToggleTheme ? (
              <button
                type="button"
                className={styles.railButton}
                aria-label={
                  darkTheme
                    ? t("Switch to light mode")
                    : t("Switch to dark mode")
                }
                data-tip={
                  darkTheme
                    ? t("Switch to light mode")
                    : t("Switch to dark mode")
                }
                data-tip-side="right"
                onClick={onToggleTheme}
              >
                {darkTheme ? <SunIcon size={17} /> : <MoonIcon size={17} />}
              </button>
            ) : null}
            {hasSourcesTab ? (
              <button
                type="button"
                className={`${styles.railButton}${activeRegionTab === "sources" ? ` ${styles.railButtonActive}` : ""}`}
                aria-label={t("Sources")}
                data-tip={
                  sourcesBadge
                    ? `${t("Sources")} (${sourcesBadge})`
                    : t("Sources")
                }
                data-tip-side="right"
                onClick={() => {
                  onCollapsedChange(false);
                  onSourcesTabChange?.("sources");
                }}
              >
                <BookOpenIcon size={18} />
              </button>
            ) : null}
            {!onSearchEverything && (
              <button
                type="button"
                className={styles.railButton}
                aria-label={t("Search sessions")}
                data-tip={t("Search sessions")}
                data-tip-side="right"
                onClick={openSearch}
              >
                <SearchIcon size={18} />
              </button>
            )}
            {sessionCreationAvailable ? (
              <button
                type="button"
                className={styles.railButton}
                aria-label={t("Add workspace")}
                data-tip={t("Add workspace")}
                data-tip-side="right"
                onClick={onAddWorkspace}
              >
                <AddWorkspaceIcon />
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {hasSourcesTab ? (
              <div
                className={styles.regionTabs}
                role="tablist"
                aria-label={t("Sidebar sections")}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeRegionTab === "sessions"}
                  className={`${styles.regionTab}${activeRegionTab === "sessions" ? ` ${styles.regionTabActive}` : ""}`}
                  onClick={() => onSourcesTabChange?.("sessions")}
                >
                  <span>{t(chatMode ? "Chats" : "Sessions")}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeRegionTab === "sources"}
                  className={`${styles.regionTab}${activeRegionTab === "sources" ? ` ${styles.regionTabActive}` : ""}`}
                  onClick={() => onSourcesTabChange?.("sources")}
                >
                  <BookOpenIcon size={13} />
                  <span>{t("Sources")}</span>
                  {sourcesBadge ? (
                    <span className={styles.regionTabBadge}>
                      {sourcesBadge}
                    </span>
                  ) : null}
                </button>
              </div>
            ) : null}
            {activeRegionTab === "sources" ? (
              <div className={styles.sourcesPane} role="tabpanel" tabIndex={0}>
                {sourcesContent}
              </div>
            ) : (
              <>
                <div className={styles.sectionHeader}>
                  <span
                    className={`${styles.sectionLabel} ${searchOpen ? styles.sectionLabelHidden : ""}`}
                  >
                    {chatMode
                      ? t("Chats")
                      : viewMode === "flat"
                        ? t("Sessions")
                        : t("Workspaces")}
                  </span>
                  <div
                    className={`${styles.searchSlot} ${searchOpen ? styles.searchSlotExpanded : ""}`}
                  >
                    <div
                      className={`${styles.search} ${searchOpen ? styles.searchExpanded : ""}`}
                    >
                      <button
                        ref={searchButton}
                        type="button"
                        className={styles.searchButton}
                        aria-label={t("Search sessions")}
                        data-tip={searchOpen ? undefined : t("Search sessions")}
                        data-tip-side="bottom"
                        onClick={openSearch}
                      >
                        <SearchIcon size={18} />
                      </button>
                      <input
                        ref={searchInput}
                        className={styles.searchInput}
                        value={query}
                        aria-label={t("Search sessions")}
                        placeholder={t(
                          historyClient
                            ? "Titles, folders, messages"
                            : "Titles, folders, recent prompts",
                        )}
                        tabIndex={searchOpen ? 0 : -1}
                        onChange={(event) => setQuery(event.target.value)}
                        onKeyDown={onSearchKeyDown}
                      />
                      {searchOpen ? (
                        <button
                          type="button"
                          className={styles.clearButton}
                          aria-label={t("Close search")}
                          data-tip={t("Close search")}
                          data-tip-side="bottom"
                          onClick={closeSearch}
                        >
                          <CloseIcon size={18} />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div
                    className={`${styles.headerActions} ${searchOpen ? styles.headerActionsHidden : ""}`}
                  >
                    {bulk ? (
                      <button
                        ref={selectButton}
                        type="button"
                        className={styles.iconButton}
                        aria-label={t("Select sessions")}
                        data-tip={t("Select sessions")}
                        data-tip-side="bottom"
                        aria-pressed={picked !== null}
                        onPointerEnter={() =>
                          void loadBulkBar().catch(() => {})
                        }
                        onClick={() =>
                          setPicked((current) => (current ? null : new Set()))
                        }
                      >
                        <SelectIcon />
                      </button>
                    ) : null}
                    {chatMode ? null : (
                      <button
                        ref={viewOptionsButton}
                        type="button"
                        className={styles.iconButton}
                        aria-label={t("Session view options")}
                        data-tip={t("Session view options")}
                        data-tip-side="bottom"
                        aria-haspopup="menu"
                        aria-expanded={viewOptionsOpen}
                        aria-controls={
                          viewOptionsOpen ? viewOptionsMenuId : undefined
                        }
                        onClick={() => setViewOptionsOpen((open) => !open)}
                      >
                        <SlidersIcon size={18} />
                      </button>
                    )}
                    {sessionCreationAvailable ? (
                      <button
                        type="button"
                        className={styles.iconButton}
                        aria-label={t("Add workspace")}
                        data-tip={t("Add workspace")}
                        data-tip-side="bottom"
                        onClick={onAddWorkspace}
                      >
                        <AddWorkspaceIcon />
                      </button>
                    ) : null}
                  </div>
                </div>

                {viewOptionsOpen ? (
                  <div
                    ref={viewOptionsMenu}
                    id={viewOptionsMenuId}
                    className={styles.viewOptionsMenu}
                    role="menu"
                    aria-label={t("Session view options")}
                    onKeyDown={onViewOptionsKeyDown}
                  >
                    <ProductSidebarViewOptionsMenu
                      viewMode={viewMode}
                      orderMode={orderMode}
                      onViewModeChange={changeViewMode}
                      onOrderModeChange={changeOrderMode}
                      onSelectComplete={() => closeViewOptions(true)}
                    />
                  </div>
                ) : null}

                {picked && bulk && SessionBulkBar ? (
                  <SessionBulkBar
                    picked={pickedRows}
                    resultCount={resultRows.length}
                    actions={bulk}
                    onSelectAll={() =>
                      setPicked(
                        (current) =>
                          new Set([
                            ...(current ?? []),
                            ...resultRows.map(({ session }) => session.id),
                          ]),
                      )
                    }
                    onClear={() => setPicked(new Set())}
                    onDone={() => {
                      setPicked(null);
                      selectButton.current?.focus();
                    }}
                    onUnpick={(ids) =>
                      setPicked((current) => {
                        if (!current) return current;
                        const next = new Set(current);
                        for (const id of ids) next.delete(id);
                        return next;
                      })
                    }
                  />
                ) : null}

                {hasPinned ||
                availableTags.length > 0 ||
                activeFilter !== null ? (
                  <div
                    className={styles.filterBar}
                    role="group"
                    aria-label={t("Filter sessions by tag")}
                  >
                    <button
                      type="button"
                      className={`${styles.filterChip} ${activeFilter === null ? styles.filterChipActive : ""}`}
                      aria-pressed={activeFilter === null}
                      onClick={() => setActiveFilter(null)}
                    >
                      {t("All")}
                    </button>
                    {hasPinned || activeFilter === PINNED_FILTER ? (
                      <button
                        type="button"
                        className={`${styles.filterChip} ${activeFilter === PINNED_FILTER ? styles.filterChipActive : ""}`}
                        aria-pressed={activeFilter === PINNED_FILTER}
                        onClick={() =>
                          setActiveFilter((current) =>
                            current === PINNED_FILTER ? null : PINNED_FILTER,
                          )
                        }
                      >
                        {t("Pinned")}
                      </button>
                    ) : null}
                    {availableTags.map((tag) => {
                      const active =
                        activeFilter !== null &&
                        activeFilter !== PINNED_FILTER &&
                        activeFilter.toLocaleLowerCase() ===
                          tag.toLocaleLowerCase();
                      return (
                        <button
                          key={tag}
                          type="button"
                          className={`${styles.filterChip} ${active ? styles.filterChipActive : ""}`}
                          aria-pressed={active}
                          onClick={() =>
                            setActiveFilter((current) =>
                              current !== null &&
                              current !== PINNED_FILTER &&
                              current.toLocaleLowerCase() ===
                                tag.toLocaleLowerCase()
                                ? null
                                : tag,
                            )
                          }
                        >
                          {tag}
                        </button>
                      );
                    })}
                    {activeFilter !== null &&
                    activeFilter !== PINNED_FILTER &&
                    !availableTags.some(
                      (tag) =>
                        tag.toLocaleLowerCase() ===
                        activeFilter.toLocaleLowerCase(),
                    ) ? (
                      <button
                        type="button"
                        className={`${styles.filterChip} ${styles.filterChipActive}`}
                        aria-pressed
                        onClick={() => setActiveFilter(null)}
                      >
                        {activeFilter}
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <div
                  ref={treeBodyRef}
                  className={styles.treeBody}
                  aria-busy={loading || catalogProgress.pending > 0}
                >
                  {/* Status, progress, and empty states stay outside the tree:
                  interactive elements and bare content are not permitted as
                  direct tree children, so the tree only contains its items. */}
                  {error ? (
                    <div className={styles.errorState} role="alert">
                      <span>{error}</span>
                      {onRetry ? (
                        <button type="button" onClick={onRetry}>
                          {t("Retry")}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {!error && loading && workspaces.length === 0 ? (
                    <LoadingRows />
                  ) : null}

                  <div
                    ref={treeRef}
                    className={styles.tree}
                    role="tree"
                    tabIndex={0}
                    aria-multiselectable={picked ? true : undefined}
                    aria-activedescendant={activeTreeItemId ?? undefined}
                    aria-label={
                      normalizedQuery
                        ? t("Session search results")
                        : viewMode === "flat"
                          ? t("Sessions")
                          : t("Workspaces and sessions")
                    }
                    onKeyDown={onTreeKeyDown}
                    onClickCapture={syncTreeActiveFromClick}
                  >
                    {!error && !loading && normalizedQuery ? (
                      searchResults.length > 0 ? (
                        <div className={styles.searchResults}>
                          {searchResults
                            .slice(0, listRows)
                            .map(({ session, workspace }) =>
                              renderSessionRow(
                                session,
                                `tree-search-${session.id}`,
                                matchLabel({ session, workspace }),
                              ),
                            )}
                          {searchResults[listRows] &&
                            renderShowMoreRows(
                              Math.min(
                                searchResults.length - listRows,
                                LIST_PAGE,
                              ),
                              `tree-search-${searchResults[listRows].session.id}`,
                              () => showMoreRows(listRows),
                            )}
                        </div>
                      ) : null
                    ) : null}

                    {!normalizedQuery &&
                    viewMode === "grouped" &&
                    workspaces.length > 0
                      ? workspaces.map((workspace) => {
                          const shared =
                            sharedByRoot &&
                            sharedWorkspaceFor(sharedByRoot, workspace.path);
                          const label = shared?.label ?? workspace.label;
                          const filteredSessions = activeFilter
                            ? workspace.sessions.filter(matchesActiveFilter)
                            : workspace.sessions;
                          if (activeFilter && filteredSessions.length === 0)
                            return null;
                          const orderedSessions = orderSessions(
                            filteredSessions,
                            orderMode,
                          );
                          const pinnedCount = orderedSessions.reduce(
                            (count, session) =>
                              count + (session.pinned ? 1 : 0),
                            0,
                          );
                          const workspaceLimit = Math.min(
                            LIST_PAGE,
                            Math.max(visibleSessionLimit, pinnedCount),
                          );
                          const expanded =
                            activeFilter !== null ||
                            workspace.expanded !== false;
                          const selectedIndex = orderedSessions.findIndex(
                            (session) => session.id === selectedSessionId,
                          );
                          const showAll =
                            revealedWorkspaceIds.has(workspace.id) ||
                            selectedIndex >= workspaceLimit;
                          const visibleSessions = showAll
                            ? orderedSessions
                            : orderedSessions.slice(0, workspaceLimit);
                          const hiddenCount =
                            orderedSessions.length - visibleSessions.length;

                          return (
                            // The workspace row is the treeitem and owns its session
                            // group through aria-owns rather than DOM nesting: a
                            // treeitem that contained the rows would carry all of
                            // their text, which its short name cannot match
                            // (axe label-content-name-mismatch, WCAG 2.5.3).
                            <div
                              key={workspace.id}
                              data-workspace-id={workspace.id}
                              data-workspace-name={workspace.label}
                              className={styles.workspaceGroup}
                              role="group"
                            >
                              <div
                                id={`tree-workspace-${workspace.id}`}
                                data-workspace-id={workspace.id}
                                className={`${styles.workspaceRow} ${activeTreeItemId === `tree-workspace-${workspace.id}` ? styles.treeActive : ""}`}
                                role="treeitem"
                                tabIndex={-1}
                                aria-label={label}
                                aria-expanded={expanded}
                                aria-owns={
                                  expanded
                                    ? `tree-group-${workspace.id}`
                                    : undefined
                                }
                              >
                                <button
                                  type="button"
                                  className={styles.workspaceToggle}
                                  title={shared ? undefined : workspace.path}
                                  onClick={() =>
                                    onWorkspaceExpandedChange(
                                      workspace.id,
                                      !expanded,
                                    )
                                  }
                                >
                                  <span
                                    className={styles.workspaceLeading}
                                    aria-hidden="true"
                                  >
                                    <FolderIcon open={expanded} />
                                    <ChevronIcon
                                      className={
                                        expanded ? styles.chevronOpen : ""
                                      }
                                    />
                                  </span>
                                  <span className={styles.workspaceLabel}>
                                    {label}
                                  </span>
                                  {(() => {
                                    const seat = shared?.seat;
                                    return seat ? (
                                      <span
                                        className="sidebar-team-seat"
                                        data-seat={seat}
                                      >
                                        {seat === "reviewer"
                                          ? t("Reviewer seat")
                                          : seat === "editor"
                                            ? t("Editor seat")
                                            : t("Owner")}
                                      </span>
                                    ) : null;
                                  })()}
                                </button>
                                {sessionCreationAvailable &&
                                shared?.seat !== "reviewer" ? (
                                  <button
                                    type="button"
                                    className={styles.workspaceNewSession}
                                    aria-label={t("New session in {value0}", {
                                      value0: String(label),
                                    })}
                                    title={t("New session in {value0}", {
                                      value0: String(label),
                                    })}
                                    onClick={() => onNewSession(workspace.id)}
                                  >
                                    <OctopusLogo size={16} />
                                  </button>
                                ) : null}
                              </div>

                              {expanded ? (
                                <div
                                  id={`tree-group-${workspace.id}`}
                                  className={styles.sessionRun}
                                  role="group"
                                >
                                  {visibleSessions.map((session) =>
                                    renderSessionRow(
                                      session,
                                      `tree-session-${session.id}`,
                                    ),
                                  )}
                                  {orderedSessions.length === 0 &&
                                  workspace.sessionCatalogStatus === "error" ? (
                                    <ErrorNotice
                                      compact
                                      className={styles.catalogError}
                                      title={t(
                                        "This workspace's sessions could not be read.",
                                      )}
                                      error={
                                        workspace.sessionCatalogError ??
                                        undefined
                                      }
                                      onRetry={onRetry}
                                    />
                                  ) : orderedSessions.length === 0 ? (
                                    <p className={styles.emptyWorkspace}>
                                      {workspace.sessionCatalogStatus ===
                                      "loading"
                                        ? t("Loading sessions…")
                                        : workspace.sessionCatalogStatus ===
                                              "current-only" ||
                                            workspace.sessionCatalogStatus ===
                                              "known-only"
                                          ? t(
                                              "Start a session to open this workspace.",
                                            )
                                          : workspace.sessionCatalogStatus ===
                                              "unknown"
                                            ? t("Expand to load sessions.")
                                            : t(
                                                "Sessions you start in this folder will appear here.",
                                              )}
                                    </p>
                                  ) : null}
                                  {orderedSessions.length > 0 &&
                                  workspace.sessionCatalogStatus ===
                                    "current-only" ? (
                                    <p className={styles.emptyWorkspace}>
                                      {t("Only the open session is shown.")}
                                    </p>
                                  ) : null}
                                  {hiddenCount > 0 &&
                                    renderShowMoreRows(
                                      hiddenCount,
                                      `tree-session-${orderedSessions[visibleSessions.length]!.id}`,
                                      () => revealWorkspace(workspace.id),
                                    )}
                                </div>
                              ) : null}
                            </div>
                          );
                        })
                      : null}

                    {!normalizedQuery &&
                    viewMode === "flat" &&
                    workspaces.length > 0 &&
                    flatSessions.length > 0 ? (
                      <div className={styles.flatSessionList} role="group">
                        {flatSessions
                          .slice(0, flatRows)
                          .map(({ session }) =>
                            renderSessionRow(
                              session,
                              `tree-session-${session.id}`,
                            ),
                          )}
                        {flatSessions[flatRows] &&
                          renderShowMoreRows(
                            Math.min(flatSessions.length - flatRows, LIST_PAGE),
                            `tree-session-${flatSessions[flatRows].session.id}`,
                            () => showMoreRows(flatRows),
                          )}
                      </div>
                    ) : null}
                  </div>

                  {!error && !loading && normalizedQuery ? (
                    <>
                      {history.pending || history.incomplete ? (
                        <p className={styles.emptyState} role="status">
                          {t(
                            history.pending
                              ? "Searching conversation history…"
                              : "Some conversation history could not be searched.",
                          )}
                        </p>
                      ) : null}
                      {searchResults.length === 0 &&
                      !history.pending &&
                      !history.incomplete ? (
                        <div className={styles.emptyState}>
                          <p>
                            {t("No sessions match “{query}”.", {
                              query: query.trim(),
                            })}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setQuery("");
                              searchInput.current?.focus();
                            }}
                          >
                            {t("Clear search")}
                          </button>
                        </div>
                      ) : null}
                      <CatalogProgress
                        {...catalogProgress}
                        hasResults={searchResults.length > 0}
                        searching
                        onRetry={onRetry}
                      />
                    </>
                  ) : null}

                  {!normalizedQuery &&
                  viewMode === "flat" &&
                  workspaces.length > 0 ? (
                    flatSessions.length > 0 ? (
                      <CatalogProgress
                        {...catalogProgress}
                        hasResults
                        onRetry={onRetry}
                      />
                    ) : catalogsIncomplete ? (
                      <CatalogProgress
                        {...catalogProgress}
                        hasResults={false}
                        onRetry={onRetry}
                      />
                    ) : (
                      <p className={styles.emptyState}>
                        {chatMode
                          ? t("Chats you start will appear here.")
                          : t(
                              "Sessions you start in your project folders will appear here.",
                            )}
                      </p>
                    )
                  ) : null}

                  {!error &&
                  !loading &&
                  !normalizedQuery &&
                  activeFilter !== null &&
                  flatSessions.length === 0 ? (
                    <div className={styles.emptyState}>
                      <p>
                        {activeFilter === PINNED_FILTER
                          ? t("No pinned sessions.")
                          : t("No sessions with tag “{tag}”.", {
                              tag: activeFilter,
                            })}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveFilter(null)}
                      >
                        {t("Clear filter")}
                      </button>
                    </div>
                  ) : null}
                  {!error &&
                  !loading &&
                  !normalizedQuery &&
                  workspaces.length === 0 ? (
                    <div className={styles.emptyState}>
                      <p className={styles.emptyStateTitle}>
                        {t("No workspaces yet.")}
                      </p>
                      <p className={styles.emptyStateHint}>
                        {t(
                          "Choose a project folder to load its existing sessions.",
                        )}
                      </p>
                      <button type="button" onClick={onAddWorkspace}>
                        {t("Add workspace")}
                      </button>
                    </div>
                  ) : null}
                  {archivedCount > 0 && onOpenArchived && !normalizedQuery ? (
                    <button
                      type="button"
                      className={`${styles.showMore} ${styles.archivedEntry}`}
                      onClick={onOpenArchived}
                    >
                      {t("Archived sessions ({count})", {
                        count: archivedCount,
                      })}
                    </button>
                  ) : null}
                  <div className={styles.fade} aria-hidden="true" />
                  {sessionMenu && treeBodyRef.current ? (
                    <SessionActionsMenu
                      id={sessionMenuId}
                      anchor={sessionMenu.anchor}
                      container={treeBodyRef.current}
                      actions={
                        rowActions(
                          sessionsById.get(sessionMenu.sessionId) ?? {
                            id: sessionMenu.sessionId,
                            title: "",
                            blank: true,
                          },
                        ) ?? { rename: false, delete: null }
                      }
                      {...(onTogglePin
                        ? {
                            onTogglePin: () =>
                              handleTogglePin(sessionMenu.sessionId),
                          }
                        : {})}
                      {...(canManageTags
                        ? {
                            onManageTags: () =>
                              startTagging(
                                sessionMenu.sessionId,
                                sessionMenu.anchor.id,
                              ),
                          }
                        : {})}
                      onRename={() =>
                        startRename(
                          sessionMenu.sessionId,
                          sessionMenu.anchor.id,
                        )
                      }
                      {...(onSessionExport
                        ? {
                            onExport: () => {
                              const session = sessionsById.get(
                                sessionMenu.sessionId,
                              );
                              const title = session
                                ? displayTitle(session)
                                : "";
                              setSessionMenu(null);
                              onSessionExport(sessionMenu.sessionId, title);
                            },
                          }
                        : {})}
                      onDelete={() =>
                        startDelete(
                          sessionMenu.sessionId,
                          sessionMenu.anchor.id,
                        )
                      }
                      onClose={closeSessionMenu}
                    />
                  ) : null}
                  {tagging &&
                  canManageTags &&
                  onAddTag &&
                  onRenameTag &&
                  onRemoveTag ? (
                    <SessionTagsDialog
                      title={(() => {
                        const session = sessionsById.get(tagging.sessionId);
                        return session ? displayTitle(session) : "";
                      })()}
                      tags={sessionsById.get(tagging.sessionId)?.tags ?? []}
                      availableTags={availableTags}
                      onAddTag={(tag) => onAddTag(tagging.sessionId, tag)}
                      onRenameTag={(oldTag, newTag) => {
                        onRenameTag(tagging.sessionId, oldTag, newTag);
                        if (
                          activeFilter &&
                          activeFilter !== PINNED_FILTER &&
                          activeFilter.toLocaleLowerCase() ===
                            oldTag.toLocaleLowerCase()
                        ) {
                          setActiveFilter(newTag);
                        }
                      }}
                      onRemoveTag={(tag) => onRemoveTag(tagging.sessionId, tag)}
                      onClose={closeTagging}
                    />
                  ) : null}
                  <span className={styles.visuallyHidden} role="status">
                    {pinAnnouncement}
                  </span>
                  {deleting ? (
                    <DeleteSessionDialog
                      title={deleting.title}
                      deleting={deleting.busy}
                      error={deleting.error}
                      onCancel={cancelDelete}
                      onConfirm={() => void confirmDelete()}
                    />
                  ) : null}
                </div>
                {/* Dock live session activity below the scrolling workspace tree so
                appearing/collapsing entries never shift workspace rows above or
                the footer below (T-0864). */}
                {!normalizedQuery && activity ? (
                  <div className={styles.activityDock}>{activity}</div>
                ) : null}
              </>
            )}
          </>
        )}
      </div>

      <div className={styles.footer}>
        <button
          type="button"
          className={`${styles.settings} ${styles.account} ${settingsActive ? styles.settingsActive : ""}`}
          aria-current={settingsActive ? "page" : undefined}
          aria-label={
            historyProfile && !collapsed
              ? `${accountLabel} · ${t("Settings")}`
              : t("Settings")
          }
          data-tip={t("Settings")}
          data-tip-side={collapsed ? "right" : "top"}
          onClick={onSettings}
        >
          {!collapsed && (
            <>
              {historyProfile && (
                <span
                  className={styles.avatar}
                  aria-hidden="true"
                  data-initial={accountLabel.charAt(0).toUpperCase()}
                />
              )}
              <span className={styles.accountName}>{accountLabel}</span>
            </>
          )}
          <GearIcon size={18} />
        </button>
      </div>
    </aside>
  );
}

function CatalogProgress({
  pending,
  failed,
  limited,
  hasResults,
  searching = false,
  onRetry,
}: {
  pending: number;
  failed: number;
  limited: number;
  hasResults: boolean;
  searching?: boolean;
  onRetry?: (() => void) | undefined;
}) {
  const t = useUiText();
  if (pending === 0 && failed === 0 && limited === 0) return null;
  const workspaceLabel = (count: number) =>
    `${count} workspace${count === 1 ? "" : "s"}`;
  return (
    <div
      className={styles.catalogProgress}
      role={failed > 0 && pending === 0 && limited === 0 ? "alert" : "status"}
    >
      <span>
        {limited > 0
          ? hasResults
            ? t("Showing sessions confirmed in this tab.")
            : searching
              ? t(
                  "Search includes sessions confirmed in this tab. The server cannot list older sessions.",
                )
              : t("Start a session to open a workspace.")
          : hasResults
            ? t("Results are incomplete.")
            : t("Sessions are still loading.")}
        {pending > 0
          ? " " +
            t("{value0} pending.", { value0: String(workspaceLabel(pending)) })
          : ""}
        {failed > 0
          ? " " +
            t("{value0} could not be loaded.", {
              value0: String(workspaceLabel(failed)),
            })
          : ""}
      </span>
      {failed > 0 && onRetry ? (
        <button type="button" onClick={onRetry}>
          {t("Retry")}
        </button>
      ) : null}
    </div>
  );
}

function ProductSidebarViewOptionsMenu(
  props: ProductSidebarViewOptionsMenuProps,
) {
  const t = useUiText();
  const {
    viewMode,
    orderMode,
    onViewModeChange,
    onOrderModeChange,
    onSelectComplete,
  } = props;
  const selectViewMode = (next: ProductSidebarViewMode) => {
    onViewModeChange(next);
    onSelectComplete?.();
  };

  return (
    <>
      <div className={styles.viewOptionsLabel} role="presentation">
        {t("Group by")}
      </div>
      <div role="group" aria-label={t("Group sessions by")}>
        <button
          type="button"
          className={styles.viewOptionsItem}
          role="menuitemradio"
          aria-checked={viewMode === "grouped"}
          onClick={() => selectViewMode("grouped")}
        >
          <span>{t("Workspace")}</span>
          {viewMode === "grouped" ? (
            <CheckIcon size={18} className={styles.viewOptionsCheck} />
          ) : null}
        </button>
        <button
          type="button"
          className={styles.viewOptionsItem}
          role="menuitemradio"
          aria-checked={viewMode === "flat"}
          onClick={() => selectViewMode("flat")}
        >
          <span>{t("In one list")}</span>
          {viewMode === "flat" ? (
            <CheckIcon size={18} className={styles.viewOptionsCheck} />
          ) : null}
        </button>
      </div>
      <div className={styles.viewOptionsLabel} role="presentation">
        {t("Sort by")}
      </div>
      <div role="group" aria-label={t("Sort sessions by")}>
        {(["manual", "updated", "oldest"] as const).map((order) => (
          <button
            key={order}
            type="button"
            className={styles.viewOptionsItem}
            role="menuitemradio"
            aria-checked={orderMode === order}
            onClick={() => {
              onOrderModeChange(order);
              onSelectComplete?.();
            }}
          >
            <span>
              {order === "manual"
                ? t("Fixed order")
                : order === "updated"
                  ? t("Last opened")
                  : t("Least recently opened")}
            </span>
            {orderMode === order ? (
              <CheckIcon size={18} className={styles.viewOptionsCheck} />
            ) : null}
          </button>
        ))}
      </div>
    </>
  );
}

function partitionPinnedFirst<T>(
  items: readonly T[],
  isPinned: (item: T) => boolean,
): T[] {
  const pinned: T[] = [];
  const rest: T[] = [];
  for (const item of items) {
    if (isPinned(item)) pinned.push(item);
    else rest.push(item);
  }
  return pinned.length > 0 ? [...pinned, ...rest] : rest;
}

function orderSessions(
  sessions: readonly ProductSidebarSession[],
  orderMode: ProductSidebarOrderMode,
): readonly ProductSidebarSession[] {
  return partitionPinnedFirst(
    stableUpdatedOrder(sessions, orderMode, (session) => session.updatedAt),
    (session) => Boolean(session.pinned),
  );
}

function orderSearchResults(
  results: readonly SearchResult[],
  orderMode: ProductSidebarOrderMode,
): SearchResult[] {
  return partitionPinnedFirst(
    stableUpdatedOrder(results, orderMode, ({ session }) => session.updatedAt),
    ({ session }) => Boolean(session.pinned),
  );
}

function stableUpdatedOrder<T>(
  items: readonly T[],
  orderMode: ProductSidebarOrderMode,
  updatedAt: (item: T) => number | string | undefined,
): T[] {
  if (orderMode === "manual") return [...items];
  return items
    .map((item, index) => ({
      item,
      index,
      updatedAt: normalizedTimestamp(updatedAt(item)),
    }))
    .sort((left, right) => {
      if (left.updatedAt === undefined && right.updatedAt === undefined) {
        return left.index - right.index;
      }
      if (left.updatedAt === undefined) return 1;
      if (right.updatedAt === undefined) return -1;
      const difference = left.updatedAt - right.updatedAt;
      return (
        (orderMode === "oldest" ? difference : -difference) ||
        left.index - right.index
      );
    })
    .map(({ item }) => item);
}

function normalizedTimestamp(
  value: number | string | undefined,
): number | undefined {
  const timestamp = typeof value === "string" ? Date.parse(value) : value;
  return timestamp !== undefined && Number.isFinite(timestamp)
    ? timestamp
    : undefined;
}

/**
 * One session in the tree, in the list or as a search result (`meta` adds the
 * workspace line). Both truncate the same way: status and the start of the
 * title stay put and the full title is the tooltip. The row is a treeitem,
 * not a button, so it can hold the actions button and the rename field.
 */
const SessionRow = memo(function SessionRow({
  sessionId,
  blank,
  opening,
  status: rowStatus,
  statusLabel: rowStatusLabel,
  updatedLabel,
  pinned,
  tags,
  title,
  meta,
  selected,
  events,
  id,
  active,
  actions,
  menuOpen,
  menuId,
  rename,
  checked,
}: {
  sessionId: string;
  events: React.RefObject<{
    onSessionSelect: (id: string) => void;
    togglePicked: (id: string) => void;
    openSessionMenu: (
      id: string,
      anchor: HTMLElement,
      trigger: HTMLElement | null,
    ) => void;
  }>;
  title: string;
  meta?: string;
  selected: boolean;
  /** N77: picked or not while picking; then a click picks instead of opening. */
  checked?: boolean;
  id: string;
  active?: boolean;
  actions: boolean;
  menuOpen: boolean;
  menuId: string;
  rename: ReactNode;
  blank: ProductSidebarSession["blank"];
  opening: ProductSidebarSession["opening"];
  status: ProductSidebarSession["status"];
  statusLabel: ProductSidebarSession["statusLabel"];
  updatedLabel: ProductSidebarSession["updatedLabel"];
  pinned: ProductSidebarSession["pinned"];
  tags: ProductSidebarSession["tags"];
}) {
  const t = useUiText();
  const rowRef = useRef<HTMLDivElement>(null);
  const label = blank ? t("New session") : title;
  const status = opening ? "running" : (rowStatus ?? "idle");
  const statusLabel = opening
    ? t("Opening conversation")
    : rowStatusLabel && t(rowStatusLabel);
  const showStatus = status !== "idle";
  // "now" reads as a word; "5m"/"2h" stay compact in every language.
  const updated = updatedLabel && t(updatedLabel);
  const time = opening ? t("Opening…") : !blank && updated ? updated : "";
  const search = meta !== undefined;
  const className = [
    search ? styles.searchResultRow : styles.sessionRow,
    selected ? styles.selected : "",
    active ? styles.treeActive : "",
    actions ? styles.hasActions : "",
    menuOpen ? styles.menuOpen : "",
    rename ? styles.renaming : "",
  ]
    .filter(Boolean)
    .join(" ");

  const pickBox =
    checked === undefined ? null : (
      <span
        className={styles.pickBox}
        data-checked={checked || undefined}
        aria-hidden="true"
      >
        {checked ? (
          <CheckIcon size={18} className={styles.viewOptionsCheck} />
        ) : null}
      </span>
    );
  const statusSlot = (
    <span className={styles.statusSlot}>
      {showStatus ? <StatusDot status={status} label={statusLabel} /> : null}
    </span>
  );
  const titleText = rename ?? (
    <span
      className={search ? styles.searchResultTitle : styles.sessionTitle}
      title={label}
    >
      {label}
    </span>
  );
  const visibleTags =
    !rename && tags ? tags.slice(0, MAX_VISIBLE_ROW_TAGS) : [];
  const extraTagCount =
    !rename && tags && tags.length > MAX_VISIBLE_ROW_TAGS
      ? tags.length - MAX_VISIBLE_ROW_TAGS
      : 0;
  const extraTagLabel = extraTagCount > 0 ? `+${extraTagCount}` : "";
  const pinSlot = pinned ? (
    <span className={styles.pinBadge} title={t("Pinned")}>
      <PinIcon />
      <span className={styles.visuallyHidden}>{t("Pinned")}</span>
    </span>
  ) : null;
  const tagBadges =
    visibleTags.length > 0 ? (
      <span className={styles.sessionTags}>
        {visibleTags.map((tag) => (
          <span key={tag} className={styles.sessionTag} title={tag}>
            {tag}
          </span>
        ))}
        {extraTagLabel ? (
          <span
            className={styles.sessionTagOverflow}
            title={tags?.slice(MAX_VISIBLE_ROW_TAGS).join(", ")}
          >
            {extraTagLabel}
          </span>
        ) : null}
      </span>
    ) : null;
  const menuButton =
    actions && !rename ? (
      <button
        type="button"
        className={styles.rowMenuButton}
        aria-label={t("More actions for {title}", { title: label })}
        data-tip={t("More actions")}
        data-tip-side="right"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? menuId : undefined}
        // One Tab stop: only the open or keyboard-active row's button.
        tabIndex={selected || active ? 0 : -1}
        onClick={(event) => {
          event.stopPropagation();
          if (rowRef.current)
            events.current.openSessionMenu(
              sessionId,
              rowRef.current,
              event.currentTarget,
            );
        }}
      >
        <MoreIcon size={18} />
      </button>
    ) : null;

  return (
    <div
      ref={rowRef}
      id={id}
      data-session-id={sessionId}
      data-pinned={pinned ? "true" : undefined}
      className={className}
      role="treeitem"
      tabIndex={-1}
      aria-current={selected ? "page" : undefined}
      aria-selected={checked ?? selected}
      aria-busy={opening || undefined}
      // WCAG 2.5.3 (axe label-content-name-mismatch): the accessible name
      // must contain the row's visible text as a contiguous token sequence.
      // Visually hidden status/pin labels are excluded from axe's visible text,
      // so separate them with spaces from the concatenated visible text nodes.
      aria-label={
        search
          ? undefined
          : [
              showStatus ? statusLabel : "",
              pinned ? t("Pinned") : "",
              [label, time, ...visibleTags, extraTagLabel].join(""),
            ]
              .filter(Boolean)
              .join(" ")
      }
      onClick={() => {
        if (rename) return;
        if (checked !== undefined) events.current.togglePicked(sessionId);
        else events.current.onSessionSelect(sessionId);
      }}
      onContextMenu={
        actions && !rename
          ? (event) => {
              event.preventDefault();
              if (rowRef.current)
                events.current.openSessionMenu(sessionId, rowRef.current, null);
            }
          : undefined
      }
    >
      {search ? (
        <>
          <span className={styles.searchResultHeading}>
            {pickBox}
            {statusSlot}
            {pinSlot}
            {titleText}
            {menuButton}
          </span>
          <span className={styles.searchResultMeta} title={meta}>
            {opening ? t("Opening…") : meta}
          </span>
          {tagBadges}
        </>
      ) : (
        <>
          <span className={styles.sessionRowMain}>
            {pickBox}
            {statusSlot}
            {pinSlot}
            {titleText}
            {!rename && time ? (
              <span className={styles.sessionTime}>{time}</span>
            ) : null}
            {menuButton}
          </span>
          {tagBadges}
        </>
      )}
    </div>
  );
});

function StatusDot({
  status,
  label,
}: {
  status: ProductSessionStatus;
  label?: string | undefined;
}) {
  const t = useUiText();
  const accessibleLabel = label ?? t(defaultStatusLabel(status));
  return (
    <>
      <span
        className={styles.statusDot}
        data-status={status}
        title={accessibleLabel}
        aria-hidden="true"
      />
      <span className={styles.visuallyHidden}>{accessibleLabel}</span>
    </>
  );
}

function defaultStatusLabel(status: ProductSessionStatus): string {
  switch (status) {
    case "idle":
      return "Idle";
    case "running":
      return "Running";
    case "waiting":
      return "Waiting for input";
    case "completed":
      return "Completed";
    case "attention":
      return "Completed with failed steps";
    case "failed":
      return "Failed";
  }
}

function LoadingRows() {
  const t = useUiText();
  return (
    <div className={styles.loadingState} aria-label={t("Loading workspaces")}>
      <span />
      <span />
      <span />
    </div>
  );
}

interface IconProps {
  className?: string | undefined;
}

function SvgIcon({ className, children }: IconProps & { children: ReactNode }) {
  return <svg {...svgProps(18, "0 0 24 24", className)}>{children}</svg>;
}

function PanelIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <rect x="3.5" y="4" width="17" height="16" rx="2" />
      <path d="M9 4v16" />
    </SvgIcon>
  );
}

function AddWorkspaceIcon() {
  return (
    <SvgIcon>
      <path d="M3.5 7.5h6l2 2h9v9.5a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V7.5Z" />
      <path d="M16.5 3.5v5M14 6h5" />
    </SvgIcon>
  );
}

function SelectIcon() {
  return (
    <SvgIcon>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </SvgIcon>
  );
}

function FolderIcon({ open }: { open: boolean }) {
  return (
    <SvgIcon className={styles.folderIcon}>
      {open ? (
        <path d="M3.5 9h17l-2 10H5.5l-2-10Zm1-4h5l2 2h8v2h-16V6a1 1 0 0 1 1-1Z" />
      ) : (
        <path d="M3.5 6.5A1.5 1.5 0 0 1 5 5h4.5l2 2H19a1.5 1.5 0 0 1 1.5 1.5V19h-17V6.5Z" />
      )}
    </SvgIcon>
  );
}

function ChevronIcon({ className }: IconProps) {
  return (
    <SvgIcon className={`${styles.chevronIcon} ${className ?? ""}`}>
      <path d="m9 6 6 6-6 6" />
    </SvgIcon>
  );
}

function PinIcon() {
  return (
    <SvgIcon className={styles.pinIcon}>
      <path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76Z" />
    </SvgIcon>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CORE_UI_METHODS,
  supportsMethod,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { ArrowLeftIcon, FileIcon } from "../../ui/Icon.tsx";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { SentFilePreview } from "../side-panel/SentFilePreview.tsx";
import { isWorkspaceUpload } from "../timeline/attachments.ts";
import { createSessionAttachmentAccess } from "../timeline/session-attachment-access.ts";
import {
  countByCategory,
  filterRecentOutputs,
  formatTypeLabel,
  orderSessionsForRecentOutputs,
  RECENT_OUTPUT_FILTERS,
  RECENT_OUTPUT_SESSION_PAGE,
  sortRecentOutputs,
  type RecentOutputFilter,
  type RecentOutputRecord,
  type RecentOutputSession,
} from "./recent-outputs-model.ts";
import {
  loadRecentOutputs,
  recentOutputsSignature,
} from "./recent-outputs-cache.ts";
import styles from "./RecentOutputsPage.module.css";

export interface RecentOutputsPageProps {
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities;
  /** Authorized sessions for the current account/profile (Code + Chat when enabled). */
  sessions: readonly RecentOutputSession[];
  /** Jump back to the originating session without mixing Chat and Code modes. */
  onOpenSourceSession: (record: RecentOutputRecord) => Promise<boolean>;
  /** N86: the output picked in the palette, shown in the preview. */
  initialSelectedId?: string | undefined;
}

const FILTER_LABELS: Readonly<Record<RecentOutputFilter, string>> = {
  all: "All",
  document: "Documents",
  code: "Code",
  data: "Data",
  image: "Images",
  media: "Audio & video",
  other: "Other",
};

export function RecentOutputsPage({
  client,
  capabilities,
  sessions,
  onOpenSourceSession,
  initialSelectedId,
}: RecentOutputsPageProps) {
  const t = useUiText();
  const { language } = usePreferences();
  const locale = language === "zh" ? "zh-CN" : "en-US";
  const hydrateSupported = supportsMethod(
    capabilities,
    CORE_UI_METHODS.SESSION_HYDRATE,
  );
  const [filter, setFilter] = useState<RecentOutputFilter>("all");
  const [sessionLimit, setSessionLimit] = useState(RECENT_OUTPUT_SESSION_PAGE);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<readonly RecentOutputRecord[]>([]);
  const [failedSessions, setFailedSessions] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId ?? null,
  );
  const [openingSource, setOpeningSource] = useState(false);
  const [jumpNotice, setJumpNotice] = useState<string | null>(null);
  const [previewRevision, setPreviewRevision] = useState(0);
  const autoSelectDismissedRef = useRef(false);
  const rowRefs = useRef(new Map<string, HTMLButtonElement | null>());

  const orderedSessions = useMemo(
    () => orderSessionsForRecentOutputs(sessions),
    [sessions],
  );
  const sessionsById = useMemo(
    () => new Map(orderedSessions.map((row) => [row.sessionId, row])),
    [orderedSessions],
  );
  const targetSessions = useMemo(
    () => orderedSessions.slice(0, sessionLimit),
    [orderedSessions, sessionLimit],
  );
  const targetSessionSignature = useMemo(
    () => recentOutputsSignature(targetSessions),
    [targetSessions],
  );
  const usedRefresh = useRef(refreshNonce);

  useEffect(() => {
    if (!hydrateSupported || targetSessions.length === 0) {
      setLoading(false);
      setRecords([]);
      setFailedSessions(0);
      return;
    }
    const controller = new AbortController();
    const refresh = usedRefresh.current !== refreshNonce;
    usedRefresh.current = refreshNonce;
    setLoading(true);
    void loadRecentOutputs(client, targetSessions, refresh).then(
      (result) => {
        if (controller.signal.aborted) return;
        setRecords(result.records);
        setFailedSessions(result.failedSessions);
        setLoading(false);
      },
      () => {
        if (controller.signal.aborted) return;
        setLoading(false);
      },
    );
    return () => controller.abort();
    // targetSessionSignature tracks session identity + server updatedAt changes
    // without re-hydrating every time a session is renamed in the sidebar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, hydrateSupported, targetSessionSignature, refreshNonce]);

  // Drop deleted sessions immediately and sort newest first.
  const activeRecords = useMemo(
    () =>
      sortRecentOutputs(
        records.filter((record) => sessionsById.has(record.sessionId)),
      ),
    [records, sessionsById],
  );
  const counts = useMemo(() => countByCategory(activeRecords), [activeRecords]);
  const visibleRecords = useMemo(
    () => filterRecentOutputs(activeRecords, filter),
    [activeRecords, filter],
  );
  const selected = useMemo(
    () => visibleRecords.find((record) => record.id === selectedId) ?? null,
    [visibleRecords, selectedId],
  );

  useEffect(() => {
    // A pick from the search palette waits for the list it came from.
    if (loading || !records.length) return;
    if (selectedId && !visibleRecords.some((item) => item.id === selectedId)) {
      setSelectedId(null);
      setJumpNotice(null);
      return;
    }
    // On desktop split view, open the newest generated file immediately.
    const newest = visibleRecords[0];
    if (
      !selectedId &&
      !autoSelectDismissedRef.current &&
      newest &&
      typeof window !== "undefined" &&
      window.matchMedia?.("(min-width: 960px)").matches
    ) {
      setSelectedId(newest.id);
    }
  }, [loading, records.length, selectedId, visibleRecords]);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector('[role="dialog"]')) return;
      const previousId = selected.id;
      autoSelectDismissedRef.current = true;
      setSelectedId(null);
      setJumpNotice(null);
      queueMicrotask(() => rowRefs.current.get(previousId)?.focus());
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  const selectedAccess = useMemo(() => {
    if (!selected) return null;
    return createSessionAttachmentAccess({
      client,
      capabilities,
      sessionId: selected.sessionId,
      profileId: selected.profileId,
      workspaceRoot: selected.workspaceRoot,
      getSizeMetadata: (reference) =>
        reference === selected.reference ? selected.sizeBytes : undefined,
    });
  }, [client, capabilities, selected]);

  const timeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale],
  );

  const sessionTitleOf = (record: RecentOutputRecord): string => {
    const live = sessionsById.get(record.sessionId);
    const title = live?.title?.trim();
    if (title) return title;
    const shortId = record.sessionId.split(/[:#]/).at(-1) || record.sessionId;
    return t("Session {id}", { id: shortId.slice(0, 12) });
  };

  const formatTime = (ms: number | null): string =>
    ms === null ? t("Time unknown") : timeFormatter.format(new Date(ms));

  const renderTypeBadge = (record: RecentOutputRecord): string => {
    const label = formatTypeLabel(record.reference, record.kind);
    return label.literal ?? t(label.key);
  };

  const handleJump = async (record: RecentOutputRecord) => {
    if (openingSource) return;
    setOpeningSource(true);
    setJumpNotice(null);
    try {
      const opened = await onOpenSourceSession(record);
      if (!opened) {
        setJumpNotice(
          t(
            "Could not open this session. It may have been deleted or become unavailable.",
          ),
        );
        setRefreshNonce((n) => n + 1);
      }
    } finally {
      setOpeningSource(false);
    }
  };

  const remainingSessions = Math.max(
    0,
    orderedSessions.length - targetSessions.length,
  );

  if (!hydrateSupported) {
    return (
      <div className={styles.scroll}>
        <section className={styles.page} aria-label={t("Recent outputs")}>
          <div className={styles.heading}>
            <div>
              <h2>{t("Recent outputs")}</h2>
              <p>
                {t(
                  "This server does not support reading delivered files across sessions.",
                )}
              </p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={styles.scroll}>
      <section
        className={styles.page}
        aria-label={t("Recent outputs")}
        aria-busy={loading}
      >
        <div className={styles.heading}>
          <div>
            <h2>{t("Recent outputs")}</h2>
            <p>
              {t(
                "Files Octos delivered across your recent sessions, newest first.",
              )}
            </p>
          </div>
          <button
            type="button"
            className={styles.button}
            disabled={loading}
            onClick={() => {
              setJumpNotice(null);
              setPreviewRevision((n) => n + 1);
              setRefreshNonce((n) => n + 1);
            }}
          >
            {loading ? t("Refreshing…") : t("Refresh")}
          </button>
        </div>

        <div
          className={styles.filters}
          role="group"
          aria-label={t("Filter by file type")}
        >
          {RECENT_OUTPUT_FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              className={styles.filterChip}
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setJumpNotice(null);
              }}
            >
              <span>{t(FILTER_LABELS[key])}</span>
              <span className={styles.filterCount}>{counts[key]}</span>
            </button>
          ))}
        </div>

        {failedSessions > 0 ? (
          <p className={styles.notice} role="status">
            {t("Could not read deliveries from {count} sessions.", {
              count: failedSessions,
            })}
          </p>
        ) : null}

        {loading && activeRecords.length === 0 ? (
          <div className={styles.empty} role="status">
            <p>{t("Loading recent outputs…")}</p>
          </div>
        ) : activeRecords.length === 0 ? (
          <div className={styles.empty}>
            <p>
              {t(
                "No delivered files yet. Files Octos sends with its replies across your sessions appear here.",
              )}
            </p>
          </div>
        ) : (
          <div
            className={styles.layout}
            data-detail-open={selected ? "true" : "false"}
          >
            <div className={styles.listColumn}>
              {visibleRecords.length === 0 ? (
                <div className={styles.empty}>
                  <p>{t("No delivered files match this type.")}</p>
                  <button
                    type="button"
                    className={styles.button}
                    onClick={() => setFilter("all")}
                  >
                    {t("Show all")}
                  </button>
                </div>
              ) : (
                <ul className={styles.list}>
                  {visibleRecords.map((record) => {
                    const isSelected = selected?.id === record.id;
                    return (
                      <li key={record.id}>
                        <button
                          ref={(node) => {
                            rowRefs.current.set(record.id, node);
                          }}
                          type="button"
                          className={styles.row}
                          aria-pressed={isSelected}
                          onClick={() => {
                            setSelectedId(record.id);
                            setJumpNotice(null);
                          }}
                        >
                          <span className={styles.rowIcon} aria-hidden="true">
                            <FileIcon />
                          </span>
                          <span className={styles.rowBody}>
                            <span className={styles.rowHeader}>
                              <span className={styles.fileName}>
                                {record.name}
                              </span>
                              <span className={styles.typeBadge}>
                                {renderTypeBadge(record)}
                              </span>
                            </span>
                            <span className={styles.rowMeta}>
                              <span className={styles.sessionName}>
                                {sessionTitleOf(record)}
                              </span>
                              <span className={styles.scopePill}>
                                {record.workMode === "chat"
                                  ? t("Chat")
                                  : record.workspaceLabel}
                              </span>
                            </span>
                            <span className={styles.time}>
                              {formatTime(record.deliveredAtMs)}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {remainingSessions > 0 ? (
                <div className={styles.pager}>
                  <button
                    type="button"
                    className={styles.button}
                    disabled={loading}
                    onClick={() =>
                      setSessionLimit((n) => n + RECENT_OUTPUT_SESSION_PAGE)
                    }
                  >
                    {t("Load older sessions ({count} more)", {
                      count: remainingSessions,
                    })}
                  </button>
                </div>
              ) : null}
            </div>

            <div className={styles.previewColumn}>
              {selected && selectedAccess ? (
                <>
                  <div className={styles.previewHeader}>
                    <div className={styles.previewTitleGroup}>
                      <button
                        type="button"
                        className={`${styles.button} ${styles.backButton}`}
                        onClick={() => {
                          const previousId = selected.id;
                          autoSelectDismissedRef.current = true;
                          setSelectedId(null);
                          setJumpNotice(null);
                          queueMicrotask(() =>
                            rowRefs.current.get(previousId)?.focus(),
                          );
                        }}
                      >
                        <ArrowLeftIcon />
                        {t("Back to list")}
                      </button>
                      <h3>{selected.name}</h3>
                      <div className={styles.rowMeta}>
                        <span className={styles.sessionName}>
                          {sessionTitleOf(selected)}
                        </span>
                        <span className={styles.scopePill}>
                          {selected.workMode === "chat"
                            ? t("Chat")
                            : selected.workspaceLabel}
                        </span>
                        <span className={styles.time}>
                          {formatTime(selected.deliveredAtMs)}
                        </span>
                      </div>
                    </div>
                    <div className={styles.previewActions}>
                      <button
                        type="button"
                        className={`${styles.button} ${styles.primaryButton}`}
                        disabled={openingSource}
                        onClick={() => void handleJump(selected)}
                      >
                        {openingSource
                          ? t("Opening…")
                          : t("Open source session")}
                      </button>
                    </div>
                  </div>
                  {jumpNotice ? (
                    <p className={styles.notice} role="status">
                      {jumpNotice}
                    </p>
                  ) : null}
                  <SentFilePreview
                    key={`${selected.id}:${previewRevision}`}
                    reference={selected.reference}
                    workspaceFile={isWorkspaceUpload(selected.reference)}
                    access={selectedAccess}
                  />
                </>
              ) : (
                <div className={styles.empty}>
                  <p>
                    {t(
                      "Select a delivered file to preview it here or jump back to its session.",
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

import { downloadText } from "../../shared/download-text.ts";
import { prefersReducedMotion } from "../preferences/motion.ts";
import { randomUUID } from "../../shared/uuid.ts";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  APPUI_MEMORY_ENTRY_METHODS,
  APPUI_MEMORY_PROMOTE_METHOD,
  APPUI_MEMORY_SESSION_SCOPE_FEATURE,
  supportsFeature,
  APPUI_MEMORY_REQUEST_METHOD,
  CORE_UI_METHODS,
  supportsMethod,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import type {
  MemoryEntityDetail,
  MemoryLoadResult,
  MemoryOverview,
  MemoryRecord,
  MemoryRecordKind,
  MemoryEntries as MemoryEntryList,
} from "@octos-org/octoscode-client/memory";
import { errorMessage } from "../../shared/errors.ts";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import {
  CORE_RELEASES,
  CoreUpgradeNotice,
  coreUpgrade,
} from "../connection/core-requirements.tsx";
import styles from "./MemorySettings.module.css";
import {
  mayHaveMore,
  memoryExportFileName,
  memoryExportJson,
  memoryExportMarkdown,
  type MemoryExportFormat,
  type MemoryExportScope,
} from "./memory-export.ts";
import {
  fingerprinted,
  importBatches,
  ingestFailure,
  readBack,
  readBackVerdict,
  type ImportRecord,
} from "./memory-import.ts";
import { MemoryEntries } from "./MemoryEntries.tsx";
import {
  isDefaultMemoryProfile,
  MemoryImport,
  type ImportOutcome,
} from "./MemoryImport.tsx";
import {
  dropImportRun,
  importRun,
  publishImportRun,
  startImportRun,
  useImportRun,
  type ImportRun,
} from "./import-runs.ts";

/** How many results a search asks for (Core's upper bound is 50; no paging). */
const SEARCH_LIMIT = 50;

function parseSources(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(/[,，]/)
        .map((part) => part.trim())
        .filter((part) => part.length > 0),
    ),
  ];
}

const MarkdownBody = lazy(() =>
  import("../markdown/MarkdownBody.tsx").then((module) => ({
    default: module.MarkdownBody,
  })),
);

interface MemorySettingsContentProps {
  client: OctosUiClient;
  authenticatedProfileId: string | null;
  sessionProfileId: string;
  sessionId: string;
  capabilities: UiProtocolCapabilities;
  /** Reports whether an active long-term memory edit has unsaved changes. */
  onUnsavedEditChange?: (dirty: boolean) => void;
  /** Pending dialog close or section switch waiting on unsaved-draft confirmation. */
  leaveIntent?: "close" | "section" | null;
  onCancelLeave?: () => void;
  onConfirmLeave?: () => void;
  /** The connected Core's version: undefined until known, null when unreported. */
  serverVersion?: string | null | undefined;
}

export function MemorySettingsContent({
  client,
  authenticatedProfileId,
  sessionProfileId,
  sessionId,
  capabilities,
  onUnsavedEditChange,
  leaveIntent = null,
  onCancelLeave,
  onConfirmLeave,
  serverVersion,
}: MemorySettingsContentProps) {
  const t = useUiText();
  const sessionScoped = supportsFeature(
    capabilities,
    APPUI_MEMORY_SESSION_SCOPE_FEATURE,
  );
  const memorySessionId = sessionScoped ? sessionId : undefined;
  const scopeVerified =
    sessionScoped ||
    (Boolean(authenticatedProfileId) &&
      authenticatedProfileId === sessionProfileId);
  const memoryBodyRef = useRef<HTMLTextAreaElement>(null);
  const memoryTitleRef = useRef<HTMLInputElement>(null);
  const canEntity = supportsMethod(capabilities, CORE_UI_METHODS.MEMORY_ENTITY);
  const canSearch = supportsMethod(capabilities, CORE_UI_METHODS.MEMORY_SEARCH);
  const canLoad = supportsMethod(capabilities, CORE_UI_METHODS.MEMORY_LOAD);
  const canIngest = supportsMethod(capabilities, CORE_UI_METHODS.MEMORY_INGEST);
  const canRequest = supportsMethod(capabilities, APPUI_MEMORY_REQUEST_METHOD);
  const canPromote = supportsMethod(capabilities, APPUI_MEMORY_PROMOTE_METHOD);
  const canEntries = supportsMethod(
    capabilities,
    APPUI_MEMORY_ENTRY_METHODS.ENTRIES,
  );
  const canEdit =
    canEntries && supportsMethod(capabilities, APPUI_MEMORY_ENTRY_METHODS.EDIT);
  const canDelete =
    canEntries &&
    supportsMethod(capabilities, APPUI_MEMORY_ENTRY_METHODS.DELETE);
  const scopeUpgrade = coreUpgrade(
    scopeVerified,
    CORE_RELEASES.sessionMemory,
    serverVersion,
  );
  const editingUpgrade = coreUpgrade(
    canEdit && canDelete,
    CORE_RELEASES.memoryEditing,
    serverVersion,
  );
  /** Bumped by Refresh so the entry list reads the server again too. */
  const [entriesEpoch, setEntriesEpoch] = useState(0);
  const [discardEpoch, setDiscardEpoch] = useState(0);
  const [entriesUnsaved, setEntriesUnsaved] = useState(false);
  const [editingDoc, setEditingDoc] = useState<{
    id: string;
    title: string;
    abstract: string;
    body: string;
  } | null>(null);
  const [pendingRefresh, setPendingRefresh] = useState(false);
  const leaveGuardRef = useRef<HTMLDivElement>(null);
  const onUnsavedEditChangeRef = useRef(onUnsavedEditChange);
  onUnsavedEditChangeRef.current = onUnsavedEditChange;
  const [overview, setOverview] = useState<MemoryOverview | null>(null);
  /** The long-term entries on screen, as the list reported them. */
  const [listed, setListed] = useState<{
    list: MemoryEntryList | null;
    stale: boolean;
  } | null>(null);
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [kindFilter, setKindFilter] = useState<"" | MemoryRecordKind>("");
  const [hits, setHits] = useState<MemoryRecord[] | null>(null);
  const [entity, setEntity] = useState<MemoryEntityDetail | null>(null);
  const [record, setRecord] = useState<MemoryLoadResult | null>(null);
  const [loading, setLoading] = useState(true);
  /** Which action owns the single in-flight slot; feedback names it. */
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const busy = busyAction !== null;
  const docUnsaved =
    editingDoc !== null &&
    busyAction !== "doc-edit" &&
    (!record ||
      record.record.id !== editingDoc.id ||
      editingDoc.title !== record.record.title ||
      editingDoc.abstract !== record.record.abstract ||
      editingDoc.body !== (record.record.body ?? ""));
  const hasUnsavedEdit = entriesUnsaved || docUnsaved;
  const handleUnsavedEditChange = useCallback((dirty: boolean) => {
    setEntriesUnsaved(dirty);
  }, []);
  useEffect(() => {
    onUnsavedEditChangeRef.current?.(hasUnsavedEdit);
    if (!hasUnsavedEdit) setPendingRefresh(false);
  }, [hasUnsavedEdit]);
  useEffect(() => () => onUnsavedEditChangeRef.current?.(false), []);
  useEffect(() => {
    if (!pendingRefresh && !leaveIntent) return;
    const node = leaveGuardRef.current;
    if (!node || typeof node.scrollIntoView !== "function") return;
    const reduced = prefersReducedMotion();
    node.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "nearest",
    });
  }, [pendingRefresh, leaveIntent]);
  /** State settles after the event loop; a ref stops a same-tick second click. */
  const inflight = useRef(false);
  const detailRef = useRef<HTMLElement>(null);
  const [detailRevealSeq, setDetailRevealSeq] = useState(0);
  // N90: the failure itself, so its code reaches the details.
  const [overviewError, setOverviewError] = useState<unknown>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailNotice, setDetailNotice] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [addNotice, setAddNotice] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [abstract, setAbstract] = useState("");
  const [body, setBody] = useState("");

  useEffect(() => {
    if (!detailRevealSeq) return;
    const node = detailRef.current;
    if (!node || typeof node.scrollIntoView !== "function") return;
    const reduced = prefersReducedMotion();
    node.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "nearest",
    });
  }, [detailRevealSeq]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setOverviewError(null);
    setSearchError(null);
    setDetailError(null);
    setDetailNotice(null);
    setAddError(null);
    setAddNotice(null);
    setOverview(null);
    setHits(null);
    setEntity(null);
    setRecord(null);
    setEditingDoc(null);
    setSearchedFor(null);
    setSearchedSources([]);
    setSearchedKind(null);
    if (!scopeVerified) {
      setLoading(false);
      return;
    }
    void client
      .memoryCommands(capabilities, memorySessionId)
      .then(
        (commands) => commands.overview(),
        (reason: unknown) => {
          if (current) {
            setOverviewError(reason ?? "memory read failed");
            setLoading(false);
          }
        },
      )
      .then(
        (result) => {
          if (current && result) {
            setOverview(result);
            setLoading(false);
          }
        },
        (reason: unknown) => {
          if (current) {
            setOverviewError(reason ?? "memory read failed");
            setLoading(false);
          }
        },
      );
    return () => {
      current = false;
    };
  }, [client, capabilities, scopeVerified, memorySessionId]);

  const [searchedFor, setSearchedFor] = useState<string | null>(null);
  const [searchedSources, setSearchedSources] = useState<readonly string[]>([]);
  const [searchedKind, setSearchedKind] = useState<MemoryRecordKind | null>(
    null,
  );
  const search = async (overrides?: {
    query?: string;
    sources?: readonly string[];
    kind?: "" | MemoryRecordKind;
  }) => {
    const nextQuery = (overrides?.query ?? query).trim();
    const nextSources = overrides?.sources ?? parseSources(sourceFilter);
    const nextKind = overrides?.kind ?? kindFilter;
    if (busy || !nextQuery) return;
    if (inflight.current) return;
    inflight.current = true;
    setBusyAction("search");
    setSearchError(null);
    try {
      const commands = await client.memoryCommands(
        capabilities,
        memorySessionId,
      );
      const result = await commands.search(nextQuery, {
        limit: SEARCH_LIMIT,
        ...(nextSources.length ? { sources: nextSources } : {}),
        ...(nextKind ? { kinds: [nextKind] } : {}),
      });
      setHits(result);
      setHitsBeforeImport(false);
      setSearchedFor(nextQuery);
      setSearchedSources(nextSources);
      setSearchedKind(nextKind || null);
      setRecord(null);
      setEntity(null);
      setEditingDoc(null);
      setDetailError(null);
      setDetailNotice(null);
    } catch (reason) {
      // The old hits stay, labeled with the query they answered (T-0395).
      setSearchError(errorMessage(reason));
    } finally {
      inflight.current = false;
      setBusyAction(null);
    }
  };

  const clearSearch = () => {
    if (busy) return;
    setQuery("");
    setSourceFilter("");
    setKindFilter("");
    setHits(null);
    setSearchedFor(null);
    setSearchedSources([]);
    setSearchedKind(null);
    setSearchError(null);
    setHitsBeforeImport(false);
    setRecord(null);
    setEditingDoc(null);
    setDetailError(null);
    setDetailNotice(null);
  };

  const openEntity = async (name: string) => {
    if (busy) return;
    if (inflight.current) return;
    inflight.current = true;
    setBusyAction("entity");
    setDetailError(null);
    setDetailNotice(null);
    try {
      const commands = await client.memoryCommands(
        capabilities,
        memorySessionId,
      );
      setEntity(await commands.entity(name));
      setRecord(null);
      setEditingDoc(null);
      setDetailRevealSeq((seq) => seq + 1);
    } catch (reason) {
      setDetailError(errorMessage(reason));
      setDetailRevealSeq((seq) => seq + 1);
    } finally {
      inflight.current = false;
      setBusyAction(null);
    }
  };

  const openRecord = async (id: string) => {
    if (busy) return;
    if (inflight.current) return;
    inflight.current = true;
    setBusyAction("record");
    setDetailError(null);
    setDetailNotice(null);
    try {
      const commands = await client.memoryCommands(
        capabilities,
        memorySessionId,
      );
      setRecord(await commands.load(id));
      setEntity(null);
      setEditingDoc(null);
      setDetailRevealSeq((seq) => seq + 1);
    } catch (reason) {
      setDetailError(errorMessage(reason));
      setDetailRevealSeq((seq) => seq + 1);
    } finally {
      inflight.current = false;
      setBusyAction(null);
    }
  };

  const saveDocumentEdit = async () => {
    if (
      !editingDoc ||
      !record ||
      record.record.id !== editingDoc.id ||
      record.record.kind !== "document" ||
      busy ||
      !editingDoc.title.trim() ||
      !editingDoc.abstract.trim() ||
      !editingDoc.body.trim()
    ) {
      return;
    }
    if (inflight.current) return;
    inflight.current = true;
    setBusyAction("doc-edit");
    setDetailError(null);
    setDetailNotice(null);
    try {
      const commands = await client.memoryCommands(
        capabilities,
        memorySessionId,
      );
      await commands.ingest([
        {
          id: record.record.id,
          kind: "document",
          source: record.record.source,
          timestamp: record.record.timestamp ?? new Date().toISOString(),
          title: editingDoc.title.trim(),
          abstract: editingDoc.abstract.trim(),
          body: editingDoc.body.trim(),
        },
      ]);
      setEditingDoc(null);
      if (canLoad) {
        setRecord(await commands.load(record.record.id));
        setDetailNotice(t("Saved. The detail below is the server's copy."));
      } else {
        setDetailNotice(t("Saved."));
      }
      if (searchedFor !== null && canSearch) {
        try {
          const refreshed = await commands.search(searchedFor, {
            limit: SEARCH_LIMIT,
            ...(searchedSources.length ? { sources: searchedSources } : {}),
            ...(searchedKind ? { kinds: [searchedKind] } : {}),
          });
          setHits(refreshed);
        } catch {
          // Leave existing search hits as-is if the background refresh fails.
        }
      }
    } catch (reason) {
      setDetailError(
        t("Not saved: {reason}", { reason: errorMessage(reason) }),
      );
    } finally {
      inflight.current = false;
      setBusyAction(null);
    }
  };

  const ingest = async () => {
    if (busy || !title.trim() || !abstract.trim() || !body.trim()) return;
    if (inflight.current) return;
    inflight.current = true;
    setBusyAction("ingest");
    setAddError(null);
    setAddNotice(null);
    try {
      const id = `doc:octoscode-web:${randomUUID()}`;
      const commands = await client.memoryCommands(
        capabilities,
        memorySessionId,
      );
      await commands.ingest([
        {
          id,
          kind: "document",
          source: "octoscode-web",
          timestamp: new Date().toISOString(),
          title: title.trim(),
          abstract: abstract.trim(),
          body: body.trim(),
        },
      ]);
      // Say where it went: Recall, found by search, not the editable list.
      setAddNotice(
        canLoad
          ? t(
              "Saved “{title}” as a reference document. It's open in Detail; find it again with Search memories.",
              { title: title.trim() },
            )
          : t(
              "Saved “{title}” as a reference document. Find it with Search memories.",
              { title: title.trim() },
            ),
      );
      if (canLoad) {
        setRecord(await commands.load(id));
        setDetailError(null);
        setDetailRevealSeq((seq) => seq + 1);
      } else {
        setRecord(null);
      }
      setEntity(null);
      setTitle("");
      setAbstract("");
      setBody("");
    } catch (reason) {
      setAddError(errorMessage(reason));
    } finally {
      inflight.current = false;
      setBusyAction(null);
    }
  };

  const requestMemory = async () => {
    if (busy || !body.trim()) return;
    if (inflight.current) return;
    inflight.current = true;
    setBusyAction("request");
    setAddError(null);
    setAddNotice(null);
    try {
      const commands = await client.memoryCommands(
        capabilities,
        memorySessionId,
      );
      const result = await commands.request(`web:${randomUUID()}`, body.trim());
      if (result.status === "accepted") {
        setAddNotice(
          result.refreshEnabled
            ? t(
                "Octos will remember it. It's a staging note until Octos files it into Long-term memory, where you can edit or delete it.",
              )
            : t(
                "Octos received it, but background filing is off on this server, so it stays a staging note for now.",
              ),
        );
        setBody("");
      } else if (result.status === "failed") {
        setAddError(
          result.reason
            ? t("Octos couldn't save this memory request: {reason}", {
                reason: result.reason,
              })
            : t("Octos couldn't save this memory request. Try again later."),
        );
      } else {
        setAddError(
          result.reason
            ? t("Octos didn't accept this request ({status}): {reason}", {
                status: result.status,
                reason: result.reason,
              })
            : t("Octos didn't accept this request: {status}.", {
                status: result.status,
              }),
        );
      }
      overviewAfterChange();
    } catch (reason) {
      setAddError(errorMessage(reason));
    } finally {
      inflight.current = false;
      setBusyAction(null);
    }
  };

  const promote = async () => {
    if (busy) return;
    if (inflight.current) return;
    inflight.current = true;
    setBusyAction("promote");
    setAddError(null);
    setAddNotice(null);
    try {
      const commands = await client.memoryCommands(
        capabilities,
        memorySessionId,
      );
      const result = await commands.promote("octoscode-web");
      setAddNotice(
        !result.count
          ? t(
              "Nothing to hand over yet: only unpromoted documents saved here that have been opened at least once qualify.",
            )
          : result.refreshEnabled
            ? t(
                "Handed {count} document(s) to Octos. What's worth keeping will appear in Long-term memory.",
                { count: result.count },
              )
            : t(
                "Handed {count} document(s) to Octos, but background filing is off on this server, so they stay staging notes for now.",
                { count: result.count },
              ),
      );
      overviewAfterChange();
    } catch (reason) {
      setAddError(errorMessage(reason));
    } finally {
      inflight.current = false;
      setBusyAction(null);
    }
  };

  // What an export covers is what the page shows, labelled as it is shown.
  const searchExport = useMemo<MemoryExportScope | null>(
    () =>
      hits?.length && searchedFor !== null
        ? {
            kind: "search",
            profileId: sessionProfileId,
            query: searchedFor,
            ...(searchedSources.length ? { sources: searchedSources } : {}),
            ...(searchedKind ? { kinds: [searchedKind] } : {}),
            records: hits,
            limit: SEARCH_LIMIT,
          }
        : null,
    [hits, searchedFor, searchedSources, searchedKind, sessionProfileId],
  );
  // Long-term memory exports what the page shows: the listed entries or, where
  // the server lists none (or cannot), the document. Nothing is read for it.
  const longTermExport = useMemo<ExportOrReason | null>(() => {
    if (!overview) return null;
    const base = {
      kind: "long-term" as const,
      profileId: sessionProfileId,
      updatedAt: overview.longTermUpdatedAt,
    };
    if (canEntries) {
      if (listed?.stale)
        return {
          reason: t(
            "This list may be out of date. Use Refresh to read it from the server.",
          ),
        };
      if (!listed?.list) return { reason: t("Waiting for the server…") };
      const { entries, total, truncated } = listed.list;
      if (entries.length)
        return {
          scope: {
            ...base,
            content: { source: "entries", entries, total, truncated },
          },
        };
    }
    return overview.longTerm
      ? {
          scope: {
            ...base,
            content: {
              source: "document",
              document: {
                text: overview.longTerm,
                truncated: overview.longTermTruncated,
                totalBytes: overview.longTermTotalBytes,
              },
            },
          },
        }
      : { reason: t("There is no long-term memory to export yet.") };
  }, [overview, listed, canEntries, sessionProfileId, t]);
  const dailyExport = useMemo<ExportOrReason | null>(
    () =>
      !overview
        ? null
        : overview.today || overview.recent.length
          ? {
              scope: {
                kind: "daily",
                profileId: sessionProfileId,
                today: {
                  text: overview.today,
                  truncated: overview.todayTruncated,
                  totalBytes: overview.todayTotalBytes,
                },
                recent: overview.recent,
              },
            }
          : { reason: t("There are no daily notes to export yet.") },
    [overview, sessionProfileId, t],
  );
  const detailExport = useMemo<MemoryExportScope | null>(
    () =>
      entity
        ? { kind: "entity", profileId: sessionProfileId, entity }
        : record
          ? { kind: "record", profileId: sessionProfileId, loaded: record }
          : null,
    [entity, record, sessionProfileId],
  );

  // One import run per memory scope: its batches keep the fingerprints they
  // were first sent with, so a retry sends exactly the same records. It
  // lives outside this component (import-runs.ts), so a reconnect that
  // remounts the page keeps it, and another Session's page never shows it.
  const scopeKey = `${sessionProfileId}\u0000${memorySessionId ?? ""}`;
  const live = useRef({
    client,
    capabilities,
    scopeKey,
    searchedFor,
    searchedSources,
    searchedKind,
    record,
  });
  live.current = {
    client,
    capabilities,
    scopeKey,
    searchedFor,
    searchedSources,
    searchedKind,
    record,
  };
  const lastImport = useImportRun(scopeKey);
  const [hitsBeforeImport, setHitsBeforeImport] = useState(false);

  const liveCommands = () =>
    live.current.client.memoryCommands(
      live.current.capabilities,
      memorySessionId,
    );

  /** Reads the stopped batch back once and settles what can be settled. */
  const settleUncertain = async (run: ImportRun) => {
    const stop = run.outcome.stop;
    if (!stop || stop.kind !== "uncertain") return;
    if (!canLoad) {
      stop.readBack = "unavailable";
      stop.verdict = "unknown";
      return;
    }
    const batch = run.batches[stop.batch - 1]!;
    let found;
    try {
      const commands = await liveCommands();
      found = await readBack(batch, (id) => commands.load(id));
    } catch {
      found = { asSent: 0, missing: 0, different: 0, unreadable: batch.length };
    }
    stop.readBack = found;
    stop.verdict = readBackVerdict(found, batch.length);
    if (stop.verdict === "written") {
      run.outcome.confirmed += batch.length;
      if (stop.batch === run.batches.length) delete run.outcome.stop;
    }
  };

  /** Sends batches in order from `from`; a failure stops the rest. */
  const sendFrom = async (run: ImportRun, from: number) => {
    delete run.outcome.stop;
    let commands;
    try {
      commands = await liveCommands();
    } catch (reason) {
      // Nothing was sent: the memory commands never became available.
      run.outcome.stop = {
        batch: from + 1,
        size: run.batches[from]!.length,
        kind: "unsent",
        reason: errorMessage(reason),
      };
      return;
    }
    for (let index = from; index < run.batches.length; index += 1) {
      const batch = run.batches[index]!;
      try {
        const result = await commands.ingest(
          batch.map((entry) => ({ ...entry })),
        );
        run.outcome.sent += batch.length;
        run.outcome.inserted += result.inserted;
        run.outcome.updated += result.updated;
        run.outcome.unchanged += result.unchanged;
      } catch (reason) {
        run.outcome.stop = {
          batch: index + 1,
          size: batch.length,
          kind: ingestFailure(reason),
          reason: errorMessage(reason),
        };
        await settleUncertain(run);
        return;
      }
      publishImportRun(run);
    }
  };

  /** The search on screen and the open record, read again after writing. */
  const refreshAfterImport = async (run: ImportRun) => {
    const query = live.current.searchedFor;
    const sources = live.current.searchedSources;
    const kind = live.current.searchedKind;
    const open = live.current.record;
    const imported = new Set(run.batches.flat().map((entry) => entry.id));
    const current = () => live.current.scopeKey === run.scope;
    try {
      const commands = await liveCommands();
      if (query !== null && canSearch) {
        const result = await commands.search(query, {
          limit: SEARCH_LIMIT,
          ...(sources.length ? { sources } : {}),
          ...(kind ? { kinds: [kind] } : {}),
        });
        if (current() && live.current.searchedFor === query) {
          setHits(result);
          setHitsBeforeImport(false);
        }
      }
      if (open && imported.has(open.record.id) && canLoad) {
        const reloaded = await commands.load(open.record.id);
        if (current() && live.current.record?.record.id === open.record.id)
          setRecord(reloaded);
      }
    } catch {
      if (current() && query !== null) setHitsBeforeImport(true);
    }
  };

  /** One import step at a time, taken before any await. */
  const lockImport = () => {
    if (busy || inflight.current || importRun(scopeKey)?.pending) return false;
    inflight.current = true;
    setBusyAction("import");
    setOverviewError(null);
    return true;
  };
  const unlockImport = () => {
    inflight.current = false;
    setBusyAction(null);
  };

  const importStep = async (
    run: ImportRun,
    step: (run: ImportRun) => Promise<void>,
  ) => {
    run.pending = true;
    publishImportRun(run);
    try {
      await step(run);
      run.pending = false;
      publishImportRun(run);
      await refreshAfterImport(run);
    } finally {
      run.pending = false;
      publishImportRun(run);
      unlockImport();
    }
  };

  const importRecords = async (
    name: string,
    records: ImportRecord[],
  ): Promise<boolean> => {
    if (!lockImport()) return false;
    const outcome: ImportOutcome = {
      total: records.length,
      sent: 0,
      inserted: 0,
      updated: 0,
      unchanged: 0,
      confirmed: 0,
    };
    let batches: ImportRecord[][];
    try {
      batches = importBatches(await fingerprinted(records));
    } catch {
      // As on an origin without Web Crypto: sent without fingerprints, so
      // the server reports repeats as updates.
      batches = importBatches(records.map((entry) => ({ ...entry })));
    }
    const run: ImportRun = {
      scope: scopeKey,
      name,
      batches,
      outcome,
      pending: false,
    };
    startImportRun(run);
    await importStep(run, (current) => sendFrom(current, 0));
    return !run.outcome.stop;
  };

  /** By hand only: nothing is ever sent again on its own. */
  const resumeImport = () => {
    const run = importRun(scopeKey);
    const stop = run?.outcome.stop;
    if (!run || !stop || stop.kind === "refused" || !run.batches.length) return;
    if (!lockImport()) return;
    const next = stop.verdict === "written" ? stop.batch : stop.batch - 1;
    void importStep(run, (current) => sendFrom(current, next));
  };

  const readImportBack = () => {
    const run = importRun(scopeKey);
    if (run?.outcome.stop?.kind !== "uncertain" || !lockImport()) return;
    void importStep(run, settleUncertain);
  };
  const knownIds = useMemo(
    () =>
      new Set([
        ...(hits ?? []).map((hit) => hit.id),
        ...(record ? [record.record.id] : []),
      ]),
    [hits, record],
  );

  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    if (busy || refreshing || inflight.current) return;
    inflight.current = true;
    setRefreshing(true);
    setOverviewError(null);
    try {
      const commands = await client.memoryCommands(
        capabilities,
        memorySessionId,
      );
      setEntriesEpoch((epoch) => epoch + 1);
      setOverview(await commands.overview());
    } catch (reason) {
      setOverviewError(reason ?? "memory read failed");
    } finally {
      inflight.current = false;
      setRefreshing(false);
    }
  };

  /** The page's single action slot, for the entry list's edit and delete. */
  const claimAction = (action: string) => {
    if (busy || inflight.current) return false;
    inflight.current = true;
    setBusyAction(action);
    return true;
  };
  const releaseAction = () => {
    inflight.current = false;
    setBusyAction(null);
  };
  /** A delete also scrubs daily notes; read the overview again, quietly. */
  const overviewAfterChange = () => {
    const scope = scopeKey;
    void liveCommands()
      .then((commands) => commands.overview())
      .then(
        (result) => {
          if (live.current.scopeKey === scope) setOverview(result);
        },
        () => undefined,
      );
  };

  const requestRefresh = () => {
    if (busy || refreshing || inflight.current) return;
    if (hasUnsavedEdit) {
      setPendingRefresh(true);
      return;
    }
    void refresh();
  };

  const confirmRefreshDiscard = () => {
    setPendingRefresh(false);
    setEditingDoc(null);
    setDiscardEpoch((epoch) => epoch + 1);
    void refresh();
  };

  const formatMemoryProfile = (id: string | null) =>
    !id ? t("unverified") : isDefaultMemoryProfile(id) ? t("default") : id;

  if (!scopeVerified) {
    return (
      <div className={styles.page}>
        <header className={styles.heading}>
          <div>
            <h2>{t("Memory")}</h2>
          </div>
        </header>
        <p className={styles.notice} role="status">
          {t(
            "Memory ownership is not confirmed for this connection. Authenticated memory: {authenticated}; session memory: {session}. Update the Octos server to use this session's memory. Read and write are disabled.",
            {
              authenticated: formatMemoryProfile(authenticatedProfileId),
              session: formatMemoryProfile(sessionProfileId),
            },
          )}
        </p>
        {scopeUpgrade ? (
          <CoreUpgradeNotice upgrade={scopeUpgrade} className={styles.notice}>
            {t(
              "Reading and writing this session's memory needs Octos {version} or newer.",
              { version: scopeUpgrade.since },
            )}
          </CoreUpgradeNotice>
        ) : null}
      </div>
    );
  }

  const editDeleteNotice =
    !canEdit && !canDelete
      ? t(
          "Editing and deleting memories are not available in the current protocol.",
        )
      : !canEdit
        ? t("Editing memories is not available in the current protocol.")
        : !canDelete
          ? t("Deleting memories is not available in the current protocol.")
          : null;

  const emptyLongTerm = (
    <>
      <p>
        {t(
          "No long-term memories yet. Notes Octos keeps across conversations appear here.",
        )}
      </p>
      {canRequest || canIngest ? (
        <div className={styles.actions}>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              (canRequest
                ? memoryBodyRef.current
                : memoryTitleRef.current
              )?.focus();
            }}
          >
            {canRequest
              ? t("Draft a memory request")
              : t("Write a reference document")}
          </button>
        </div>
      ) : null}
    </>
  );

  const kindLabel = (kind: string) =>
    kind === "document"
      ? t("Reference document")
      : kind === "episode"
        ? t("Conversation episode")
        : kind === "knowledge"
          ? t("Knowledge")
          : kind;

  const discoveredSources = useMemo(() => {
    const names = new Set<string>(searchedSources);
    for (const hit of hits ?? []) {
      if (hit.source.trim()) names.add(hit.source.trim());
    }
    return [...names].sort();
  }, [hits, searchedSources]);

  const activeLeaveGuard = leaveIntent ?? (pendingRefresh ? "refresh" : null);

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div>
          <h2>{t("Memory")}</h2>
          <p>
            {isDefaultMemoryProfile(sessionProfileId)
              ? t(
                  "Read and remember information in this server's default memory",
                )
              : t(
                  "Read and remember information in this session's memory ({profileId})",
                  { profileId: sessionProfileId },
                )}
          </p>
        </div>
        <button
          type="button"
          className={styles.refreshButton}
          disabled={loading || refreshing || busy}
          onClick={requestRefresh}
        >
          {refreshing ? t("Refreshing…") : t("Refresh")}
        </button>
      </header>
      {activeLeaveGuard ? (
        <div
          ref={leaveGuardRef}
          className={styles.leaveGuard}
          role="alertdialog"
          aria-label={t("Unsaved memory edit")}
        >
          <p>
            {activeLeaveGuard === "close"
              ? t(
                  "You have unsaved changes to a long-term memory. Close settings and discard your draft?",
                )
              : activeLeaveGuard === "section"
                ? t(
                    "You have unsaved changes to a long-term memory. Leave Memory and discard your draft?",
                  )
                : t(
                    "You have unsaved changes to a long-term memory. Refresh and discard your draft?",
                  )}
          </p>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.danger}
              onClick={() => {
                if (activeLeaveGuard === "refresh") confirmRefreshDiscard();
                else onConfirmLeave?.();
              }}
            >
              {activeLeaveGuard === "close"
                ? t("Discard & close")
                : activeLeaveGuard === "section"
                  ? t("Discard & leave")
                  : t("Discard & refresh")}
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeLeaveGuard === "refresh") setPendingRefresh(false);
                else onCancelLeave?.();
              }}
            >
              {t("Keep editing")}
            </button>
          </div>
        </div>
      ) : null}
      {editingUpgrade ? (
        <CoreUpgradeNotice upgrade={editingUpgrade} className={styles.notice}>
          {t("Editing and deleting memories needs Octos {version} or newer.", {
            version: editingUpgrade.since,
          })}
        </CoreUpgradeNotice>
      ) : editDeleteNotice ? (
        <p className={styles.notice}>{editDeleteNotice}</p>
      ) : null}
      {overviewError !== null ? (
        <ErrorNotice
          title={t("Memory could not be read.")}
          error={overviewError}
          onRetry={() => void refresh()}
        />
      ) : null}
      <div className={styles.layout}>
        <div className={styles.main}>
          <section aria-labelledby="memory-overview-heading">
            <h3 id="memory-overview-heading">{t("Overview")}</h3>
            {loading ? (
              <p role="status">{t("Waiting for the server…")}</p>
            ) : null}
            {overview ? (
              <>
                {canEntries ? (
                  <MemoryEntries
                    key={scopeKey}
                    commands={() =>
                      client.memoryCommands(capabilities, memorySessionId)
                    }
                    canEdit={canEdit}
                    canDelete={canDelete}
                    epoch={entriesEpoch}
                    discardEpoch={discardEpoch}
                    disabled={busy || refreshing}
                    claim={claimAction}
                    release={releaseAction}
                    onChanged={overviewAfterChange}
                    onUnsavedChange={handleUnsavedEditChange}
                    onList={(list, stale) => setListed({ list, stale })}
                    unlisted={
                      overview.longTerm ? (
                        <>
                          <p className={styles.meta}>
                            {t(
                              "The server lists no editable entries in this long-term memory.",
                            )}
                          </p>
                          <MemoryText
                            text={overview.longTerm}
                            truncated={overview.longTermTruncated}
                            totalBytes={overview.longTermTotalBytes}
                          />
                        </>
                      ) : (
                        emptyLongTerm
                      )
                    }
                  />
                ) : (
                  <MemoryDocument
                    empty={emptyLongTerm}
                    title={t("Long-term memory")}
                    text={overview.longTerm}
                    truncated={overview.longTermTruncated}
                    totalBytes={overview.longTermTotalBytes}
                  />
                )}
                <LongTermUpdated at={overview.longTermUpdatedAt} />
                {longTermExport ? (
                  <MemoryExportActions
                    {...longTermExport}
                    label={t("Export long-term memory")}
                    note={t(
                      "The long-term memory this page shows, as the server sent it. Not a backup of all memories.",
                    )}
                  />
                ) : null}
                <MemoryDocument
                  title={t("Today")}
                  text={overview.today}
                  truncated={overview.todayTruncated}
                  totalBytes={overview.todayTotalBytes}
                />
                <p className={styles.meta}>
                  {t("{count} staging notes · Background filing {refresh}", {
                    count: overview.stagingNotes,
                    refresh: overview.refreshEnabled
                      ? t("enabled")
                      : t("disabled"),
                  })}
                  {overview.stagingTruncated
                    ? " " + t("(count is a lower bound)")
                    : ""}
                </p>
                <h4>{t("Entities")}</h4>
                {!overview.entities.length ? (
                  <p>{t("No entities yet.")}</p>
                ) : null}
                <div className={styles.list}>
                  {overview.entities.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      disabled={busy || !canEntity}
                      onClick={() => void openEntity(item.name)}
                    >
                      <strong>{item.name}</strong>
                      <span>{item.summary}</span>
                    </button>
                  ))}
                </div>
                {!canEntity ? (
                  <p className={styles.meta}>
                    {t("This server cannot load entity details.")}
                  </p>
                ) : null}
                {overview.entitiesTruncated ? (
                  <p className={styles.meta}>
                    {t("Only the first entities are shown.")}
                  </p>
                ) : null}
                <h4>{t("Recent notes")}</h4>
                {!overview.recent.length ? (
                  <p>{t("No recent notes.")}</p>
                ) : null}
                <div className={styles.list}>
                  {overview.recent.map((item) => (
                    <details key={item.date}>
                      <summary>{item.date}</summary>
                      <MemoryText
                        text={item.content}
                        truncated={item.contentTruncated}
                        totalBytes={item.contentTotalBytes}
                      />
                    </details>
                  ))}
                </div>
                {dailyExport ? (
                  <MemoryExportActions
                    {...dailyExport}
                    label={t("Export daily notes")}
                    note={t(
                      "Today's note and the recent notes this page shows, as the server sent them. Not a backup of all memories.",
                    )}
                  />
                ) : null}
                <p className={styles.meta}>
                  {t(
                    "Daily notes are read-only here: this server doesn't support editing, deleting, or searching daily notes.",
                  )}
                </p>
              </>
            ) : null}
          </section>
          {canSearch ? (
            <section aria-labelledby="memory-search-heading">
              <h3 id="memory-search-heading">{t("Search")}</h3>
              <form
                className={styles.search}
                onSubmit={(event) => {
                  event.preventDefault();
                  void search();
                }}
              >
                <label htmlFor="memory-query">{t("Search memories")}</label>
                <input
                  id="memory-query"
                  name="query"
                  autoComplete="off"
                  value={query}
                  disabled={busy}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <div className={styles.searchActions}>
                  <button type="submit" disabled={busy || !query.trim()}>
                    {busyAction === "search" ? t("Searching…") : t("Search")}
                  </button>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      (!query &&
                        !sourceFilter &&
                        !kindFilter &&
                        hits === null &&
                        searchError === null)
                    }
                    onClick={clearSearch}
                  >
                    {t("Clear search")}
                  </button>
                </div>
                <div className={styles.searchFilters}>
                  <div className={styles.searchField}>
                    <label htmlFor="memory-source">
                      {t("Filter by source")}
                    </label>
                    <input
                      id="memory-source"
                      name="source"
                      autoComplete="off"
                      value={sourceFilter}
                      disabled={busy}
                      placeholder={t("e.g. octoscode-web")}
                      onChange={(event) => setSourceFilter(event.target.value)}
                    />
                  </div>
                  <div className={styles.searchField}>
                    <label htmlFor="memory-kind">{t("Type")}</label>
                    <select
                      id="memory-kind"
                      name="kind"
                      value={kindFilter}
                      disabled={busy}
                      onChange={(event) =>
                        setKindFilter(
                          event.target.value as "" | MemoryRecordKind,
                        )
                      }
                    >
                      <option value="">{t("All types")}</option>
                      <option value="document">
                        {t("Reference documents")}
                      </option>
                      <option value="episode">
                        {t("Conversation episodes")}
                      </option>
                      <option value="knowledge">{t("Knowledge")}</option>
                    </select>
                  </div>
                </div>
              </form>
              <p className={styles.meta}>
                {t(
                  "Searches return up to {limit} matching reference documents at once. This server can't list all reference documents, page through more results, or delete them here.",
                  { limit: SEARCH_LIMIT },
                )}
              </p>
              {searchError ? (
                <p className={styles.error} role="alert">
                  {searchError}
                </p>
              ) : null}
              {hits !== null ? (
                <p className={styles.meta}>
                  {t("Results for “{query}”", { query: searchedFor ?? "" })}
                  {searchedSources.length
                    ? ` · ${t("Source: {sources}", { sources: searchedSources.join(", ") })}`
                    : ""}
                  {searchedKind
                    ? ` · ${t("Type: {kind}", { kind: kindLabel(searchedKind) })}`
                    : ""}
                </p>
              ) : null}
              {hits !== null && discoveredSources.length > 0 ? (
                <div
                  className={styles.sourceChips}
                  role="group"
                  aria-label={t("Filter results by source")}
                >
                  <button
                    type="button"
                    className={
                      searchedSources.length === 0
                        ? `${styles.sourceChip} ${styles.sourceChipActive}`
                        : styles.sourceChip
                    }
                    aria-pressed={searchedSources.length === 0}
                    disabled={busy || searchedSources.length === 0}
                    onClick={() => {
                      setSourceFilter("");
                      void search({ query: searchedFor ?? query, sources: [] });
                    }}
                  >
                    {t("All sources")}
                  </button>
                  {discoveredSources.map((src) => {
                    const active =
                      searchedSources.length === 1 &&
                      searchedSources[0] === src;
                    return (
                      <button
                        key={src}
                        type="button"
                        className={
                          active
                            ? `${styles.sourceChip} ${styles.sourceChipActive}`
                            : styles.sourceChip
                        }
                        aria-pressed={active}
                        disabled={busy || active}
                        onClick={() => {
                          setSourceFilter(src);
                          void search({
                            query: searchedFor ?? query,
                            sources: [src],
                          });
                        }}
                      >
                        {src}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              {hits !== null && hitsBeforeImport ? (
                <p className={styles.meta}>
                  {t(
                    "These results are from before the import; the search couldn't be read again. Search again to update them.",
                  )}
                </p>
              ) : null}
              {hits?.length === 0 ? <p>{t("No matching memories.")}</p> : null}
              {searchExport ? (
                <MemoryExportActions
                  scope={searchExport}
                  label={t("Export these {count} results", {
                    count: hits?.length ?? 0,
                  })}
                  note={
                    mayHaveMore(searchExport)
                      ? t(
                          "The page asks for at most {limit} results, so there may be more. Search results carry titles and summaries only. Not a backup of all memories.",
                          { limit: SEARCH_LIMIT },
                        )
                      : t(
                          "Search results carry titles and summaries only. Not a backup of all memories.",
                        )
                  }
                />
              ) : null}
              <div className={styles.list}>
                {hits?.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    disabled={busy || !canLoad}
                    onClick={() => void openRecord(hit.id)}
                  >
                    <strong>{hit.title}</strong>
                    <span className={styles.hitMeta}>
                      {kindLabel(hit.kind)} · {hit.source}
                    </span>
                    <span>{hit.abstract}</span>
                  </button>
                ))}
              </div>
              {!canLoad ? (
                <p className={styles.meta}>
                  {t("This server cannot load full record details.")}
                </p>
              ) : null}
            </section>
          ) : null}
          {canIngest || canRequest || canPromote ? (
            <section aria-labelledby="memory-ingest-heading">
              <h3 id="memory-ingest-heading">{t("Add to memory")}</h3>
              <div className={styles.form}>
                {canIngest ? (
                  <>
                    <label htmlFor="memory-title">{t("Title")}</label>
                    <input
                      ref={memoryTitleRef}
                      id="memory-title"
                      name="title"
                      autoComplete="off"
                      value={title}
                      disabled={busy}
                      onChange={(event) => setTitle(event.target.value)}
                    />
                    <label htmlFor="memory-abstract">{t("Summary")}</label>
                    <input
                      id="memory-abstract"
                      name="abstract"
                      autoComplete="off"
                      value={abstract}
                      disabled={busy}
                      onChange={(event) => setAbstract(event.target.value)}
                    />
                  </>
                ) : null}
                {canIngest || canRequest ? (
                  <>
                    <label htmlFor="memory-body">{t("Memory content")}</label>
                    <textarea
                      ref={memoryBodyRef}
                      id="memory-body"
                      name="body"
                      rows={4}
                      value={body}
                      disabled={busy}
                      onChange={(event) => setBody(event.target.value)}
                    />
                  </>
                ) : null}
                <div className={styles.actions}>
                  {canIngest ? (
                    <button
                      type="button"
                      disabled={
                        busy ||
                        !title.trim() ||
                        !abstract.trim() ||
                        !body.trim()
                      }
                      onClick={() => void ingest()}
                      aria-describedby="memory-remember-help"
                    >
                      {busyAction === "ingest"
                        ? t("Remembering…")
                        : t("Remember this")}
                    </button>
                  ) : null}
                  {canRequest ? (
                    <button
                      type="button"
                      disabled={busy || !body.trim()}
                      onClick={() => void requestMemory()}
                      aria-describedby="memory-request-help"
                    >
                      {t("Request memory")}
                    </button>
                  ) : null}
                  {canPromote ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void promote()}
                      aria-describedby="memory-promote-help"
                    >
                      {t("Promote to Knowledge")}
                    </button>
                  ) : null}
                </div>
                {addError ? (
                  <p className={styles.error} role="alert">
                    {addError}
                  </p>
                ) : null}
                {addNotice ? (
                  <p className={styles.sectionStatus} role="status">
                    {addNotice}
                  </p>
                ) : null}
                {/* Each action says where its memory goes and whether it
                    can be changed later; they are three different stores. */}
                <dl className={styles.choices}>
                  {canIngest ? (
                    <>
                      <dt>{t("Remember this")}</dt>
                      <dd id="memory-remember-help">
                        {t(
                          "Saves the title, summary and content as a reference document. Find it with Search memories. You can open it to edit its text; deleting reference documents isn't supported on this server yet.",
                        )}
                      </dd>
                    </>
                  ) : null}
                  {canRequest ? (
                    <>
                      <dt>{t("Request memory")}</dt>
                      <dd id="memory-request-help">
                        {t(
                          "Asks Octos to remember the memory content. It waits as a staging note until Octos files it into Long-term memory, where you can edit or delete it.",
                        )}
                      </dd>
                    </>
                  ) : null}
                  {canPromote ? (
                    <>
                      <dt>{t("Promote to Knowledge")}</dt>
                      <dd id="memory-promote-help">
                        {t(
                          "Hands Octos one unpromoted document saved here that has been opened at least once. What's worth keeping goes into Long-term memory.",
                        )}
                      </dd>
                    </>
                  ) : null}
                </dl>
                {!canRequest && !canPromote ? (
                  <p className={styles.meta}>
                    {t(
                      "This connection doesn't support requesting long-term memories or promoting documents.",
                    )}
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}
          <MemoryImport
            key={scopeKey}
            canIngest={canIngest}
            busy={busy || Boolean(lastImport?.pending)}
            importing={busyAction === "import" || Boolean(lastImport?.pending)}
            profileId={sessionProfileId}
            knownIds={knownIds}
            lastImport={lastImport}
            onImport={importRecords}
            onClear={() => dropImportRun(scopeKey)}
            onResume={resumeImport}
            onReadBack={readImportBack}
          />
        </div>
        <aside
          ref={detailRef}
          className={styles.detail}
          aria-label={t("Memory detail")}
        >
          <h3>{t("Detail")}</h3>
          {detailError ? (
            <p className={styles.error} role="alert">
              {detailError}
            </p>
          ) : null}
          {detailNotice ? <p role="status">{detailNotice}</p> : null}
          {entity ? (
            <>
              <h4>{entity.name}</h4>
              <MemoryText
                text={entity.content}
                truncated={entity.contentTruncated}
                totalBytes={entity.contentTotalBytes}
              />
            </>
          ) : record ? (
            editingDoc && editingDoc.id === record.record.id ? (
              <form
                className={styles.form}
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveDocumentEdit();
                }}
              >
                <p className={styles.meta}>
                  {kindLabel(record.record.kind)} · {record.record.source}
                </p>
                <label htmlFor="memory-doc-title">{t("Title")}</label>
                <input
                  id="memory-doc-title"
                  autoComplete="off"
                  value={editingDoc.title}
                  disabled={busyAction === "doc-edit"}
                  onChange={(event) =>
                    setEditingDoc({ ...editingDoc, title: event.target.value })
                  }
                />
                <label htmlFor="memory-doc-abstract">{t("Summary")}</label>
                <input
                  id="memory-doc-abstract"
                  autoComplete="off"
                  value={editingDoc.abstract}
                  disabled={busyAction === "doc-edit"}
                  onChange={(event) =>
                    setEditingDoc({
                      ...editingDoc,
                      abstract: event.target.value,
                    })
                  }
                />
                <label htmlFor="memory-doc-body">{t("Memory content")}</label>
                <textarea
                  id="memory-doc-body"
                  rows={5}
                  value={editingDoc.body}
                  disabled={busyAction === "doc-edit"}
                  onChange={(event) =>
                    setEditingDoc({ ...editingDoc, body: event.target.value })
                  }
                />
                <div className={styles.actions}>
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      !editingDoc.title.trim() ||
                      !editingDoc.abstract.trim() ||
                      !editingDoc.body.trim()
                    }
                  >
                    {busyAction === "doc-edit"
                      ? t("Saving…")
                      : t("Save document")}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === "doc-edit"}
                    onClick={() => {
                      setEditingDoc(null);
                      setDetailError(null);
                    }}
                  >
                    {t("Cancel")}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <h4>{record.record.title}</h4>
                <p className={styles.meta}>
                  {kindLabel(record.record.kind)} · {record.record.source}
                </p>
                <p>{record.record.abstract}</p>
                {record.record.trust ? (
                  <p className={styles.meta}>
                    {t("Trust: {trust}", { trust: record.record.trust })}
                  </p>
                ) : null}
                <MemoryText
                  text={
                    record.page ??
                    record.record.body ??
                    t("No record body was reported.")
                  }
                  truncated={record.pageTruncated}
                  totalBytes={undefined}
                />
                {record.record.kind === "document" && canIngest ? (
                  <div className={styles.actions}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setDetailError(null);
                        setDetailNotice(null);
                        setEditingDoc({
                          id: record.record.id,
                          title: record.record.title,
                          abstract: record.record.abstract,
                          body: record.record.body ?? "",
                        });
                      }}
                    >
                      {t("Edit document")}
                    </button>
                  </div>
                ) : null}
              </>
            )
          ) : (
            <p>
              {t("Choose an entity or search result to view its contents.")}
            </p>
          )}
          {entity ? (
            <p className={styles.meta}>
              {t("Entities can't be edited or deleted here.")}
            </p>
          ) : record ? (
            <p className={styles.meta}>
              {record.record.kind === "document"
                ? canIngest
                  ? t(
                      "Editing overwrites this reference document on the server by id. Deleting reference documents isn't supported on this server yet.",
                    )
                  : t(
                      "This server doesn't support editing or deleting reference documents here.",
                    )
                : record.record.kind === "episode"
                  ? t("Conversation episodes can't be edited or deleted here.")
                  : t("Knowledge records can't be edited or deleted here.")}
            </p>
          ) : null}
          {detailExport ? (
            <MemoryExportActions
              scope={detailExport}
              label={t("Export this detail")}
              note={t(
                "Only this detail, as the server sent it. Not a backup of all memories.",
              )}
            />
          ) : null}
        </aside>
      </div>
    </div>
  );
}

/** A scope to export, or why there is nothing the page can honestly export. */
type ExportOrReason = { scope: MemoryExportScope } | { reason: string };

function MemoryExportActions({
  label,
  note,
  ...what
}: {
  label: string;
  note: string;
} & (
  | { scope: MemoryExportScope; reason?: never }
  | { reason: string; scope?: never }
)) {
  const t = useUiText();
  const [failure, setFailure] = useState<string | null>(null);
  const { scope } = what;
  useEffect(() => setFailure(null), [scope]);
  const save = (format: MemoryExportFormat) => {
    if (!scope) return;
    setFailure(null);
    try {
      const exportedAt = new Date();
      downloadText(
        format === "json"
          ? memoryExportJson(scope, exportedAt)
          : memoryExportMarkdown(scope, exportedAt, t),
        memoryExportFileName(scope, format, exportedAt),
        format === "json"
          ? "application/json;charset=utf-8"
          : "text/markdown;charset=utf-8",
      );
    } catch (reason) {
      setFailure(
        t("Couldn't make the download: {reason}. Try again.", {
          reason: errorMessage(reason),
        }),
      );
    }
  };
  return (
    <div className={styles.export}>
      <div className={styles.actions} role="group" aria-label={label}>
        <span>{label}</span>
        <button type="button" disabled={!scope} onClick={() => save("json")}>
          {t("JSON")}
        </button>
        <button
          type="button"
          disabled={!scope}
          onClick={() => save("markdown")}
        >
          {t("Markdown")}
        </button>
      </div>
      <p className={styles.meta}>{scope ? note : what.reason}</p>
      {failure ? (
        <p className={styles.error} role="alert">
          {failure}
        </p>
      ) : null}
    </div>
  );
}

/** The server's own time, or "unknown" when it sent none; never a guess. */
function LongTermUpdated({ at }: { at: string | undefined }) {
  const t = useUiText();
  const { language } = usePreferences();
  if (!at)
    return (
      <p className={styles.meta}>
        {t("Long-term memory updated: {time}", { time: t("unknown") })}
      </p>
    );
  const date = new Date(at);
  // The translation places the time, so each language keeps its own spacing.
  const [before, after] = t("Long-term memory updated: {time}", {
    time: "\u0000",
  }).split("\u0000");
  return (
    <p className={styles.meta}>
      {before}
      <time dateTime={at}>
        {Number.isNaN(date.getTime())
          ? at
          : new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(date)}
      </time>
      {after}
    </p>
  );
}

function MemoryDocument({
  title,
  text,
  truncated,
  totalBytes,
  empty,
}: {
  empty?: React.ReactNode;
  title: string;
  text: string;
  truncated: boolean;
  totalBytes: number;
}) {
  return (
    <details className={styles.document} open={Boolean(text || empty)}>
      <summary>{title}</summary>
      {!text && empty ? (
        empty
      ) : (
        <MemoryText text={text} truncated={truncated} totalBytes={totalBytes} />
      )}
    </details>
  );
}

function MemoryText({
  text,
  truncated,
  totalBytes,
}: {
  text: string;
  truncated: boolean;
  totalBytes?: number | undefined;
}) {
  const t = useUiText();
  if (!text) return <p>{t("No content yet.")}</p>;
  return (
    <>
      <Suspense fallback={<pre className={styles.output}>{text}</pre>}>
        <MarkdownBody text={text} />
      </Suspense>
      {truncated ? (
        <p className={styles.meta}>
          {t("Content is truncated by the server{size}.", {
            size: totalBytes === undefined ? "" : ` (${totalBytes} B)`,
          })}
        </p>
      ) : null}
    </>
  );
}

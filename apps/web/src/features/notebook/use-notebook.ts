import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  isRecord,
  NOTEBOOK_EVENTS,
  NOTEBOOK_METHODS,
  OctosUiProtocolError,
  supportsFeature,
  supportsNotebook,
  type CitationRef,
  type GroundingMode,
  type NotebookChunkHit,
  type NotebookCommands,
  type NotebookNoteRecord,
  type NotebookPageInput,
  type NotebookSourceChunksResult,
  type NotebookSourceRecord,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octospace-client/protocol";
import type { MediaProxyCommands } from "@octos-org/octospace-client/media-proxy";
import { errorMessage } from "../../shared/errors.ts";
import { highestSensitivity, isSensitiveLabel } from "./SensitivityBadge.tsx";
import { stripStudioPrefix } from "./studio-presets.ts";

const NOTEBOOK_MODE_STORAGE_KEY = "octoscode-web.notebook-modes";
const MAX_STORED_MODES = 200;

export type NotebookComposerMode = GroundingMode | "research";

function isStoredMode(value: unknown): value is NotebookComposerMode {
  return (
    value === "strict_sources" ||
    value === "hybrid" ||
    value === "open" ||
    value === "research"
  );
}

function readStoredGroundingModes(): Record<string, NotebookComposerMode> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(NOTEBOOK_MODE_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const out: Record<string, NotebookComposerMode> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (isStoredMode(val)) out[key] = val;
    }
    return out;
  } catch {
    return {};
  }
}

export function readStoredGroundingMode(
  sessionId: string,
): NotebookComposerMode | null {
  return readStoredGroundingModes()[sessionId] ?? null;
}

export function writeStoredGroundingMode(
  sessionId: string,
  mode: NotebookComposerMode,
): void {
  if (typeof window === "undefined" || !sessionId) return;
  try {
    const existing = readStoredGroundingModes();
    delete existing[sessionId];
    existing[sessionId] = mode;
    const entries = Object.entries(existing);
    const trimmed =
      entries.length > MAX_STORED_MODES
        ? Object.fromEntries(entries.slice(entries.length - MAX_STORED_MODES))
        : existing;
    window.localStorage.setItem(
      NOTEBOOK_MODE_STORAGE_KEY,
      JSON.stringify(trimmed),
    );
  } catch {
    // Ignore private-mode or quota errors.
  }
}

/**
 * Default grounding mode when the user has not explicitly picked one for a
 * session: Notebook workspaces and sessions with sources default to `hybrid`
 * (`Sources + tools`) so users can chat, run tools, and work with notes
 * immediately without hitting a 0-source `strict_sources` block. `strict_sources`
 * (`Sources only`) is always an explicit opt-in.
 */
export function resolveSessionGroundingMode(options: {
  sessionId: string | null;
  sessionWorkMode: "chat" | "code" | "notebook" | undefined;
  sourceCount: number;
  inMemoryChoice: { sessionId: string; mode: NotebookComposerMode } | null;
}): NotebookComposerMode {
  const { sessionId, sessionWorkMode, sourceCount, inMemoryChoice } = options;
  if (sessionId && inMemoryChoice && inMemoryChoice.sessionId === sessionId) {
    return inMemoryChoice.mode;
  }
  if (sessionId) {
    const stored = readStoredGroundingMode(sessionId);
    if (stored) return stored;
  }
  if (sessionWorkMode === "notebook" || sourceCount > 0) return "hybrid";
  return "open";
}

export interface NotebookTurnSelection {
  groundingMode: GroundingMode;
  sourceIds: readonly string[];
}

export interface ScannedPdfPending {
  file: File;
  fileHandle?: string;
  sensitivityLabel?: string;
}

export interface UseNotebookOptions {
  client: OctosUiClient | null;
  connected: boolean;
  sessionId: string | null;
  capabilities: UiProtocolCapabilities | undefined;
  sessionWorkMode: "chat" | "code" | "notebook" | undefined;
  canWrite: boolean;
  uploadFile?:
    ((file: File) => Promise<{ handle: string; mime?: string }>) | undefined;
}

export interface NotebookController {
  available: boolean;
  active: boolean;
  canWrite: boolean;
  loading: boolean;
  busy: boolean;
  uploadStatus: string | null;
  error: string | null;
  dismissError: () => void;
  scannedPdfPending: ScannedPdfPending | null;
  dismissScannedPdf: () => void;
  runOcrForScannedPdf: () => Promise<void>;
  sources: readonly NotebookSourceRecord[];
  notes: readonly NotebookNoteRecord[];
  selectedSourceIds: readonly string[];
  groundingMode: GroundingMode;
  composingResearch: boolean;
  setGroundingMode: (mode: GroundingMode | "research") => void;
  activateNotebook: () => void;
  deactivateNotebook: () => void;
  turnSelection: NotebookTurnSelection | null;
  searchQuery: string;
  searchScope: "all" | "active";
  setSearchScope: (scope: "all" | "active") => void;
  searchHits: readonly NotebookChunkHit[];
  searchSubmitted: boolean;
  searching: boolean;
  runSearch: (query: string, scope?: "all" | "active") => Promise<void>;
  clearSearch: () => void;
  activeCitation: CitationRef | null;
  activeCitationList: readonly CitationRef[];
  openCitation: (
    citation: CitationRef,
    allCitations?: readonly CitationRef[],
  ) => void;
  stepCitation: (delta: -1 | 1) => void;
  clearCitation: () => void;
  inspectedSourceId: string | null;
  inspectSource: (sourceId: string | null) => void;
  sourceComposerIntent: "text" | "url" | "workspace" | null;
  requestSourceComposer: (kind: "text" | "url" | "workspace") => void;
  clearSourceComposerIntent: () => void;
  readSourceChunks: (options: {
    sourceId?: string;
    aroundChunkId?: string;
    window?: number;
    offset?: number;
    limit?: number;
  }) => Promise<NotebookSourceChunksResult | null>;
  addFiles: (
    files: readonly File[],
    sensitivityLabel?: string,
  ) => Promise<void>;
  addTextSource: (
    title: string,
    text: string,
    sensitivityLabel?: string,
  ) => Promise<void>;
  addUrlSource: (
    url: string,
    title?: string,
    sensitivityLabel?: string,
  ) => Promise<void>;
  addWorkspaceFile: (
    workspacePath: string,
    title?: string,
    sensitivityLabel?: string,
  ) => Promise<void>;
  updateSource: (input: {
    sourceId: string;
    title?: string;
    selected?: boolean;
    sensitivityLabel?: string;
  }) => Promise<void>;
  toggleSource: (sourceId: string, selected: boolean) => Promise<void>;
  selectAllSources: (selected: boolean) => Promise<void>;
  deselectSensitiveSources: () => Promise<void>;
  removeSource: (sourceId: string) => Promise<void>;
  saveNote: (input: {
    noteId?: string;
    ifUpdatedAt?: string;
    entryId?: string;
    title: string;
    contentMarkdown: string;
    citations?: readonly CitationRef[];
  }) => Promise<NotebookNoteRecord | null>;
  deleteNote: (noteId: string) => Promise<void>;
  promoteNote: (noteId: string) => Promise<void>;
  pinnedEntryIds: ReadonlySet<string>;
  mediaProxy: () => Promise<MediaProxyCommands | null>;
  refresh: () => Promise<void>;
}

const isPdfFile = (file: File) =>
  file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

function upsertSourceById(
  current: readonly NotebookSourceRecord[],
  incoming: NotebookSourceRecord,
): NotebookSourceRecord[] {
  return current.some((item) => item.id === incoming.id)
    ? current.map((item) => (item.id === incoming.id ? incoming : item))
    : [...current, incoming];
}

export function useNotebook({
  client,
  connected,
  sessionId,
  capabilities,
  sessionWorkMode,
  canWrite,
  uploadFile,
}: UseNotebookOptions): NotebookController {
  const available = Boolean(sessionId && supportsNotebook(capabilities));
  const [sources, setSources] = useState<NotebookSourceRecord[]>([]);
  const [notes, setNotes] = useState<NotebookNoteRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyCount, setBusyCount] = useState(0);
  const busy = busyCount > 0;
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scannedPdfQueue, setScannedPdfQueue] = useState<ScannedPdfPending[]>(
    [],
  );
  const scannedPdfPending = scannedPdfQueue[0] ?? null;
  const [userGroundingMode, setUserGroundingMode] = useState<{
    sessionId: string;
    mode: GroundingMode | "research";
  } | null>(null);
  const [workspaceOpenOverride, setWorkspaceOpenOverride] = useState<{
    sessionId: string;
    open: boolean;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchScope, setSearchScope] = useState<"all" | "active">("all");
  const [searchHits, setSearchHits] = useState<NotebookChunkHit[]>([]);
  const [searchSubmitted, setSearchSubmitted] = useState(false);
  const [searching, setSearching] = useState(false);
  const [activeCitation, setActiveCitation] = useState<CitationRef | null>(
    null,
  );
  const [activeCitationList, setActiveCitationList] = useState<
    readonly CitationRef[]
  >([]);
  const [inspectedSourceId, setInspectedSourceId] = useState<string | null>(
    null,
  );
  const [sourceComposerIntent, setSourceComposerIntent] = useState<
    "text" | "url" | "workspace" | null
  >(null);
  // A background save can finish while another session is visible. Only
  // notes in the open notebook should mark their originating replies saved.
  const [entryByNote, setEntryByNote] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );
  const pinnedEntryIds = useMemo(() => {
    const entries = new Set<string>();
    for (const note of notes) {
      const entryId = entryByNote.get(note.id);
      if (entryId) entries.add(entryId);
    }
    return entries;
  }, [notes, entryByNote]);
  const refreshEpoch = useRef(0);
  const searchEpoch = useRef(0);
  // Mutations finish in the session they started in. Only that view may
  // receive their progress and results, even when returning to the same ID.
  const view = useMemo(
    () => ({ client, sessionId, available }),
    [client, sessionId, available],
  );
  const visible = useRef(view);
  const isVisible = useCallback(() => visible.current === view, [view]);

  const refresh = useCallback(async () => {
    if (!connected || !available || !client || !sessionId || !isVisible())
      return;
    const epoch = ++refreshEpoch.current;
    setLoading(true);
    try {
      const commands = await client.notebookCommands(sessionId);
      const [nextSources, nextNotes] = await Promise.all([
        commands.listSources(),
        commands.listNotes(),
      ]);
      if (epoch !== refreshEpoch.current) return;
      setSources(nextSources);
      setNotes(nextNotes);
      setError(null);
    } catch (reason) {
      if (epoch === refreshEpoch.current) setError(errorMessage(reason));
    } finally {
      if (epoch === refreshEpoch.current) setLoading(false);
    }
  }, [connected, available, client, sessionId, isVisible]);

  useLayoutEffect(() => {
    // A new pooled client can exist before authentication and session/open.
    // Keep the editor mounted while offline and refresh after the resume.
    const suspended =
      !connected && available && view.sessionId === visible.current.sessionId;
    visible.current = view;
    refreshEpoch.current += 1;
    searchEpoch.current += 1;
    setBusyCount(0);
    setLoading(false);
    if (suspended) return;
    setSourceComposerIntent(null);
    setSources([]);
    setNotes([]);
    setSearchQuery("");
    setSearchHits([]);
    setSearchSubmitted(false);
    setSearching(false);
    setActiveCitation(null);
    setActiveCitationList([]);
    setInspectedSourceId(null);
    setScannedPdfQueue([]);
    setUploadStatus(null);
    setError(null);
    if (!available) return;
    void refresh();
  }, [connected, available, view, refresh]);

  useEffect(() => {
    if (!available || !client || !sessionId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = client.subscribeNotifications((event) => {
      if (
        event.method !== NOTEBOOK_EVENTS.SOURCE_UPDATED &&
        event.method !== NOTEBOOK_EVENTS.NOTE_UPDATED
      ) {
        return;
      }
      if (!isRecord(event.params) || event.params.session_id !== sessionId) {
        return;
      }
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void refresh();
      }, 120);
    });
    return () => {
      if (timer !== null) clearTimeout(timer);
      unsubscribe();
    };
  }, [available, client, sessionId, refresh]);

  const selectedMode = resolveSessionGroundingMode({
    sessionId,
    sessionWorkMode,
    sourceCount: sources.length,
    inMemoryChoice: userGroundingMode,
  });
  // Research is a composer choice. Its tool and source permissions are Hybrid.
  const composingResearch = selectedMode === "research";
  const groundingMode: GroundingMode = composingResearch
    ? "hybrid"
    : selectedMode;

  const setGroundingMode = useCallback(
    (mode: GroundingMode | "research") => {
      if (!sessionId) return;
      setUserGroundingMode({ sessionId, mode });
      writeStoredGroundingMode(sessionId, mode);
    },
    [sessionId],
  );

  const activateNotebook = useCallback(() => {
    if (!sessionId) return;
    setWorkspaceOpenOverride({ sessionId, open: true });
    setUserGroundingMode((current) => {
      const existing =
        current && current.sessionId === sessionId
          ? current.mode
          : readStoredGroundingMode(sessionId);
      if (existing && existing !== "open") {
        return { sessionId, mode: existing };
      }
      const next: GroundingMode = "hybrid";
      writeStoredGroundingMode(sessionId, next);
      return { sessionId, mode: next };
    });
  }, [sessionId]);

  const deactivateNotebook = useCallback(() => {
    if (!sessionId) return;
    setWorkspaceOpenOverride({ sessionId, open: false });
    setUserGroundingMode({ sessionId, mode: "open" });
    writeStoredGroundingMode(sessionId, "open");
  }, [sessionId]);

  const selectedSourceIds = useMemo(
    () =>
      sources
        .filter((source) => source.selected && source.status === "ready")
        .map((source) => source.id),
    [sources],
  );

  const naturalActive =
    sessionWorkMode === "notebook" ||
    sources.length > 0 ||
    notes.length > 0 ||
    groundingMode !== "open";
  const active =
    available &&
    (workspaceOpenOverride && workspaceOpenOverride.sessionId === sessionId
      ? workspaceOpenOverride.open
      : naturalActive);

  const turnSelection = useMemo<NotebookTurnSelection | null>(() => {
    if (!available) return null;
    if (!active || groundingMode === "open") {
      // Durable `work_mode: "notebook"` sessions default omitted `grounding_mode`
      // to `strict_sources` on the server; send `"open"` explicitly so Standard
      // mode and Exit Notebook reliably escape strict grounding.
      return sessionWorkMode === "notebook"
        ? { groundingMode: "open", sourceIds: [] }
        : null;
    }
    return { groundingMode, sourceIds: selectedSourceIds };
  }, [available, active, groundingMode, selectedSourceIds, sessionWorkMode]);

  const withBusy = useCallback(
    async <T>(
      action: (commands: NotebookCommands) => Promise<T>,
      onVisible?: (result: T) => void,
    ): Promise<T | null> => {
      if (!canWrite || !available || !client || !sessionId) return null;
      const foreground = isVisible();
      if (foreground) {
        setBusyCount((n) => n + 1);
        setError(null);
      }
      try {
        const result = await action(await client.notebookCommands(sessionId));
        if (isVisible()) onVisible?.(result);
        return result;
      } catch (reason) {
        if (!isVisible()) return null;
        if (
          reason instanceof OctosUiProtocolError &&
          reason.method === NOTEBOOK_METHODS.NOTE_UPSERT &&
          reason.code === -32004
        ) {
          // A concurrent save beat its notification. Reconcile the editor
          // with that version without replacing its draft or retrying a write.
          await refresh();
        } else {
          setError(errorMessage(reason));
        }
        return null;
      } finally {
        if (foreground && isVisible()) setBusyCount((n) => n - 1);
      }
    },
    [available, canWrite, client, sessionId, isVisible, refresh],
  );

  const openCitation = useCallback(
    (citation: CitationRef, allCitations?: readonly CitationRef[]) => {
      setActiveCitation(citation);
      if (allCitations && allCitations.length > 0) {
        setActiveCitationList(allCitations);
      } else {
        setActiveCitationList((current) =>
          current.some(
            (c) =>
              c.chunk_id === citation.chunk_id && c.index === citation.index,
          )
            ? current
            : [citation],
        );
      }
    },
    [],
  );

  const stepCitation = useCallback(
    (delta: -1 | 1) => {
      if (!activeCitation || activeCitationList.length <= 1) return;
      const idx = activeCitationList.findIndex(
        (c) =>
          c.chunk_id === activeCitation.chunk_id &&
          c.index === activeCitation.index,
      );
      if (idx === -1) return;
      const next =
        (idx + delta + activeCitationList.length) % activeCitationList.length;
      setActiveCitation(activeCitationList[next]!);
    },
    [activeCitation, activeCitationList],
  );

  const readSourceChunks = useCallback(
    async (options: {
      sourceId?: string;
      aroundChunkId?: string;
      window?: number;
      offset?: number;
      limit?: number;
    }): Promise<NotebookSourceChunksResult | null> => {
      if (!available || !client || !sessionId) return null;
      try {
        const commands = await client.notebookCommands(sessionId);
        return await commands.readSourceChunks(options);
      } catch {
        return null;
      }
    },
    [available, client, sessionId],
  );

  const showAddedSource = useCallback(
    (added: NotebookSourceRecord) => {
      setSources((current) => upsertSourceById(current, added));
      activateNotebook();
    },
    [activateNotebook],
  );

  const reportUpload = useCallback(
    (status: string | null) => {
      if (isVisible()) setUploadStatus(status);
    },
    [isVisible],
  );

  const addFiles = useCallback(
    async (files: readonly File[], sensitivityLabel?: string) => {
      if (!files.length) return;
      await withBusy(async (commands) => {
        const failures: string[] = [];
        for (const [i, file] of files.entries()) {
          const prefix = files.length > 1 ? `(${i + 1}/${files.length}) ` : "";
          const title = `${prefix}${file.name}`;
          reportUpload(`${title}…`);
          try {
            const pdf = isPdfFile(file);
            let pages: NotebookPageInput[] | undefined;
            if (pdf) {
              const { extractPdfPages } =
                await import("../artifact-preview/pdf-extract.ts");
              pages = await extractPdfPages(file, (p, total) =>
                reportUpload(`${title} (${p}/${total})`),
              );
            }
            const uploaded = uploadFile ? await uploadFile(file) : null;
            if (pages?.length === 0) {
              if (isVisible()) {
                setScannedPdfQueue((current) => [
                  ...current,
                  {
                    file,
                    ...(uploaded ? { fileHandle: uploaded.handle } : {}),
                    ...(sensitivityLabel ? { sensitivityLabel } : {}),
                  },
                ]);
              }
              continue;
            }
            const mime = pdf ? "application/pdf" : uploaded?.mime || file.type;
            const added = await commands.addSource({
              title: file.name,
              kind: uploaded ? "upload" : "note",
              ...(uploaded ? { file_handle: uploaded.handle } : {}),
              ...(mime ? { mime_type: mime } : {}),
              ...(pages
                ? { pages }
                : !uploaded
                  ? { text: await file.text() }
                  : {}),
              ...(sensitivityLabel
                ? { sensitivity_label: sensitivityLabel }
                : {}),
              selected: true,
            });
            if (isVisible()) showAddedSource(added);
          } catch (reason) {
            failures.push(`${file.name}: ${errorMessage(reason)}`);
          }
        }
        reportUpload(null);
        if (failures.length) throw new Error(failures.join(" · "));
      });
    },
    [withBusy, uploadFile, isVisible, reportUpload, showAddedSource],
  );

  const runOcrForScannedPdf = useCallback(async () => {
    const pending = scannedPdfPending;
    if (!pending) return;
    await withBusy(
      async (commands) => {
        const { extractPdfPagesWithOcr } =
          await import("../artifact-preview/pdf-extract.ts");
        const pages = await extractPdfPagesWithOcr(
          pending.file,
          "chi_sim+eng",
          (p, total) =>
            reportUpload(`OCR ${pending.file.name} (${p}/${total})`),
        );
        if (pages.length === 0) {
          throw new Error("OCR could not extract readable text from this PDF.");
        }
        return commands.addSource({
          title: pending.file.name,
          kind: pending.fileHandle ? "upload" : "note",
          ...(pending.fileHandle ? { file_handle: pending.fileHandle } : {}),
          mime_type: "application/pdf",
          pages,
          ...(pending.sensitivityLabel
            ? { sensitivity_label: pending.sensitivityLabel }
            : {}),
          selected: true,
        });
      },
      (added) => {
        showAddedSource(added);
        setScannedPdfQueue((current) =>
          current.filter((item) => item !== pending),
        );
      },
    );
    reportUpload(null);
  }, [scannedPdfPending, withBusy, reportUpload, showAddedSource]);

  const addTextSource = useCallback(
    async (title: string, text: string, sensitivityLabel?: string) => {
      if (!text.trim()) return;
      await withBusy(
        (commands) =>
          commands.addSource({
            ...(title.trim() ? { title: title.trim() } : {}),
            kind: "note",
            text: text.trim(),
            ...(sensitivityLabel
              ? { sensitivity_label: sensitivityLabel }
              : {}),
            selected: true,
          }),
        showAddedSource,
      );
    },
    [withBusy, showAddedSource],
  );

  const addUrlSource = useCallback(
    async (url: string, title?: string, sensitivityLabel?: string) => {
      if (!url.trim()) return;
      await withBusy(
        (commands) =>
          commands.addSource({
            ...(title?.trim() ? { title: title.trim() } : {}),
            kind: "url",
            url: url.trim(),
            ...(sensitivityLabel
              ? { sensitivity_label: sensitivityLabel }
              : {}),
            selected: true,
          }),
        showAddedSource,
      );
    },
    [withBusy, showAddedSource],
  );

  const addWorkspaceFile = useCallback(
    async (
      workspacePath: string,
      title?: string,
      sensitivityLabel?: string,
    ) => {
      if (!workspacePath.trim()) return;
      await withBusy(
        (commands) =>
          commands.addSource({
            ...(title?.trim() ? { title: title.trim() } : {}),
            kind: "workspace_file",
            workspace_path: workspacePath.trim(),
            ...(sensitivityLabel
              ? { sensitivity_label: sensitivityLabel }
              : {}),
            selected: true,
          }),
        showAddedSource,
      );
    },
    [withBusy, showAddedSource],
  );

  const updateSource = useCallback(
    async (input: {
      sourceId: string;
      title?: string;
      selected?: boolean;
      sensitivityLabel?: string;
    }) => {
      await withBusy(
        (commands) =>
          commands.updateSource({
            source_id: input.sourceId,
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.selected !== undefined
              ? { selected: input.selected }
              : {}),
            ...(input.sensitivityLabel !== undefined
              ? { sensitivity_label: input.sensitivityLabel }
              : {}),
          }),
        (updated) =>
          setSources((current) => upsertSourceById(current, updated)),
      );
    },
    [withBusy],
  );

  const toggleSource = useCallback(
    async (sourceId: string, selected: boolean) => {
      await updateSource({ sourceId, selected });
    },
    [updateSource],
  );

  const setSourcesSelected = useCallback(
    async (targets: readonly NotebookSourceRecord[], selected: boolean) => {
      if (!targets.length) return;
      await withBusy(
        (commands) =>
          Promise.all(
            targets.map((item) =>
              commands.updateSource({ source_id: item.id, selected }),
            ),
          ),
        (updated) => {
          const byId = new Map(updated.map((item) => [item.id, item]));
          setSources((current) =>
            current.map((item) => byId.get(item.id) ?? item),
          );
        },
      );
    },
    [withBusy],
  );

  const selectAllSources = useCallback(
    (selected: boolean) =>
      setSourcesSelected(
        sources.filter(
          (item) => item.status === "ready" && item.selected !== selected,
        ),
        selected,
      ),
    [sources, setSourcesSelected],
  );

  const deselectSensitiveSources = useCallback(
    () =>
      setSourcesSelected(
        sources.filter(
          (item) => item.selected && isSensitiveLabel(item.sensitivity_label),
        ),
        false,
      ),
    [sources, setSourcesSelected],
  );

  const removeSource = useCallback(
    async (sourceId: string) => {
      await withBusy(
        (commands) => commands.removeSource(sourceId),
        () => {
          setSources((current) =>
            current.filter((item) => item.id !== sourceId),
          );
          setActiveCitation((current) =>
            current?.source_id === sourceId ? null : current,
          );
          setInspectedSourceId((current) =>
            current === sourceId ? null : current,
          );
        },
      );
    },
    [withBusy],
  );

  const runSearch = useCallback(
    async (query: string, scopeOverride?: "all" | "active") => {
      const effectiveScope = scopeOverride ?? searchScope;
      const epoch = ++searchEpoch.current;
      setSearchQuery(query);
      const trimmed = query.trim();
      if (!trimmed || !available || !client || !sessionId) {
        setSearchHits([]);
        setSearchSubmitted(false);
        setSearching(false);
        return;
      }
      setSearching(true);
      setSearchSubmitted(true);
      setError(null);
      try {
        const commands = await client.notebookCommands(sessionId);
        const hits = await commands.searchSources(trimmed, {
          limit: 12,
          ...(effectiveScope === "active"
            ? { sourceIds: selectedSourceIds }
            : {}),
        });
        if (epoch === searchEpoch.current) setSearchHits(hits);
      } catch (reason) {
        if (epoch === searchEpoch.current) setError(errorMessage(reason));
      } finally {
        if (epoch === searchEpoch.current) setSearching(false);
      }
    },
    [available, client, sessionId, searchScope, selectedSourceIds],
  );

  const clearSearch = useCallback(() => {
    searchEpoch.current += 1;
    setSearchQuery("");
    setSearchHits([]);
    setSearchSubmitted(false);
    setSearching(false);
  }, []);

  const saveNote = useCallback<NotebookController["saveNote"]>(
    async (input) => {
      return withBusy(
        async (commands) => {
          const saved = await commands.upsertNote({
            ...(input.noteId ? { note_id: input.noteId } : {}),
            ...(input.ifUpdatedAt &&
            supportsFeature(capabilities, "notebook.note_if_unchanged.v1")
              ? { if_updated_at: input.ifUpdatedAt }
              : {}),
            title: input.title,
            content_markdown: input.contentMarkdown,
            ...(input.citations?.length ? { citations: input.citations } : {}),
          });
          const { entryId } = input;
          if (entryId) {
            setEntryByNote((current) =>
              new Map(current).set(saved.id, entryId),
            );
          }
          return saved;
        },
        (saved) => {
          setNotes((current) => {
            const exists = current.some((item) => item.id === saved.id);
            return exists
              ? current.map((item) => (item.id === saved.id ? saved : item))
              : [saved, ...current];
          });
        },
      );
    },
    [capabilities, withBusy],
  );

  const deleteNote = useCallback(
    async (noteId: string) => {
      await withBusy(
        (commands) => commands.deleteNote(noteId),
        () => {
          setNotes((current) => current.filter((item) => item.id !== noteId));
        },
      );
    },
    [withBusy],
  );

  const promoteNote = useCallback(
    async (noteId: string) => {
      await withBusy(
        async (commands) => {
          const { note, source } = await commands.promoteNote(noteId);
          const citedIds = new Set(note.citations.map((c) => c.source_id));
          const citedSources = sources.filter((s) => citedIds.has(s.id));
          const inheritedSensitivity = highestSensitivity(
            citedSources.length > 0
              ? citedSources
              : sources.filter((s) => s.selected && s.status === "ready"),
          );
          const cleanTitle = stripStudioPrefix(source.title);
          let finalSource = source;
          if (
            cleanTitle !== source.title ||
            (inheritedSensitivity && !source.sensitivity_label)
          ) {
            finalSource = await commands.updateSource({
              source_id: source.id,
              ...(cleanTitle !== source.title ? { title: cleanTitle } : {}),
              ...(inheritedSensitivity && !source.sensitivity_label
                ? { sensitivity_label: inheritedSensitivity }
                : {}),
            });
          }
          return { note, finalSource };
        },
        ({ note, finalSource }) => {
          setNotes((current) =>
            current.map((item) => (item.id === note.id ? note : item)),
          );
          showAddedSource(finalSource);
        },
      );
    },
    [withBusy, sources, showAddedSource],
  );

  const dismissError = useCallback(() => setError(null), []);
  const dismissScannedPdf = useCallback(
    () => setScannedPdfQueue((current) => current.slice(1)),
    [],
  );
  const clearCitation = useCallback(() => setActiveCitation(null), []);
  const clearSourceComposerIntent = useCallback(
    () => setSourceComposerIntent(null),
    [],
  );

  const mediaProxy = useCallback(async () => {
    if (!client) return null;
    return client.mediaProxyCommands();
  }, [client]);

  return useMemo(
    () => ({
      available,
      active,
      canWrite,
      loading,
      busy,
      uploadStatus,
      error,
      dismissError,
      scannedPdfPending,
      dismissScannedPdf,
      runOcrForScannedPdf,
      sources,
      notes,
      selectedSourceIds,
      groundingMode,
      composingResearch,
      setGroundingMode,
      activateNotebook,
      deactivateNotebook,
      turnSelection,
      searchQuery,
      searchScope,
      setSearchScope,
      searchHits:
        searchScope === "active"
          ? searchHits.filter((hit) =>
              selectedSourceIds.includes(hit.source_id),
            )
          : searchHits,
      searchSubmitted,
      searching,
      runSearch,
      clearSearch,
      activeCitation,
      activeCitationList,
      openCitation,
      stepCitation,
      clearCitation,
      inspectedSourceId,
      inspectSource: setInspectedSourceId,
      sourceComposerIntent,
      requestSourceComposer: setSourceComposerIntent,
      clearSourceComposerIntent,
      readSourceChunks,
      addFiles,
      addTextSource,
      addUrlSource,
      addWorkspaceFile,
      updateSource,
      toggleSource,
      selectAllSources,
      deselectSensitiveSources,
      removeSource,
      saveNote,
      deleteNote,
      promoteNote,
      pinnedEntryIds,
      mediaProxy,
      refresh,
    }),
    [
      available,
      active,
      canWrite,
      loading,
      busy,
      uploadStatus,
      error,
      dismissError,
      scannedPdfPending,
      dismissScannedPdf,
      runOcrForScannedPdf,
      sources,
      notes,
      selectedSourceIds,
      groundingMode,
      composingResearch,
      setGroundingMode,
      activateNotebook,
      deactivateNotebook,
      turnSelection,
      searchQuery,
      searchScope,
      searchHits,
      searchSubmitted,
      searching,
      runSearch,
      clearSearch,
      activeCitation,
      activeCitationList,
      openCitation,
      stepCitation,
      clearCitation,
      inspectedSourceId,
      sourceComposerIntent,
      clearSourceComposerIntent,
      readSourceChunks,
      addFiles,
      addTextSource,
      addUrlSource,
      addWorkspaceFile,
      updateSource,
      toggleSource,
      selectAllSources,
      deselectSensitiveSources,
      removeSource,
      saveNote,
      deleteNote,
      promoteNote,
      pinnedEntryIds,
      mediaProxy,
      refresh,
    ],
  );
}

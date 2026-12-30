import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  isRecord,
  NOTEBOOK_EVENTS,
  supportsNotebook,
  type CitationRef,
  type GroundingMode,
  type NotebookChunkHit,
  type NotebookNoteRecord,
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
  sessionId,
  capabilities,
  sessionWorkMode,
  canWrite,
  uploadFile,
}: UseNotebookOptions): NotebookController {
  const available = Boolean(
    client && sessionId && supportsNotebook(capabilities),
  );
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
  // Studio can finish on a background record. It still saves to its own
  // session, but must not populate the currently visible notebook.
  const visible = useRef({ client, sessionId });
  visible.current = { client, sessionId };
  const isVisible = useCallback(
    () =>
      visible.current.client === client &&
      visible.current.sessionId === sessionId,
    [client, sessionId],
  );

  const refresh = useCallback(async () => {
    if (!available || !client || !sessionId) return;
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
  }, [available, client, sessionId]);

  useEffect(() => {
    searchEpoch.current += 1;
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
  }, [available, sessionId, refresh]);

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
    async <T>(action: () => Promise<T>): Promise<T | null> => {
      if (!available || !client || !sessionId) return null;
      const foreground = isVisible();
      if (foreground) {
        setBusyCount((n) => n + 1);
        setError(null);
      }
      try {
        return await action();
      } catch (reason) {
        if (isVisible()) setError(errorMessage(reason));
        return null;
      } finally {
        if (foreground) setBusyCount((n) => Math.max(0, n - 1));
      }
    },
    [available, client, sessionId, isVisible],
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

  const addFiles = useCallback(
    async (files: readonly File[], sensitivityLabel?: string) => {
      if (!files.length || !canWrite || !available || !client || !sessionId) {
        return;
      }
      setBusyCount((n) => n + 1);
      setError(null);
      const failures: string[] = [];
      try {
        const commands = await client.notebookCommands(sessionId);
        for (let i = 0; i < files.length; i += 1) {
          const file = files[i]!;
          const progressPrefix =
            files.length > 1 ? `(${i + 1}/${files.length}) ` : "";
          try {
            if (isPdfFile(file)) {
              setUploadStatus(`${progressPrefix}${file.name}…`);
              const { extractPdfPages } =
                await import("../artifact-preview/pdf-extract.ts");
              const pages = await extractPdfPages(file, (p, total) => {
                setUploadStatus(
                  `${progressPrefix}${file.name} (${p}/${total})`,
                );
              });
              const uploaded = uploadFile ? await uploadFile(file) : null;
              if (pages.length === 0) {
                setScannedPdfQueue((current) => [
                  ...current,
                  {
                    file,
                    ...(uploaded ? { fileHandle: uploaded.handle } : {}),
                    ...(sensitivityLabel ? { sensitivityLabel } : {}),
                  },
                ]);
                continue;
              }
              const added = await commands.addSource({
                title: file.name,
                kind: uploaded ? "upload" : "note",
                ...(uploaded ? { file_handle: uploaded.handle } : {}),
                mime_type: "application/pdf",
                pages,
                ...(sensitivityLabel
                  ? { sensitivity_label: sensitivityLabel }
                  : {}),
                selected: true,
              });
              setSources((current) => upsertSourceById(current, added));
            } else if (uploadFile) {
              setUploadStatus(`${progressPrefix}${file.name}…`);
              const uploaded = await uploadFile(file);
              const added = await commands.addSource({
                title: file.name,
                kind: "upload",
                file_handle: uploaded.handle,
                ...(uploaded.mime
                  ? { mime_type: uploaded.mime }
                  : file.type
                    ? { mime_type: file.type }
                    : {}),
                ...(sensitivityLabel
                  ? { sensitivity_label: sensitivityLabel }
                  : {}),
                selected: true,
              });
              setSources((current) => upsertSourceById(current, added));
            } else {
              setUploadStatus(`${progressPrefix}${file.name}…`);
              const text = await file.text();
              const added = await commands.addSource({
                title: file.name,
                kind: "note",
                text,
                ...(file.type ? { mime_type: file.type } : {}),
                ...(sensitivityLabel
                  ? { sensitivity_label: sensitivityLabel }
                  : {}),
                selected: true,
              });
              setSources((current) => upsertSourceById(current, added));
            }
          } catch (reason) {
            failures.push(`${file.name}: ${errorMessage(reason)}`);
          }
        }
        activateNotebook();
        if (failures.length) {
          setError(failures.join(" · "));
        }
      } finally {
        setUploadStatus(null);
        setBusyCount((n) => Math.max(0, n - 1));
      }
    },
    [canWrite, available, client, sessionId, uploadFile, activateNotebook],
  );

  const runOcrForScannedPdf = useCallback(async () => {
    if (
      !scannedPdfPending ||
      !canWrite ||
      !available ||
      !client ||
      !sessionId
    ) {
      return;
    }
    const pending = scannedPdfPending;
    setBusyCount((n) => n + 1);
    setError(null);
    try {
      const { extractPdfPagesWithOcr } =
        await import("../artifact-preview/pdf-extract.ts");
      const pages = await extractPdfPagesWithOcr(
        pending.file,
        "chi_sim+eng",
        (p, total) =>
          setUploadStatus(`OCR ${pending.file.name} (${p}/${total})`),
      );
      if (pages.length === 0) {
        setError("OCR could not extract readable text from this PDF.");
        return;
      }
      const commands = await client.notebookCommands(sessionId);
      const added = await commands.addSource({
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
      setSources((current) => upsertSourceById(current, added));
      setScannedPdfQueue((current) =>
        current.filter((item) => item !== pending),
      );
      activateNotebook();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setUploadStatus(null);
      setBusyCount((n) => Math.max(0, n - 1));
    }
  }, [
    scannedPdfPending,
    canWrite,
    available,
    client,
    sessionId,
    activateNotebook,
  ]);

  const addTextSource = useCallback(
    async (title: string, text: string, sensitivityLabel?: string) => {
      if (!canWrite || !text.trim()) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        const added = await commands.addSource({
          ...(title.trim() ? { title: title.trim() } : {}),
          kind: "note",
          text: text.trim(),
          ...(sensitivityLabel ? { sensitivity_label: sensitivityLabel } : {}),
          selected: true,
        });
        setSources((current) => upsertSourceById(current, added));
        activateNotebook();
      });
    },
    [canWrite, withBusy, client, sessionId, activateNotebook],
  );

  const addUrlSource = useCallback(
    async (url: string, title?: string, sensitivityLabel?: string) => {
      if (!canWrite || !url.trim()) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        const added = await commands.addSource({
          ...(title?.trim() ? { title: title.trim() } : {}),
          kind: "url",
          url: url.trim(),
          ...(sensitivityLabel ? { sensitivity_label: sensitivityLabel } : {}),
          selected: true,
        });
        setSources((current) => upsertSourceById(current, added));
        activateNotebook();
      });
    },
    [canWrite, withBusy, client, sessionId, activateNotebook],
  );

  const addWorkspaceFile = useCallback(
    async (
      workspacePath: string,
      title?: string,
      sensitivityLabel?: string,
    ) => {
      if (!canWrite || !workspacePath.trim()) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        const added = await commands.addSource({
          ...(title?.trim() ? { title: title.trim() } : {}),
          kind: "workspace_file",
          workspace_path: workspacePath.trim(),
          ...(sensitivityLabel ? { sensitivity_label: sensitivityLabel } : {}),
          selected: true,
        });
        setSources((current) => upsertSourceById(current, added));
        activateNotebook();
      });
    },
    [canWrite, withBusy, client, sessionId, activateNotebook],
  );

  const updateSource = useCallback(
    async (input: {
      sourceId: string;
      title?: string;
      selected?: boolean;
      sensitivityLabel?: string;
    }) => {
      if (!canWrite) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        const updated = await commands.updateSource({
          source_id: input.sourceId,
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.selected !== undefined ? { selected: input.selected } : {}),
          ...(input.sensitivityLabel !== undefined
            ? { sensitivity_label: input.sensitivityLabel }
            : {}),
        });
        setSources((current) => upsertSourceById(current, updated));
      });
    },
    [canWrite, withBusy, client, sessionId],
  );

  const toggleSource = useCallback(
    async (sourceId: string, selected: boolean) => {
      await updateSource({ sourceId, selected });
    },
    [updateSource],
  );

  const selectAllSources = useCallback(
    async (selected: boolean) => {
      if (!canWrite) return;
      const targets = sources.filter(
        (item) => item.status === "ready" && item.selected !== selected,
      );
      if (!targets.length) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        const updatedList = await Promise.all(
          targets.map((item) =>
            commands.updateSource({ source_id: item.id, selected }),
          ),
        );
        const byId = new Map(updatedList.map((item) => [item.id, item]));
        setSources((current) =>
          current.map((item) => byId.get(item.id) ?? item),
        );
      });
    },
    [canWrite, sources, withBusy, client, sessionId],
  );

  const deselectSensitiveSources = useCallback(async () => {
    if (!canWrite) return;
    const targets = sources.filter(
      (item) => item.selected && isSensitiveLabel(item.sensitivity_label),
    );
    if (!targets.length) return;
    await withBusy(async () => {
      const commands = await client!.notebookCommands(sessionId!);
      const updatedList = await Promise.all(
        targets.map((item) =>
          commands.updateSource({ source_id: item.id, selected: false }),
        ),
      );
      const byId = new Map(updatedList.map((item) => [item.id, item]));
      setSources((current) => current.map((item) => byId.get(item.id) ?? item));
    });
  }, [canWrite, sources, withBusy, client, sessionId]);

  const removeSource = useCallback(
    async (sourceId: string) => {
      if (!canWrite) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        await commands.removeSource(sourceId);
        setSources((current) => current.filter((item) => item.id !== sourceId));
        setActiveCitation((current) =>
          current?.source_id === sourceId ? null : current,
        );
        setInspectedSourceId((current) =>
          current === sourceId ? null : current,
        );
      });
    },
    [canWrite, withBusy, client, sessionId],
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
      if (!canWrite) return null;
      return withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        const saved = await commands.upsertNote({
          ...(input.noteId ? { note_id: input.noteId } : {}),
          title: input.title,
          content_markdown: input.contentMarkdown,
          ...(input.citations?.length ? { citations: input.citations } : {}),
        });
        const { entryId } = input;
        if (entryId) {
          setEntryByNote((current) => new Map(current).set(saved.id, entryId));
        }
        if (!isVisible()) return saved;
        setNotes((current) => {
          const exists = current.some((item) => item.id === saved.id);
          return exists
            ? current.map((item) => (item.id === saved.id ? saved : item))
            : [saved, ...current];
        });
        return saved;
      });
    },
    [canWrite, withBusy, client, sessionId, isVisible],
  );

  const deleteNote = useCallback(
    async (noteId: string) => {
      if (!canWrite) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        await commands.deleteNote(noteId);
        setNotes((current) => current.filter((item) => item.id !== noteId));
      });
    },
    [canWrite, withBusy, client, sessionId],
  );

  const promoteNote = useCallback(
    async (noteId: string) => {
      if (!canWrite) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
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
        setNotes((current) =>
          current.map((item) => (item.id === note.id ? note : item)),
        );
        setSources((current) => upsertSourceById(current, finalSource));
        activateNotebook();
      });
    },
    [canWrite, withBusy, client, sessionId, sources, activateNotebook],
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

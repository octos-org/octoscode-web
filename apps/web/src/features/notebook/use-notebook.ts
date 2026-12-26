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
} from "@octos-org/octoscode-client/protocol";
import type { MediaProxyCommands } from "@octos-org/octoscode-client/media-proxy";
import { errorMessage } from "../../shared/errors.ts";
import {
  extractPdfPages,
  extractPdfPagesWithOcr,
} from "../artifact-preview/pdf-extract.ts";
import { highestSensitivity, isSensitiveLabel } from "./SensitivityBadge.tsx";
import { stripStudioPrefix } from "./studio-presets.ts";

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
  setGroundingMode: (mode: GroundingMode) => void;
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
    title: string;
    contentMarkdown: string;
    citations?: readonly CitationRef[];
  }) => Promise<NotebookNoteRecord | null>;
  deleteNote: (noteId: string) => Promise<void>;
  promoteNote: (noteId: string) => Promise<void>;
  pinnedEntryIds: ReadonlySet<string>;
  markEntryPinned: (entryId: string) => void;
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
  const [busy, setBusy] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scannedPdfPending, setScannedPdfPending] =
    useState<ScannedPdfPending | null>(null);
  const [userGroundingMode, setUserGroundingMode] = useState<{
    sessionId: string;
    mode: GroundingMode;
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
  const [pinnedEntryIds, setPinnedEntryIds] = useState<Set<string>>(
    () => new Set(),
  );
  const refreshEpoch = useRef(0);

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
    setSources([]);
    setNotes([]);
    setSearchQuery("");
    setSearchHits([]);
    setSearchSubmitted(false);
    setActiveCitation(null);
    setActiveCitationList([]);
    setInspectedSourceId(null);
    setScannedPdfPending(null);
    setUploadStatus(null);
    setPinnedEntryIds(new Set());
    setError(null);
    if (!available) return;
    void refresh();
  }, [available, sessionId, refresh]);

  useEffect(() => {
    if (!available || !client || !sessionId) return;
    return client.subscribeNotifications((event) => {
      if (
        event.method !== NOTEBOOK_EVENTS.SOURCE_UPDATED &&
        event.method !== NOTEBOOK_EVENTS.NOTE_UPDATED
      ) {
        return;
      }
      if (!isRecord(event.params) || event.params.session_id !== sessionId) {
        return;
      }
      void refresh();
    });
  }, [available, client, sessionId, refresh]);

  const groundingMode: GroundingMode =
    userGroundingMode && userGroundingMode.sessionId === sessionId
      ? userGroundingMode.mode
      : sessionWorkMode === "notebook" || sources.length > 0
        ? "strict_sources"
        : "open";

  const setGroundingMode = useCallback(
    (mode: GroundingMode) => {
      if (!sessionId) return;
      setUserGroundingMode({ sessionId, mode });
    },
    [sessionId],
  );

  const activateNotebook = useCallback(() => {
    if (!sessionId) return;
    setWorkspaceOpenOverride({ sessionId, open: true });
    setUserGroundingMode((current) =>
      current && current.sessionId === sessionId && current.mode !== "open"
        ? current
        : { sessionId, mode: "strict_sources" },
    );
  }, [sessionId]);

  const deactivateNotebook = useCallback(() => {
    if (!sessionId) return;
    setWorkspaceOpenOverride({ sessionId, open: false });
    setUserGroundingMode({ sessionId, mode: "open" });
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
    if (!available || !active || groundingMode === "open") return null;
    if (groundingMode === "hybrid" && selectedSourceIds.length === 0) {
      return null;
    }
    return { groundingMode, sourceIds: selectedSourceIds };
  }, [available, active, groundingMode, selectedSourceIds]);

  const withBusy = useCallback(
    async <T>(action: () => Promise<T>): Promise<T | null> => {
      if (!available || !client || !sessionId) return null;
      setBusy(true);
      setError(null);
      try {
        return await action();
      } catch (reason) {
        setError(errorMessage(reason));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [available, client, sessionId],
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
      setBusy(true);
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
              const pages = await extractPdfPages(file, (p, total) => {
                setUploadStatus(
                  `${progressPrefix}${file.name} (${p}/${total})`,
                );
              });
              const uploaded = uploadFile ? await uploadFile(file) : null;
              if (pages.length === 0) {
                setScannedPdfPending({
                  file,
                  ...(uploaded ? { fileHandle: uploaded.handle } : {}),
                  ...(sensitivityLabel ? { sensitivityLabel } : {}),
                });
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
        setBusy(false);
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
    setBusy(true);
    setError(null);
    try {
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
      setScannedPdfPending(null);
      activateNotebook();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setUploadStatus(null);
      setBusy(false);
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
      setSearchQuery(query);
      const trimmed = query.trim();
      if (!trimmed || !available || !client || !sessionId) {
        setSearchHits([]);
        setSearchSubmitted(false);
        return;
      }
      setSearching(true);
      setSearchSubmitted(true);
      setError(null);
      try {
        const commands = await client.notebookCommands(sessionId);
        const hits = await commands.searchSources(trimmed, {
          limit: 12,
          ...(effectiveScope === "active" && selectedSourceIds.length > 0
            ? { sourceIds: selectedSourceIds }
            : {}),
        });
        setSearchHits(hits);
      } catch (reason) {
        setError(errorMessage(reason));
      } finally {
        setSearching(false);
      }
    },
    [available, client, sessionId, searchScope, selectedSourceIds],
  );

  const clearSearch = useCallback(() => {
    setSearchQuery("");
    setSearchHits([]);
    setSearchSubmitted(false);
  }, []);

  const saveNote = useCallback(
    async (input: {
      noteId?: string;
      title: string;
      contentMarkdown: string;
      citations?: readonly CitationRef[];
    }) => {
      if (!canWrite) return null;
      return withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        const saved = await commands.upsertNote({
          ...(input.noteId ? { note_id: input.noteId } : {}),
          title: input.title,
          content_markdown: input.contentMarkdown,
          ...(input.citations?.length ? { citations: input.citations } : {}),
        });
        setNotes((current) => {
          const exists = current.some((item) => item.id === saved.id);
          return exists
            ? current.map((item) => (item.id === saved.id ? saved : item))
            : [saved, ...current];
        });
        return saved;
      });
    },
    [canWrite, withBusy, client, sessionId],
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

  const markEntryPinned = useCallback((entryId: string) => {
    setPinnedEntryIds((current) => {
      if (current.has(entryId)) return current;
      const next = new Set(current);
      next.add(entryId);
      return next;
    });
  }, []);

  const mediaProxy = useCallback(async () => {
    if (!client) return null;
    return client.mediaProxyCommands();
  }, [client]);

  return {
    available,
    active,
    canWrite,
    loading,
    busy,
    uploadStatus,
    error,
    dismissError: () => setError(null),
    scannedPdfPending,
    dismissScannedPdf: () => setScannedPdfPending(null),
    runOcrForScannedPdf,
    sources,
    notes,
    selectedSourceIds,
    groundingMode,
    setGroundingMode,
    activateNotebook,
    deactivateNotebook,
    turnSelection,
    searchQuery,
    searchScope,
    setSearchScope,
    searchHits,
    searchSubmitted,
    searching,
    runSearch,
    clearSearch,
    activeCitation,
    activeCitationList,
    openCitation,
    stepCitation,
    clearCitation: () => setActiveCitation(null),
    inspectedSourceId,
    inspectSource: setInspectedSourceId,
    sourceComposerIntent,
    requestSourceComposer: setSourceComposerIntent,
    clearSourceComposerIntent: () => setSourceComposerIntent(null),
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
    markEntryPinned,
    mediaProxy,
    refresh,
  };
}

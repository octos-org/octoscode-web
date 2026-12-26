import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  isRecord,
  NOTEBOOK_EVENTS,
  supportsNotebook,
  type CitationRef,
  type GroundingMode,
  type NotebookChunkHit,
  type NotebookNoteRecord,
  type NotebookSourceRecord,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { errorMessage } from "../../shared/errors.ts";
import { extractPdfPages } from "../artifact-preview/pdf-extract.ts";

export interface NotebookTurnSelection {
  groundingMode: GroundingMode;
  sourceIds: readonly string[];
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
  error: string | null;
  dismissError: () => void;
  sources: readonly NotebookSourceRecord[];
  notes: readonly NotebookNoteRecord[];
  selectedSourceIds: readonly string[];
  groundingMode: GroundingMode;
  setGroundingMode: (mode: GroundingMode) => void;
  activateNotebook: () => void;
  turnSelection: NotebookTurnSelection | null;
  searchQuery: string;
  searchHits: readonly NotebookChunkHit[];
  searching: boolean;
  runSearch: (query: string) => Promise<void>;
  clearSearch: () => void;
  activeCitation: CitationRef | null;
  openCitation: (citation: CitationRef) => void;
  clearCitation: () => void;
  addFiles: (files: readonly File[]) => Promise<void>;
  addTextSource: (title: string, text: string) => Promise<void>;
  addUrlSource: (url: string, title?: string) => Promise<void>;
  toggleSource: (sourceId: string, selected: boolean) => Promise<void>;
  selectAllSources: (selected: boolean) => Promise<void>;
  removeSource: (sourceId: string) => Promise<void>;
  saveNote: (input: {
    noteId?: string;
    title: string;
    contentMarkdown: string;
    citations?: readonly CitationRef[];
  }) => Promise<NotebookNoteRecord | null>;
  deleteNote: (noteId: string) => Promise<void>;
  promoteNote: (noteId: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const isPdfFile = (file: File) =>
  file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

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
  const [error, setError] = useState<string | null>(null);
  const [userGroundingMode, setUserGroundingMode] = useState<{
    sessionId: string;
    mode: GroundingMode;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<NotebookChunkHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeCitation, setActiveCitation] = useState<CitationRef | null>(
    null,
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
    setActiveCitation(null);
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
    setUserGroundingMode((current) =>
      current && current.sessionId === sessionId && current.mode !== "open"
        ? current
        : { sessionId, mode: "strict_sources" },
    );
  }, [sessionId]);

  const selectedSourceIds = useMemo(
    () =>
      sources
        .filter((source) => source.selected && source.status === "ready")
        .map((source) => source.id),
    [sources],
  );

  const active =
    available &&
    (sessionWorkMode === "notebook" ||
      sources.length > 0 ||
      notes.length > 0 ||
      groundingMode !== "open");

  const turnSelection = useMemo<NotebookTurnSelection | null>(() => {
    if (!available || groundingMode === "open") return null;
    if (groundingMode === "hybrid" && selectedSourceIds.length === 0) {
      return null;
    }
    return { groundingMode, sourceIds: selectedSourceIds };
  }, [available, groundingMode, selectedSourceIds]);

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

  const addFiles = useCallback(
    async (files: readonly File[]) => {
      if (!files.length || !canWrite) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        for (const file of files) {
          if (isPdfFile(file)) {
            const pages = await extractPdfPages(file);
            const uploaded = uploadFile ? await uploadFile(file) : null;
            const added = await commands.addSource({
              title: file.name,
              kind: uploaded ? "upload" : "note",
              ...(uploaded ? { file_handle: uploaded.handle } : {}),
              mime_type: "application/pdf",
              pages,
              selected: true,
            });
            setSources((current) => [...current, added]);
          } else if (uploadFile) {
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
              selected: true,
            });
            setSources((current) => [...current, added]);
          } else {
            const text = await file.text();
            const added = await commands.addSource({
              title: file.name,
              kind: "note",
              text,
              ...(file.type ? { mime_type: file.type } : {}),
              selected: true,
            });
            setSources((current) => [...current, added]);
          }
        }
        activateNotebook();
      });
    },
    [canWrite, withBusy, client, sessionId, uploadFile, activateNotebook],
  );

  const addTextSource = useCallback(
    async (title: string, text: string) => {
      if (!canWrite || !text.trim()) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        const added = await commands.addSource({
          ...(title.trim() ? { title: title.trim() } : {}),
          kind: "note",
          text: text.trim(),
          selected: true,
        });
        setSources((current) => [...current, added]);
        activateNotebook();
      });
    },
    [canWrite, withBusy, client, sessionId, activateNotebook],
  );

  const addUrlSource = useCallback(
    async (url: string, title?: string) => {
      if (!canWrite || !url.trim()) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        const added = await commands.addSource({
          ...(title?.trim() ? { title: title.trim() } : {}),
          kind: "url",
          url: url.trim(),
          selected: true,
        });
        setSources((current) => [...current, added]);
        activateNotebook();
      });
    },
    [canWrite, withBusy, client, sessionId, activateNotebook],
  );

  const toggleSource = useCallback(
    async (sourceId: string, selected: boolean) => {
      if (!canWrite) return;
      await withBusy(async () => {
        const commands = await client!.notebookCommands(sessionId!);
        const updated = await commands.updateSource({
          source_id: sourceId,
          selected,
        });
        setSources((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        );
      });
    },
    [canWrite, withBusy, client, sessionId],
  );

  const selectAllSources = useCallback(
    async (selected: boolean) => {
      if (!canWrite) return;
      const targets = sources.filter((item) => item.selected !== selected);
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
      });
    },
    [canWrite, withBusy, client, sessionId],
  );

  const runSearch = useCallback(
    async (query: string) => {
      setSearchQuery(query);
      const trimmed = query.trim();
      if (!trimmed || !available || !client || !sessionId) {
        setSearchHits([]);
        return;
      }
      setSearching(true);
      setError(null);
      try {
        const commands = await client.notebookCommands(sessionId);
        const hits = await commands.searchSources(trimmed, { limit: 12 });
        setSearchHits(hits);
      } catch (reason) {
        setError(errorMessage(reason));
      } finally {
        setSearching(false);
      }
    },
    [available, client, sessionId],
  );

  const clearSearch = useCallback(() => {
    setSearchQuery("");
    setSearchHits([]);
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
        setNotes((current) =>
          current.map((item) => (item.id === note.id ? note : item)),
        );
        setSources((current) => [...current, source]);
        activateNotebook();
      });
    },
    [canWrite, withBusy, client, sessionId, activateNotebook],
  );

  return {
    available,
    active,
    canWrite,
    loading,
    busy,
    error,
    dismissError: () => setError(null),
    sources,
    notes,
    selectedSourceIds,
    groundingMode,
    setGroundingMode,
    activateNotebook,
    turnSelection,
    searchQuery,
    searchHits,
    searching,
    runSearch,
    clearSearch,
    activeCitation,
    openCitation: setActiveCitation,
    clearCitation: () => setActiveCitation(null),
    addFiles,
    addTextSource,
    addUrlSource,
    toggleSource,
    selectAllSources,
    removeSource,
    saveNote,
    deleteNote,
    promoteNote,
    refresh,
  };
}

import { isRecord } from "./rpc.ts";
import { supportsFeature } from "./interaction.ts";
import type { UiProtocolCapabilities } from "./types.ts";
import { isNonEmptyString } from "./wire-decoders.ts";

/** Capability advertised by Octos 3.0 servers supporting Notebook mode. */
export const NOTEBOOK_UI_FEATURE = "notebook.v1";

/** JSON-RPC 2.0 methods for Notebook sources and notes. */
export const NOTEBOOK_METHODS = {
  SOURCE_LIST: "notebook/source/list",
  SOURCE_ADD: "notebook/source/add",
  SOURCE_UPDATE: "notebook/source/update",
  SOURCE_REMOVE: "notebook/source/remove",
  SOURCE_SEARCH: "notebook/source/search",
  SOURCE_CHUNKS: "notebook/source/chunks",
  NOTE_LIST: "notebook/note/list",
  NOTE_UPSERT: "notebook/note/upsert",
  NOTE_DELETE: "notebook/note/delete",
  NOTE_PROMOTE_TO_SOURCE: "notebook/note/promote_to_source",
} as const;

/** Server -> client push notification method names for Notebook state changes. */
export const NOTEBOOK_EVENTS = {
  SOURCE_UPDATED: "notebook/source/updated",
  NOTE_UPDATED: "notebook/note/updated",
} as const;

export type GroundingMode = "strict_sources" | "hybrid" | "open";
export type NotebookSourceKind = "upload" | "workspace_file" | "url" | "note";
export type NotebookSourceStatus = "ready" | "indexing" | "failed";

export interface NotebookPageInput {
  page: number;
  text: string;
}

export interface NotebookSourceRecord {
  id: string;
  session_id: string;
  title: string;
  kind: NotebookSourceKind;
  status: NotebookSourceStatus;
  selected: boolean;
  mime_type?: string;
  file_handle?: string;
  workspace_path?: string;
  source_url?: string;
  sensitivity_label?: string;
  page_count?: number;
  chunk_count: number;
  word_count: number;
  error_message?: string;
  created_at: string;
  updated_at: string;
}

export interface NotebookChunkHit {
  chunk_id: string;
  source_id: string;
  source_title: string;
  chunk_index: number;
  page?: number;
  line_start?: number;
  line_end?: number;
  section_heading?: string;
  text: string;
  snippet: string;
  score: number;
}

export interface CitationRef {
  index: number;
  source_id: string;
  source_title: string;
  chunk_id: string;
  page?: number;
  line_start?: number;
  line_end?: number;
  quote: string;
}

export interface NotebookNoteRecord {
  id: string;
  session_id: string;
  title: string;
  content_markdown: string;
  citations: CitationRef[];
  promoted_source_id?: string;
  created_at: string;
  updated_at: string;
}

export interface NotebookSourceAddInput {
  title?: string;
  kind: NotebookSourceKind;
  file_handle?: string;
  workspace_path?: string;
  url?: string;
  text?: string;
  pages?: readonly NotebookPageInput[];
  mime_type?: string;
  sensitivity_label?: string;
  selected?: boolean;
}

export interface NotebookSourceUpdateInput {
  source_id: string;
  title?: string;
  selected?: boolean;
  sensitivity_label?: string;
}

export interface NotebookNoteUpsertInput {
  note_id?: string;
  if_updated_at?: string;
  title: string;
  content_markdown: string;
  citations?: readonly CitationRef[];
}

export interface NotebookSourceChunksResult {
  session_id: string;
  source_id: string;
  source_title: string;
  total_chunks: number;
  highlight_chunk_id?: string;
  chunks: NotebookChunkHit[];
}

export interface NotebookCommands {
  listSources(): Promise<NotebookSourceRecord[]>;
  addSource(input: NotebookSourceAddInput): Promise<NotebookSourceRecord>;
  updateSource(input: NotebookSourceUpdateInput): Promise<NotebookSourceRecord>;
  removeSource(sourceId: string): Promise<boolean>;
  searchSources(
    query: string,
    options?: { sourceIds?: readonly string[]; limit?: number },
  ): Promise<NotebookChunkHit[]>;
  readSourceChunks(options: {
    sourceId?: string;
    aroundChunkId?: string;
    window?: number;
    offset?: number;
    limit?: number;
  }): Promise<NotebookSourceChunksResult>;
  listNotes(): Promise<NotebookNoteRecord[]>;
  upsertNote(input: NotebookNoteUpsertInput): Promise<NotebookNoteRecord>;
  deleteNote(noteId: string): Promise<boolean>;
  promoteNote(
    noteId: string,
    title?: string,
  ): Promise<{ note: NotebookNoteRecord; source: NotebookSourceRecord }>;
}

export function supportsNotebook(
  capabilities: UiProtocolCapabilities | undefined,
): boolean {
  return supportsFeature(capabilities, NOTEBOOK_UI_FEATURE);
}

function isSourceKind(value: unknown): value is NotebookSourceKind {
  return (
    value === "upload" ||
    value === "workspace_file" ||
    value === "url" ||
    value === "note"
  );
}

function isSourceStatus(value: unknown): value is NotebookSourceStatus {
  return value === "ready" || value === "indexing" || value === "failed";
}

function positiveInt(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

export function parseCitationRef(value: unknown): CitationRef | null {
  if (
    !isRecord(value) ||
    typeof value.index !== "number" ||
    !Number.isSafeInteger(value.index) ||
    value.index < 1 ||
    !isNonEmptyString(value.source_id) ||
    !isNonEmptyString(value.source_title) ||
    !isNonEmptyString(value.chunk_id) ||
    typeof value.quote !== "string"
  ) {
    return null;
  }
  const page = positiveInt(value.page);
  const lineStart = positiveInt(value.line_start);
  const lineEnd = positiveInt(value.line_end);
  return {
    index: value.index,
    source_id: value.source_id,
    source_title: value.source_title,
    chunk_id: value.chunk_id,
    ...(page !== undefined ? { page } : {}),
    ...(lineStart !== undefined ? { line_start: lineStart } : {}),
    ...(lineEnd !== undefined ? { line_end: lineEnd } : {}),
    quote: value.quote,
  };
}

export function parseCitationList(value: unknown): CitationRef[] {
  if (!Array.isArray(value)) return [];
  const out: CitationRef[] = [];
  for (const item of value) {
    const parsed = parseCitationRef(item);
    if (parsed) out.push(parsed);
  }
  return out;
}

export function parseNotebookSourceRecord(
  value: unknown,
): NotebookSourceRecord | null {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.session_id) ||
    !isNonEmptyString(value.title) ||
    !isSourceKind(value.kind) ||
    !isSourceStatus(value.status) ||
    typeof value.selected !== "boolean" ||
    typeof value.chunk_count !== "number" ||
    typeof value.word_count !== "number" ||
    typeof value.created_at !== "string" ||
    typeof value.updated_at !== "string"
  ) {
    return null;
  }
  const pageCount = positiveInt(value.page_count);
  return {
    id: value.id,
    session_id: value.session_id,
    title: value.title,
    kind: value.kind,
    status: value.status,
    selected: value.selected,
    ...(typeof value.mime_type === "string"
      ? { mime_type: value.mime_type }
      : {}),
    ...(typeof value.file_handle === "string"
      ? { file_handle: value.file_handle }
      : {}),
    ...(typeof value.workspace_path === "string"
      ? { workspace_path: value.workspace_path }
      : {}),
    ...(typeof value.source_url === "string"
      ? { source_url: value.source_url }
      : {}),
    ...(typeof value.sensitivity_label === "string"
      ? { sensitivity_label: value.sensitivity_label }
      : {}),
    ...(pageCount !== undefined ? { page_count: pageCount } : {}),
    chunk_count: value.chunk_count,
    word_count: value.word_count,
    ...(typeof value.error_message === "string"
      ? { error_message: value.error_message }
      : {}),
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
}

export function parseNotebookChunkHit(value: unknown): NotebookChunkHit | null {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value.chunk_id) ||
    !isNonEmptyString(value.source_id) ||
    !isNonEmptyString(value.source_title) ||
    typeof value.chunk_index !== "number" ||
    typeof value.text !== "string" ||
    typeof value.snippet !== "string" ||
    typeof value.score !== "number"
  ) {
    return null;
  }
  const page = positiveInt(value.page);
  const lineStart = positiveInt(value.line_start);
  const lineEnd = positiveInt(value.line_end);
  return {
    chunk_id: value.chunk_id,
    source_id: value.source_id,
    source_title: value.source_title,
    chunk_index: value.chunk_index,
    ...(page !== undefined ? { page } : {}),
    ...(lineStart !== undefined ? { line_start: lineStart } : {}),
    ...(lineEnd !== undefined ? { line_end: lineEnd } : {}),
    ...(typeof value.section_heading === "string"
      ? { section_heading: value.section_heading }
      : {}),
    text: value.text,
    snippet: value.snippet,
    score: value.score,
  };
}

export function parseNotebookNoteRecord(
  value: unknown,
): NotebookNoteRecord | null {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.session_id) ||
    typeof value.title !== "string" ||
    typeof value.content_markdown !== "string" ||
    typeof value.created_at !== "string" ||
    typeof value.updated_at !== "string"
  ) {
    return null;
  }
  return {
    id: value.id,
    session_id: value.session_id,
    title: value.title,
    content_markdown: value.content_markdown,
    citations: parseCitationList(value.citations),
    ...(typeof value.promoted_source_id === "string"
      ? { promoted_source_id: value.promoted_source_id }
      : {}),
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
}

interface RpcInvoker {
  request(
    method: string,
    params: unknown,
    timeoutMs?: number,
  ): Promise<unknown>;
}

/** Build typed, session-scoped Notebook RPC commands. */
export function createNotebookCommands(
  invoke: RpcInvoker,
  sessionId: string,
): NotebookCommands {
  return {
    async listSources() {
      const result = await invoke.request(NOTEBOOK_METHODS.SOURCE_LIST, {
        session_id: sessionId,
      });
      if (!isRecord(result) || !Array.isArray(result.sources)) {
        throw new Error(
          `${NOTEBOOK_METHODS.SOURCE_LIST} returned an invalid result`,
        );
      }
      return result.sources.flatMap((item) => {
        const parsed = parseNotebookSourceRecord(item);
        return parsed ? [parsed] : [];
      });
    },

    async addSource(input) {
      const result = await invoke.request(
        NOTEBOOK_METHODS.SOURCE_ADD,
        {
          session_id: sessionId,
          ...input,
        },
        60_000,
      );
      const parsed = isRecord(result)
        ? parseNotebookSourceRecord(result.source)
        : null;
      if (!parsed) {
        throw new Error(
          `${NOTEBOOK_METHODS.SOURCE_ADD} returned an invalid result`,
        );
      }
      return parsed;
    },

    async updateSource(input) {
      const result = await invoke.request(NOTEBOOK_METHODS.SOURCE_UPDATE, {
        session_id: sessionId,
        ...input,
      });
      const parsed = isRecord(result)
        ? parseNotebookSourceRecord(result.source)
        : null;
      if (!parsed) {
        throw new Error(
          `${NOTEBOOK_METHODS.SOURCE_UPDATE} returned an invalid result`,
        );
      }
      return parsed;
    },

    async removeSource(sourceId) {
      const result = await invoke.request(NOTEBOOK_METHODS.SOURCE_REMOVE, {
        session_id: sessionId,
        source_id: sourceId,
      });
      return isRecord(result) && result.ok === true;
    },

    async searchSources(query, options) {
      // Omitting a filter searches every source. An empty selection matches none.
      if (options?.sourceIds?.length === 0) return [];
      const result = await invoke.request(NOTEBOOK_METHODS.SOURCE_SEARCH, {
        session_id: sessionId,
        query,
        ...(options?.sourceIds ? { source_ids: [...options.sourceIds] } : {}),
        ...(options?.limit !== undefined ? { limit: options.limit } : {}),
      });
      if (!isRecord(result) || !Array.isArray(result.hits)) {
        throw new Error(
          `${NOTEBOOK_METHODS.SOURCE_SEARCH} returned an invalid result`,
        );
      }
      return result.hits.flatMap((item) => {
        const parsed = parseNotebookChunkHit(item);
        return parsed ? [parsed] : [];
      });
    },

    async readSourceChunks(options) {
      const result = await invoke.request(NOTEBOOK_METHODS.SOURCE_CHUNKS, {
        session_id: sessionId,
        ...(options.sourceId ? { source_id: options.sourceId } : {}),
        ...(options.aroundChunkId
          ? { around_chunk_id: options.aroundChunkId }
          : {}),
        ...(options.window !== undefined ? { window: options.window } : {}),
        ...(options.offset !== undefined ? { offset: options.offset } : {}),
        ...(options.limit !== undefined ? { limit: options.limit } : {}),
      });
      if (
        !isRecord(result) ||
        !isNonEmptyString(result.source_id) ||
        !isNonEmptyString(result.source_title) ||
        typeof result.total_chunks !== "number" ||
        !Array.isArray(result.chunks)
      ) {
        throw new Error(
          `${NOTEBOOK_METHODS.SOURCE_CHUNKS} returned an invalid result`,
        );
      }
      return {
        session_id: sessionId,
        source_id: result.source_id,
        source_title: result.source_title,
        total_chunks: result.total_chunks,
        ...(typeof result.highlight_chunk_id === "string"
          ? { highlight_chunk_id: result.highlight_chunk_id }
          : {}),
        chunks: result.chunks.flatMap((item) => {
          const parsed = parseNotebookChunkHit(item);
          return parsed ? [parsed] : [];
        }),
      };
    },

    async listNotes() {
      const result = await invoke.request(NOTEBOOK_METHODS.NOTE_LIST, {
        session_id: sessionId,
      });
      if (!isRecord(result) || !Array.isArray(result.notes)) {
        throw new Error(
          `${NOTEBOOK_METHODS.NOTE_LIST} returned an invalid result`,
        );
      }
      return result.notes.flatMap((item) => {
        const parsed = parseNotebookNoteRecord(item);
        return parsed ? [parsed] : [];
      });
    },

    async upsertNote(input) {
      const result = await invoke.request(NOTEBOOK_METHODS.NOTE_UPSERT, {
        session_id: sessionId,
        ...input,
        ...(input.citations ? { citations: [...input.citations] } : {}),
      });
      const parsed = isRecord(result)
        ? parseNotebookNoteRecord(result.note)
        : null;
      if (!parsed) {
        throw new Error(
          `${NOTEBOOK_METHODS.NOTE_UPSERT} returned an invalid result`,
        );
      }
      return parsed;
    },

    async deleteNote(noteId) {
      const result = await invoke.request(NOTEBOOK_METHODS.NOTE_DELETE, {
        session_id: sessionId,
        note_id: noteId,
      });
      return isRecord(result) && result.ok === true;
    },

    async promoteNote(noteId, title) {
      const result = await invoke.request(
        NOTEBOOK_METHODS.NOTE_PROMOTE_TO_SOURCE,
        {
          session_id: sessionId,
          note_id: noteId,
          ...(title ? { title } : {}),
        },
      );
      const note = isRecord(result)
        ? parseNotebookNoteRecord(result.note)
        : null;
      const source = isRecord(result)
        ? parseNotebookSourceRecord(result.source)
        : null;
      if (!note || !source) {
        throw new Error(
          `${NOTEBOOK_METHODS.NOTE_PROMOTE_TO_SOURCE} returned an invalid result`,
        );
      }
      return { note, source };
    },
  };
}

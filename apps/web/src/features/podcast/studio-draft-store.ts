import type { NoteContextInput } from "../notebook/note-context.ts";

export interface StudioDraftScope {
  endpoint: string;
  profileId: string;
  workspaceRoot: string;
  kind: "podcast" | "video";
}

export interface StudioNoteContextSnapshot {
  title: string;
  notes: readonly NoteContextInput[];
  count: number;
}

export interface StudioDraftSnapshot {
  title: string;
  content: string;
  sessionId: string | null;
  noteContext: StudioNoteContextSnapshot | null;
}

export interface PendingDraftTransaction {
  txId: string;
  base: StudioDraftSnapshot;
  stagedTitle: string;
  stagedNoteContext: StudioNoteContextSnapshot | null;
  previewContent: string | null;
  clearBefore: boolean;
}

export interface StudioDraftTransactionState {
  committed: StudioDraftSnapshot;
  undoStack: readonly string[];
  pending: PendingDraftTransaction | null;
}

const STORAGE_PREFIX = "octos.studio-draft.v2:";
const MAX_UNDO_DEPTH = 8;

export function emptyStudioDraftSnapshot(): StudioDraftSnapshot {
  return {
    title: "",
    content: "",
    sessionId: null,
    noteContext: null,
  };
}

export function createStudioDraftState(
  initial?: Partial<StudioDraftSnapshot> | null,
): StudioDraftTransactionState {
  return {
    committed: {
      title: initial?.title ?? "",
      content: initial?.content ?? "",
      sessionId: initial?.sessionId ?? null,
      noteContext: initial?.noteContext ?? null,
    },
    undoStack: [],
    pending: null,
  };
}

export function studioDraftStorageKey(scope: StudioDraftScope): string {
  return `${STORAGE_PREFIX}${JSON.stringify([
    scope.kind,
    scope.endpoint.trim(),
    scope.profileId.trim(),
    scope.workspaceRoot.trim(),
  ])}`;
}

function isValidNoteContextSnapshot(
  raw: unknown,
): raw is StudioNoteContextSnapshot {
  if (!raw || typeof raw !== "object") return false;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.title !== "string" || !Array.isArray(rec.notes)) return false;
  return rec.notes.every(
    (item) =>
      item &&
      typeof item === "object" &&
      typeof (item as Record<string, unknown>).title === "string" &&
      typeof (item as Record<string, unknown>).markdown === "string",
  );
}

export function readScopedStudioDraft(
  scope: StudioDraftScope,
  storage: Storage | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): StudioDraftSnapshot | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(studioDraftStorageKey(scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StudioDraftSnapshot>;
    if (!parsed || typeof parsed !== "object") return null;
    const title = typeof parsed.title === "string" ? parsed.title : "";
    const content = typeof parsed.content === "string" ? parsed.content : "";
    const sessionId =
      typeof parsed.sessionId === "string" && parsed.sessionId.trim()
        ? parsed.sessionId
        : null;
    const noteContext = isValidNoteContextSnapshot(parsed.noteContext)
      ? parsed.noteContext
      : null;
    if (!title.trim() && !content.trim() && !sessionId && !noteContext) {
      return null;
    }
    return { title, content, sessionId, noteContext };
  } catch {
    return null;
  }
}

export function writeScopedStudioDraft(
  scope: StudioDraftScope,
  snapshot: StudioDraftSnapshot | null,
  storage: Storage | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): void {
  if (!storage) return;
  const key = studioDraftStorageKey(scope);
  try {
    if (
      !snapshot ||
      (!snapshot.title.trim() &&
        !snapshot.content.trim() &&
        !snapshot.sessionId &&
        !snapshot.noteContext)
    ) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore private-mode or quota errors
  }
}

/**
 * Begin an atomic LLM draft/refine/seed transaction.
 * `committed` remains untouched (and persisted storage stays clean) until
 * `commitDraftTransaction` succeeds; cancellation or error rolls back cleanly.
 */
export function beginDraftTransaction(
  state: StudioDraftTransactionState,
  options: {
    txId: string;
    nextTitle?: string | undefined;
    nextNoteContext?: StudioNoteContextSnapshot | null | undefined;
    clearBefore?: boolean | undefined;
  },
): StudioDraftTransactionState {
  const base = state.committed;
  return {
    ...state,
    pending: {
      txId: options.txId,
      base,
      stagedTitle:
        options.nextTitle !== undefined ? options.nextTitle : base.title,
      stagedNoteContext:
        options.nextNoteContext !== undefined
          ? options.nextNoteContext
          : base.noteContext,
      previewContent: null,
      clearBefore: Boolean(options.clearBefore),
    },
  };
}

/** Update live streaming preview only if `txId` is still the active transaction. */
export function updateDraftTransactionPreview(
  state: StudioDraftTransactionState,
  txId: string,
  previewContent: string,
): StudioDraftTransactionState {
  if (!state.pending || state.pending.txId !== txId) return state;
  if (state.pending.previewContent === previewContent) return state;
  return {
    ...state,
    pending: {
      ...state.pending,
      previewContent,
    },
  };
}

/**
 * Atomically commit a completed draft transaction. Pushes the prior non-empty
 * committed content onto the undo stack when content actually changed.
 */
export function commitDraftTransaction(
  state: StudioDraftTransactionState,
  txId: string,
  result: {
    content?: string | undefined;
    title?: string | undefined;
    sessionId?: string | null | undefined;
  },
): StudioDraftTransactionState {
  const pending = state.pending;
  if (!pending || pending.txId !== txId) return state;

  const nextContent =
    result.content !== undefined ? result.content : pending.base.content;
  const nextTitle =
    result.title !== undefined ? result.title : pending.stagedTitle;
  const nextSessionId =
    result.sessionId !== undefined ? result.sessionId : pending.base.sessionId;
  const prevContent = pending.base.content.trim();
  const changed =
    Boolean(prevContent) && prevContent !== nextContent.trim();
  const undoStack = changed
    ? [pending.base.content, ...state.undoStack].slice(0, MAX_UNDO_DEPTH)
    : state.undoStack;

  return {
    committed: {
      title: nextTitle,
      content: nextContent,
      sessionId: nextSessionId,
      noteContext: pending.stagedNoteContext,
    },
    undoStack,
    pending: null,
  };
}

/**
 * Roll back an aborted or failed draft transaction, restoring the exact
 * pre-transaction committed snapshot with zero half-streamed leftovers.
 */
export function rollbackDraftTransaction(
  state: StudioDraftTransactionState,
  txId: string,
): StudioDraftTransactionState {
  if (!state.pending || state.pending.txId !== txId) return state;
  return {
    ...state,
    pending: null,
  };
}

/** Apply a direct user edit or explicit preset/reset to committed draft state. */
export function updateCommittedDraft(
  state: StudioDraftTransactionState,
  patch: Partial<StudioDraftSnapshot>,
  options: { clearUndo?: boolean; cancelPending?: boolean } = {},
): StudioDraftTransactionState {
  return {
    committed: {
      ...state.committed,
      ...patch,
    },
    undoStack: options.clearUndo ? [] : state.undoStack,
    pending: options.cancelPending ? null : state.pending,
  };
}

/** Pop the most recent committed revision from the undo stack. */
export function undoCommittedDraft(
  state: StudioDraftTransactionState,
): StudioDraftTransactionState {
  if (state.pending || state.undoStack.length === 0) return state;
  const [prev, ...rest] = state.undoStack;
  if (prev === undefined) return state;
  return {
    ...state,
    committed: {
      ...state.committed,
      content: prev,
    },
    undoStack: rest,
  };
}

/** Active display values: live preview while a transaction is in flight, committed otherwise. */
export function visibleStudioDraft(state: StudioDraftTransactionState): {
  title: string;
  content: string;
  noteContext: StudioNoteContextSnapshot | null;
} {
  if (!state.pending) {
    return {
      title: state.committed.title,
      content: state.committed.content,
      noteContext: state.committed.noteContext,
    };
  }
  return {
    title: state.pending.stagedTitle,
    content:
      state.pending.previewContent ??
      (state.pending.clearBefore ? "" : state.committed.content),
    noteContext: state.pending.stagedNoteContext,
  };
}

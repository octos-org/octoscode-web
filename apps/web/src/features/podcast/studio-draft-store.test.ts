import { describe, expect, it } from "vitest";
import {
  beginDraftTransaction,
  commitDraftTransaction,
  createStudioDraftState,
  readScopedStudioDraft,
  rollbackDraftTransaction,
  studioDraftStorageKey,
  undoCommittedDraft,
  updateCommittedDraft,
  updateDraftTransactionPreview,
  visibleStudioDraft,
  writeScopedStudioDraft,
  type StudioDraftScope,
} from "./studio-draft-store.ts";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe("studio-draft-store scoped persistence", () => {
  it("isolates drafts by kind, endpoint, profileId, and workspaceRoot", () => {
    const storage = memoryStorage();
    const podcastWsA: StudioDraftScope = {
      kind: "podcast",
      endpoint: "http://127.0.0.1:50080",
      profileId: "default",
      workspaceRoot: "/Users/alice/notebook",
    };
    const podcastWsB: StudioDraftScope = {
      ...podcastWsA,
      workspaceRoot: "/Users/alice/other-project",
    };
    const videoWsA: StudioDraftScope = {
      ...podcastWsA,
      kind: "video",
    };

    expect(studioDraftStorageKey(podcastWsA)).not.toBe(
      studioDraftStorageKey(podcastWsB),
    );
    expect(studioDraftStorageKey(podcastWsA)).not.toBe(
      studioDraftStorageKey(videoWsA),
    );

    writeScopedStudioDraft(
      podcastWsA,
      {
        title: "Workspace A Episode",
        content: "Host A: Hi\nHost B: Hello",
        sessionId: "studio-podcast-11111111",
        noteContext: {
          title: "Note A",
          notes: [{ title: "Note A", markdown: "Details A" }],
          count: 1,
        },
      },
      storage,
    );
    writeScopedStudioDraft(
      videoWsA,
      {
        title: "Workspace A Video",
        content: "Sunset waves on volcanic rock",
        sessionId: "studio-video-22222222",
        noteContext: null,
      },
      storage,
    );

    expect(readScopedStudioDraft(podcastWsA, storage)?.title).toBe(
      "Workspace A Episode",
    );
    expect(readScopedStudioDraft(podcastWsB, storage)).toBeNull();
    expect(readScopedStudioDraft(videoWsA, storage)?.title).toBe(
      "Workspace A Video",
    );

    // Clearing removes the scoped entry completely
    writeScopedStudioDraft(podcastWsA, null, storage);
    expect(readScopedStudioDraft(podcastWsA, storage)).toBeNull();
    expect(readScopedStudioDraft(videoWsA, storage)?.title).toBe(
      "Workspace A Video",
    );
  });
});

describe("studio-draft-store atomic draft transactions", () => {
  it("streams preview without mutating committed draft and rolls back cleanly on cancel/error", () => {
    const initial = createStudioDraftState({
      title: "Space Compute",
      content: "Host A: Original line A\nHost B: Original line B",
      sessionId: "studio-podcast-original",
      noteContext: {
        title: "Original Note",
        notes: [{ title: "Original Note", markdown: "Original facts" }],
        count: 1,
      },
    });

    const started = beginDraftTransaction(initial, {
      txId: "tx-1",
      nextTitle: "Staged New Title",
      nextNoteContext: {
        title: "New Notes",
        notes: [{ title: "N1", markdown: "New facts" }],
        count: 1,
      },
      clearBefore: true,
    });

    // Committed snapshot is untouched while streaming preview updates UI
    expect(started.committed).toEqual(initial.committed);
    expect(visibleStudioDraft(started)).toEqual({
      title: "Staged New Title",
      content: "",
      noteContext: {
        title: "New Notes",
        notes: [{ title: "N1", markdown: "New facts" }],
        count: 1,
      },
    });

    const streaming = updateDraftTransactionPreview(
      started,
      "tx-1",
      "Host A: Half-streamed...",
    );
    expect(visibleStudioDraft(streaming).content).toBe(
      "Host A: Half-streamed...",
    );
    expect(streaming.committed.content).toBe(initial.committed.content);

    // Cancel or provider 502 triggers rollback -> restores exact committed state
    const rolledBack = rollbackDraftTransaction(streaming, "tx-1");
    expect(rolledBack.pending).toBeNull();
    expect(rolledBack.committed).toEqual(initial.committed);
    expect(rolledBack.undoStack).toEqual([]);
    expect(visibleStudioDraft(rolledBack)).toEqual({
      title: "Space Compute",
      content: "Host A: Original line A\nHost B: Original line B",
      noteContext: initial.committed.noteContext,
    });
  });

  it("commits atomically, records undo history, and fences stale txIds", () => {
    const base = createStudioDraftState({
      title: "V1",
      content: "Host A: V1 A\nHost B: V1 B",
    });

    const tx1 = beginDraftTransaction(base, {
      txId: "tx-1",
      nextTitle: "V2",
    });
    // Superseded by tx-2 before tx-1 finishes
    const tx2 = beginDraftTransaction(tx1, {
      txId: "tx-2",
      nextTitle: "V2 Final",
    });

    // Late preview/commit/rollback from stale tx-1 must be ignored
    expect(updateDraftTransactionPreview(tx2, "tx-1", "stale")).toBe(tx2);
    expect(rollbackDraftTransaction(tx2, "tx-1")).toBe(tx2);
    expect(
      commitDraftTransaction(tx2, "tx-1", { content: "stale commit" }),
    ).toBe(tx2);

    const committed = commitDraftTransaction(tx2, "tx-2", {
      content: "Host A: V2 A\nHost B: V2 B",
      sessionId: "studio-podcast-new",
    });
    expect(committed.pending).toBeNull();
    expect(committed.committed).toEqual({
      title: "V2 Final",
      content: "Host A: V2 A\nHost B: V2 B",
      sessionId: "studio-podcast-new",
      noteContext: null,
    });
    expect(committed.undoStack).toEqual(["Host A: V1 A\nHost B: V1 B"]);

    const undone = undoCommittedDraft(committed);
    expect(undone.committed.content).toBe("Host A: V1 A\nHost B: V1 B");
    expect(undone.undoStack).toEqual([]);

    const edited = updateCommittedDraft(undone, { title: "Manual Title" });
    expect(edited.committed.title).toBe("Manual Title");
  });
});

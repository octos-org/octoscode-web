import { expect, it } from "vitest";
import { MemoryStorage } from "../../test-fixtures/memory-storage.ts";
import * as drafts from "./studio-draft-store.ts";

const noteContext = {
  title: "A",
  notes: [{ title: "A", markdown: "Details" }],
  count: 1,
};
const script = {
  title: "Space Compute",
  content: "Host A: Hi\nHost B: Hello",
  noteContext,
};
const original = { ...script, sessionId: "studio-podcast-11111111" };

it("isolates drafts by kind, endpoint, profile and workspace, including on clear", () => {
  const storage = new MemoryStorage();
  const scope: drafts.StudioDraftScope = {
    kind: "podcast",
    endpoint: "https://core.test",
    profileId: "default",
    workspaceRoot: "/work",
  };
  const video = { ...scope, kind: "video" as const };
  const read = (s: drafts.StudioDraftScope) =>
    drafts.readScopedStudioDraft(s, storage);
  const scene = {
    title: "Sunset",
    content: "Waves",
    sessionId: "studio-video-22222222",
    noteContext: null,
  };
  drafts.writeScopedStudioDraft(scope, original, storage);
  drafts.writeScopedStudioDraft(video, scene, storage);
  expect(read(scope)).toEqual(original);
  expect(read({ ...scope, workspaceRoot: "/other" })).toBeNull();
  expect(read({ ...scope, profileId: "second" })).toBeNull();
  expect(read({ ...scope, endpoint: "https://other.test" })).toBeNull();
  expect(read(video)).toEqual(scene);

  // Clearing removes the scoped entry completely.
  drafts.writeScopedStudioDraft(scope, null, storage);
  expect(read(scope)).toBeNull();
  expect(storage.getItem(drafts.studioDraftStorageKey(scope))).toBeNull();
  expect(read(video)).toEqual(scene);
});

it("previews a new draft without overwriting the committed script on cancel or failure", () => {
  const initial = drafts.createStudioDraftState(original);
  const next = {
    ...noteContext,
    title: "New",
    notes: [{ title: "N1", markdown: "New facts" }],
  };
  const started = drafts.beginDraftTransaction(initial, {
    txId: "tx",
    nextTitle: "Updated",
    nextNoteContext: next,
    clearBefore: true,
  });
  // Only the preview changes while streaming.
  expect(started.committed).toEqual(original);
  expect(drafts.visibleStudioDraft(started)).toEqual({
    title: "Updated",
    content: "",
    noteContext: next,
  });
  const partial = "Host A: Half-streamed...";
  const streaming = drafts.updateDraftTransactionPreview(
    started,
    "tx",
    partial,
  );
  expect(drafts.visibleStudioDraft(streaming).content).toBe(partial);
  expect(streaming.committed).toEqual(original);

  // Cancellation or a provider error restores the whole committed snapshot.
  const restored = drafts.rollbackDraftTransaction(streaming, "tx");
  expect(restored).toEqual(initial);
  expect(drafts.visibleStudioDraft(restored)).toEqual(script);
});

it("only commits the latest transaction and supports undo and manual edits", () => {
  const base = drafts.createStudioDraftState({
    title: "V1",
    content: script.content,
  });
  const first = drafts.beginDraftTransaction(base, {
    txId: "old",
    nextTitle: "V2",
  });
  // The new request supersedes the first before it finishes.
  const live = drafts.beginDraftTransaction(first, {
    txId: "new",
    nextTitle: "Final",
  });
  // Late preview, commit and rollback must all be ignored.
  expect(drafts.updateDraftTransactionPreview(live, "old", "stale")).toBe(live);
  expect(drafts.rollbackDraftTransaction(live, "old")).toBe(live);
  expect(drafts.commitDraftTransaction(live, "old", { content: "late" })).toBe(
    live,
  );

  const result = {
    content: "Host A: New\nHost B: Updated",
    sessionId: "studio-podcast-new",
  };
  const saved = drafts.commitDraftTransaction(live, "new", result);
  expect(saved.pending).toBeNull();
  expect(saved.committed).toEqual({
    ...result,
    title: "Final",
    noteContext: null,
  });
  expect(saved.undoStack).toEqual([script.content]);
  const undone = drafts.undoCommittedDraft(saved);
  expect(undone.committed.content).toBe(script.content);
  expect(undone.undoStack).toEqual([]);
  const edit = drafts.updateCommittedDraft(undone, { title: "Manual" });
  expect(edit.committed.title).toBe("Manual");
});

import * as studio from "../../test-fixtures/studio.ts";
import { expect, it } from "vitest";
import { MemoryStorage } from "../../test-fixtures/memory-storage.ts";
import * as drafts from "./studio-draft-store.ts";

const { scope, podcast: script, partial } = studio;
const {
  beginDraftTransaction: begin,
  updateDraftTransactionPreview: preview,
  commitDraftTransaction: commit,
  rollbackDraftTransaction: rollback,
} = drafts;

const original = { ...script, sessionId: studio.sessionId };

it("isolates drafts by kind, endpoint, profile and workspace, including on clear", () => {
  const storage = new MemoryStorage();
  const video = { ...scope, kind: "video" as const };
  const read = (s: drafts.StudioDraftScope) =>
    drafts.readScopedStudioDraft(s, storage);
  drafts.writeScopedStudioDraft(scope, original, storage);
  drafts.writeScopedStudioDraft(video, studio.video, storage);
  expect(read(scope)).toEqual(original);
  expect(read({ ...scope, workspaceRoot: "/other" })).toBeNull();
  expect(read({ ...scope, profileId: "second" })).toBeNull();
  expect(read({ ...scope, endpoint: "https://other.test" })).toBeNull();
  expect(read(video)).toEqual(studio.video);

  // Clearing removes the scoped entry completely.
  drafts.writeScopedStudioDraft(scope, null, storage);
  expect(read(scope)).toBeNull();
  expect(storage.getItem(drafts.studioDraftStorageKey(scope))).toBeNull();
  expect(read(video)).toEqual(studio.video);
});

it("previews a new draft without overwriting the committed script on cancel or failure", () => {
  const initial = drafts.createStudioDraftState(original);
  const next = {
    count: 1,
    title: "New",
    notes: [{ title: "N1", markdown: "New facts" }],
  };
  const started = begin(initial, {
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
  const streaming = preview(started, "tx", partial);
  expect(drafts.visibleStudioDraft(streaming).content).toBe(partial);
  expect(streaming.committed).toEqual(original);

  // Cancellation or a provider error restores the whole committed snapshot.
  const restored = rollback(streaming, "tx");
  expect(restored).toEqual(initial);
  expect(drafts.visibleStudioDraft(restored)).toEqual(script);
});

it("only commits the latest transaction and supports undo and manual edits", () => {
  const base = drafts.createStudioDraftState({
    title: "V1",
    content: script.content,
  });
  const first = begin(base, {
    txId: "old",
    nextTitle: "V2",
  });
  // The new request supersedes the first before it finishes.
  const live = begin(first, {
    txId: "new",
    nextTitle: "Final",
  });
  // Late preview, commit and rollback must all be ignored.
  expect(preview(live, "old", "stale")).toBe(live);
  expect(rollback(live, "old")).toBe(live);
  expect(commit(live, "old", { content: "late" })).toBe(live);

  const result = {
    content: studio.launchDialogue,
    sessionId: "studio-podcast-new",
  };
  const saved = commit(live, "new", result);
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

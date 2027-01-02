import { expect, it, vi } from "vitest";
import type { OctosUiClient } from "@octos-org/octospace-client";
import type { SessionRecord } from "./session-record-manager.ts";
import type { PromptTurn } from "../composer/turn-queue.ts";
import { SessionComposerDrafts } from "./session-composer-drafts.ts";
import {
  attachments,
  file,
  uploaded,
} from "../../test-fixtures/attachments.ts";

// What a user typed, attached and chose for thinking belongs to ONE Session
// record (ADR 0021) and must survive every way a send can fail: returned
// unsent, refused, stopped, redone. Each queue entry captures its own text,
// media and effort at admission; a returned draft comes back in order without
// replacing newer input; a retired record can no longer touch anything.
// Before changing SessionComposerDrafts, expect these to fail if a draft,
// image or choice could be lost, duplicated or applied to another Session.
// This suite tests draft capture only; dispatch/recovery authority is covered by
// the real queue-controller/record integration suites, not simulated here.
it("keeps full returned drafts in order without replacing new images or another Session", async () => {
  const submissions: PromptTurn[] = [];
  let retained = true;
  function admit(turn: PromptTurn) {
    submissions.push(turn);
    return true;
  }
  const record = (reasoning_effort?: string) =>
    ({
      payload: { opened: { reasoning_effort } },
      controller: { submitTurn: admit, enqueueTurn: admit },
    }) as unknown as SessionRecord<OctosUiClient>;
  const a = record("high");
  const b = record();
  const drafts = new SessionComposerDrafts({
    isRetained: () => retained,
    changed: vi.fn(),
  });
  const image = file("original.png");
  const media = uploaded(image);
  const { store: images, upload } = attachments();
  drafts.get(a).images = images;
  images.selectFiles([image]);
  await images.uploadSelected();
  expect(drafts.enqueue(a, "first returned draft")).toBe(true);
  expect(images.getSnapshot().entries).toEqual([]);
  drafts.setEffort(a, "low");
  expect(drafts.enqueue(a, "second returned draft")).toBe(true);
  // Admission consumes A's media, so a following queued prompt cannot borrow it.
  expect(submissions[1]).not.toHaveProperty("media");
  drafts.restoreUnsentTurn(a, submissions[0]!);
  drafts.restoreUnsentTurn(a, submissions[1]!);
  images.selectFiles([file("new.png")]);
  expect(drafts.consumeRestore(a)).toBeNull();
  expect(drafts.get(a).effort).toBe("low");
  expect(images.getSnapshot().entries[0]?.name).toBe("new.png");
  expect(drafts.consumeRestore(b)).toBeNull();
  images.remove(images.getSnapshot().entries[0]!.id);
  expect(drafts.consumeRestore(a)).toBe("first returned draft");
  expect(drafts.get(a).effort).toBe("high");
  expect(images.getSnapshot().entries[0]).toMatchObject({
    name: "original.png",
    status: "ready",
  });
  expect(drafts.consumeRestore(a)).toBeNull();
  expect(drafts.enqueue(a, "first returned draft")).toBe(true);
  expect(submissions[2]).toMatchObject({
    media: [media],
    reasoningEffort: "high",
  });
  expect(upload).toHaveBeenCalledTimes(1);
  expect(drafts.consumeRestore(a)).toBe("second returned draft");
  expect(drafts.get(a).effort).toBe("low");
  expect(drafts.consumeRestore(a)).toBeNull();
  drafts.restoreInterruptPrompt(a, "interrupted prompt");
  expect(drafts.consumeRestore(a)).toBe("interrupted prompt");
  expect(drafts.consumeRestore(a)).toBeNull();
  // A stopped turn's attachments return to the tray with its text, and the
  // same upload goes out again without another transfer.
  drafts.setEffort(a, "medium");
  drafts.restoreInterruptPrompt(a, "stopped prompt", [media]);
  expect(drafts.consumeRestore(a)).toBe("stopped prompt");
  expect(drafts.get(a).effort).toBe("medium");
  expect(images.getSnapshot().entries[0]).toMatchObject({
    name: "original.png",
    status: "ready",
  });
  expect(upload).toHaveBeenCalledTimes(1);
  images.remove(images.getSnapshot().entries[0]!.id);
  // Redoing an earlier request sends its files and leaves the tray alone.
  images.selectFiles([file("tray.png")]);
  const before = submissions.length;
  expect(drafts.redoRequest(a, "denied request", [media])).toBe(true);
  expect(submissions[before]).toMatchObject({
    text: "denied request",
    media: [media],
    reasoningEffort: "medium",
  });
  expect(images.getSnapshot().entries[0]?.name).toBe("tray.png");
  drafts.restoreUnsentTurn(a, submissions[0]!);
  drafts.retire(a);
  retained = false;
  drafts.restoreUnsentTurn(a, submissions[0]!);
  expect(drafts.peekRestore(a)).toBeNull();
  expect(images.getSnapshot().disposed).toBe(true);
});

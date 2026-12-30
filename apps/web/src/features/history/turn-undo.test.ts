import { expect, it, vi } from "vitest";
import { OctosUiRequestTimeoutError } from "@octos-org/octoscode-client";
import {
  OctosUiProtocolError,
  isRecord,
} from "@octos-org/octoscode-client/protocol";
import {
  APPUI_SNAPSHOT_METHODS as methods,
  type SnapshotList,
} from "@octos-org/octoscode-client/history";
import { historySession } from "../../test-fixtures/connected-client.ts";
import { MemoryStorage } from "../../test-fixtures/memory-storage.ts";
import { resetTurnUndoControllers, turnUndoController } from "./turn-undo.ts";

const turn_id = "00000000-0000-4000-8000-0000000000aa";
const point = {
  id: "aaaa1111",
  label: "pre-turn " + turn_id,
  timestamp_unix: 100,
  turn_id,
};
const saved = { id: "cccc3333", label: "pre-restore", timestamp_unix: 101 };

async function setup() {
  resetTurnUndoControllers();
  const { session_id, binding, request, hydrate } = await historySession();
  const storage = new MemoryStorage();
  const controller = turnUndoController(
    binding.authorityKey,
    turn_id,
    () => storage,
  );
  const listing: SnapshotList = {
    session_id,
    enabled: true,
    available: true,
    snapshots: [point],
  };
  const restore = vi.fn<(id: string) => Promise<unknown>>();
  request.mockImplementation(async (method, params) => {
    if (method === methods.LIST) return listing;
    if (method !== methods.RESTORE || !isRecord(params))
      throw new Error("Unexpected snapshot request");
    return restore(String(params.snapshot_id));
  });
  controller.attach(async () => binding, vi.fn());
  await controller.load();
  hydrate.mockClear();
  return { controller, hydrate, restore, listing, session_id };
}

it("refreshes after an unanswered restore without replaying it or claiming success", async () => {
  const { controller, hydrate, restore } = await setup();
  restore.mockRejectedValueOnce(
    new OctosUiRequestTimeoutError(methods.RESTORE),
  );
  await controller.run("undo");
  expect(restore).toHaveBeenCalledExactlyOnceWith(point.id);
  expect(hydrate).toHaveBeenCalledTimes(1);
  expect(controller.view).toMatchObject({
    status: "ready",
    done: null,
    failure: { kind: "uncertain" },
  });
  expect(controller.undone()).toBe(false);
});

it("can redo to a pre-restore point reused after a failed undo", async () => {
  const { controller, restore, listing, session_id } = await setup();
  // The failed attempt leaves a pre-restore point. Unchanged files cause
  // the retry to reuse it without listing a new point.
  restore.mockImplementationOnce(async () => {
    listing.snapshots = [saved, point];
    throw new OctosUiProtocolError(-32603, "restore incomplete: created.txt");
  });
  await controller.run("undo");
  expect(controller.view.failure?.kind).toBe("refused");
  restore.mockImplementation(async (restored) => ({
    ...listing,
    session_id,
    restored,
  }));
  await controller.run("undo");
  expect(controller.view).toMatchObject({ status: "undone", redo: "ok" });
  await controller.run("redo");
  expect(restore).toHaveBeenLastCalledWith(saved.id);
});

it("leaves redo unclear when the reused point is not a pre-restore point", async () => {
  const { controller, restore, session_id } = await setup();
  restore.mockResolvedValueOnce({
    session_id,
    restored: point.id,
    snapshots: [point],
  });
  await controller.run("undo");
  expect(controller.view).toMatchObject({ status: "undone", redo: "unclear" });
});

import { expect, it } from "vitest";
import {
  OctosUiRequestTimeoutError,
  OctosUiProtocolError,
} from "@octos-org/octospace-client";
import { APPUI_SNAPSHOT_METHODS as methods } from "@octos-org/octospace-client/history";
import { snapshotSession, point, saved } from "../../test-fixtures/history.ts";

it("refreshes after an unanswered restore without replaying it or claiming success", async () => {
  const { controller, hydrate, restore } = await snapshotSession();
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
  const { controller, restore, listing, session_id } = await snapshotSession();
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
  const { controller, restore, session_id } = await snapshotSession();
  restore.mockResolvedValueOnce({
    session_id,
    restored: point.id,
    snapshots: [point],
  });
  await controller.run("undo");
  expect(controller.view).toMatchObject({ status: "undone", redo: "unclear" });
});

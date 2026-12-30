import { expect, it } from "vitest";
import { CORE_UI_METHODS } from "@octos-org/octoscode-client";
import { historySession } from "../../test-fixtures/connected-client.ts";
import { conversationCheckpoints } from "./checkpoints.ts";
import { HistoryCoordinator } from "./history-coordinator.ts";

async function rewind() {
  const h = await historySession();
  const coordinator = new HistoryCoordinator(h.binding, "rewind");
  const checkpoint = conversationCheckpoints(h.record.payload!.hydrated!)[0]!;
  const apply = () => coordinator.apply({ mode: "rewind", checkpoint });
  return { ...h, coordinator, apply };
}

it("blocks queued work before acquiring history commands", async () => {
  const { pool, record, apply, factory, coordinator } = await rewind();
  pool.allowStart = false;
  for (const text of ["first", "second"])
    record.controller.enqueueTurn({ turnId: text, text });
  const before = record.queue.snapshot();
  await apply();
  expect(factory).not.toHaveBeenCalled();
  expect(record.queue.snapshot()).toEqual(before);
  expect(coordinator.getSnapshot().error).toContain("queued prompts");
});

it("does not replay an ambiguous rollback on repeated confirm", async () => {
  const { request, coordinator, apply, session_id } = await rewind();
  request.mockRejectedValue(new Error("response lost"));
  await apply();
  await apply();
  expect(request).toHaveBeenCalledExactlyOnceWith(
    CORE_UI_METHODS.SESSION_ROLLBACK,
    expect.objectContaining({ session_id }),
  );
  expect(coordinator.getSnapshot()).toMatchObject({
    uncertain: true,
    completed: false,
  });
});

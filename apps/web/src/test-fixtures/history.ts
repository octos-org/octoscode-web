import { vi } from "vitest";
import { isRecord } from "@octos-org/octoscode-client/protocol";
import {
  APPUI_SNAPSHOT_METHODS as methods,
  type SnapshotList,
} from "@octos-org/octoscode-client/history";
import { historySession } from "./connected-client.ts";
import { MemoryStorage } from "./memory-storage.ts";
import {
  resetTurnUndoControllers,
  turnUndoController,
} from "../features/history/turn-undo.ts";

import { conversationCheckpoints } from "../features/history/checkpoints.ts";
import { HistoryCoordinator } from "../features/history/history-coordinator.ts";

/** Both rewind and snapshot restore run against the same authenticated history binding. */
export async function rewind() {
  const h = await historySession();
  const coordinator = new HistoryCoordinator(h.binding, "rewind");
  const checkpoint = conversationCheckpoints(h.record.payload!.hydrated!)[0]!;
  const apply = () => coordinator.apply({ mode: "rewind", checkpoint });
  return { ...h, coordinator, apply };
}

const turn_id = "00000000-0000-4000-8000-0000000000aa";
export const point = {
  id: "aaaa1111",
  label: "pre-turn " + turn_id,
  timestamp_unix: 100,
  turn_id,
};
export const saved = {
  id: "cccc3333",
  label: "pre-restore",
  timestamp_unix: 101,
};

export async function snapshotSession() {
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

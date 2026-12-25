import { isRecord } from "./rpc.ts";
import { parseUiCursor } from "./wire-decoders.ts";
import type { ReplayLossyEvent } from "./types.ts";

export function parseReplayLossyEvent(value: unknown): ReplayLossyEvent | null {
  if (!isRecord(value)) return null;
  const droppedCount =
    typeof value.dropped_count === "number"
      ? value.dropped_count
      : typeof value.skipped === "number"
        ? value.skipped
        : null;
  if (
    droppedCount === null ||
    !Number.isSafeInteger(droppedCount) ||
    droppedCount < 0
  ) {
    return null;
  }
  const sessionId =
    typeof value.session_id === "string"
      ? value.session_id
      : typeof value.action === "string"
        ? ""
        : null;
  if (sessionId === null) return null;
  const cursor =
    value.last_durable_cursor === undefined
      ? undefined
      : parseUiCursor(value.last_durable_cursor);
  if (cursor === null) return null;
  return {
    session_id: sessionId,
    dropped_count: droppedCount,
    ...(cursor === undefined ? {} : { last_durable_cursor: cursor }),
  };
}

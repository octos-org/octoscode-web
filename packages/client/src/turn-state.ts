import { isRecord } from "./rpc.ts";
import type { TurnStateGetResult } from "./types.ts";
import { isTurnLifecycleState } from "./turn-state-values.ts";

export function parseTurnStateGetResult(
  value: unknown,
  fallbackTurnId?: string,
): TurnStateGetResult | null {
  if (
    !isRecord(value) ||
    typeof value.session_id !== "string" ||
    !value.session_id
  )
    return null;
  // v3-slim TurnStateSnapshot: { session_id, running, active_turn_id?, started_at?, ... }
  if (value.state === undefined && typeof value.running === "boolean") {
    const activeTurnId =
      typeof value.active_turn_id === "string" && value.active_turn_id
        ? value.active_turn_id
        : undefined;
    const turnId = fallbackTurnId || activeTurnId;
    if (!turnId) return null;
    const isThisTurnActive =
      value.running &&
      (!fallbackTurnId || !activeTurnId || activeTurnId === fallbackTurnId);
    return {
      session_id: value.session_id,
      turn_id: turnId,
      state: isThisTurnActive ? "active" : "completed",
      committed_seqs: [],
      ...(typeof value.started_at === "string"
        ? { started_at: value.started_at }
        : {}),
    };
  }
  if (
    typeof value.turn_id !== "string" ||
    !value.turn_id ||
    !isTurnLifecycleState(value.state)
  )
    return null;
  const optionalStrings = ["started_at", "completed_at", "thread_id"] as const;
  if (
    optionalStrings.some(
      (key) => value[key] !== undefined && typeof value[key] !== "string",
    )
  )
    return null;
  if (
    value.committed_seqs !== undefined &&
    (!Array.isArray(value.committed_seqs) ||
      value.committed_seqs.some((seq) => !Number.isSafeInteger(seq) || seq < 0))
  )
    return null;
  return {
    session_id: value.session_id,
    turn_id: value.turn_id,
    state: value.state,
    committed_seqs: (value.committed_seqs as number[] | undefined) ?? [],
    ...(typeof value.started_at === "string"
      ? { started_at: value.started_at }
      : {}),
    ...(value.completed_at_durable === true
      ? { completed_at_durable: true }
      : {}),
    ...(typeof value.completed_at === "string"
      ? { completed_at: value.completed_at }
      : {}),
    ...(typeof value.thread_id === "string"
      ? { thread_id: value.thread_id }
      : {}),
  };
}

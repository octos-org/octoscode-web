import { resolveComposerIntent } from "../composer/intent.ts";
import type { UiText } from "../preferences/ui-text.tsx";
import {
  STEERING_ACCEPTED,
  type RecoveryPrompt,
  type TimelineEntry,
} from "./entry-model.ts";

export function turnFailureReason(terminal: TimelineEntry) {
  if (terminal.latestTurnOutcome === "completed") return null;
  const code = terminal.terminalErrorCode;
  // Older Core puts the transport cause in the detail of a generic failure.
  const detail = code === "turn_failed" ? terminal.body : "";
  if (code === "orphaned_by_restart")
    return "The server restarted before this response finished.";
  if (
    code === "rate_limited" ||
    terminal.latestTurnOutcome === "rate_limited" ||
    /\bHTTP 429\b/i.test(detail)
  )
    return "The model provider is busy. You can continue this task when capacity returns.";
  if (code === "timeout" || /\b(?:timed out|timeout)\b/i.test(detail))
    return "The model request timed out.";
  if (
    code === "network" ||
    code === "connection_closed" ||
    /\b(?:connection (?:refused|reset|closed)|tcp connect error|dns error)\b/i.test(
      detail,
    )
  )
    return "The connection was lost before this response finished.";
  if (terminal.latestTurnOutcome === "interrupted") return null;
  return "This turn failed before it completed.";
}

export function failedTurnAction(
  terminal: TimelineEntry,
  entries: readonly TimelineEntry[],
  latest: boolean,
  t: UiText,
): { label: string; detail?: string; prompt: RecoveryPrompt } | null {
  const inputIndex = entries.findIndex(
    (entry) => entry.kind === "user" && entry.turnId === terminal.turnId,
  );
  const input = entries[inputIndex];
  if (!latest && !input?.body) return null;
  const restarted = terminal.terminalErrorCode === "orphaned_by_restart";
  const missingMedia = input?.media?.length && !input.submittedMedia;
  if (
    latest &&
    !restarted &&
    terminal.failedBeforeWork &&
    input?.body.trim() &&
    resolveComposerIntent(input.body).kind === "prompt" &&
    !missingMedia &&
    !entries
      .slice(inputIndex + 1)
      .some(
        (entry) =>
          (entry.turnId === terminal.turnId && entry !== terminal) ||
          entry.title === STEERING_ACCEPTED,
      )
  ) {
    return {
      label: "Retry this turn",
      prompt: { text: input.body, media: input.submittedMedia ?? [] },
    };
  }

  let text = latest
    ? t(
        "Continue the last request from the work already completed in this conversation.",
      )
    : t(
        "Continue this earlier request from the work already completed: {request}",
        { request: input!.body },
      );
  // After a restart Core may have persisted only the input. Carry the visible reply tail.
  if (restarted) {
    const partial = entries
      .findLast(
        (entry) =>
          entry.kind === "assistant" &&
          entry.turnId === terminal.turnId &&
          entry.body.trim(),
      )
      ?.body.trim();
    if (partial)
      text +=
        "\n\n" +
        t("End of the partial reply:") +
        "\n" +
        Array.from(partial).slice(-4000).join("");
  }
  return {
    label: "Continue from here",
    detail: missingMedia
      ? "The original attachment references are unavailable. Continue in this conversation."
      : "Retrying could repeat earlier work. Continue with the progress already made.",
    prompt: { text, media: [] },
  };
}

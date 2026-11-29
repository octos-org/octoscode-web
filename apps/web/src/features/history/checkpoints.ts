import type {
  HydratedMessage,
  SessionHydrateResult,
} from "@octos-org/octoscode-client/protocol";

import type { TimelineEntry } from "../timeline/entry-model.ts";

export type EditMessage = Pick<
  TimelineEntry,
  "id" | "turnId" | "messageId" | "body"
>;

export interface ConversationCheckpoint {
  editMessageKey?: string;
  key: string;
  checkpoint: number;
  preview: string;
  prefill: string;
  mediaCount: number;
  userMessageCount: number;
}

function userTurns(thread: SessionHydrateResult): HydratedMessage[][] {
  // Core resume_policy::drop_last_n_user_turns groups by distinct user-rooted
  // thread_id, not the number of user messages. Unthreaded messages survive.
  const groups = new Map<string, HydratedMessage[]>();
  for (const message of [...(thread.messages ?? [])].sort(
    (a, b) => a.seq - b.seq,
  )) {
    if (
      message.role.toLowerCase() !== "user" ||
      message.thread_id === undefined
    )
      continue;
    const group = groups.get(message.thread_id);
    if (group) group.push(message);
    else groups.set(message.thread_id, [message]);
  }
  return [...groups.values()];
}
function messageKey(message: HydratedMessage): string {
  return JSON.stringify([
    message.thread_id ?? "",
    message.message_id ?? message.client_message_id ?? "",
    message.seq,
    message.turn_id ?? "",
  ]);
}
function checkpointFor(
  messages: HydratedMessage[],
  index: number,
): ConversationCheckpoint {
  const root = messages[0]!;
  return {
    key: messageKey(root),
    checkpoint: index + 1,
    preview: root.content.replace(/\s+/g, " ").slice(0, 180),
    prefill: root.content,
    mediaCount: messages.reduce(
      (sum, message) => sum + message.media.length,
      0,
    ),
    userMessageCount: messages.length,
  };
}

export function conversationCheckpoints(
  thread: SessionHydrateResult,
): ConversationCheckpoint[] {
  return userTurns(thread).map(checkpointFor).reverse();
}

/** Match the tapped row inside its canonical user-rooted thread. Text alone
 * cannot distinguish two identical prompts from different turns. */
export function editableCheckpoint(
  thread: SessionHydrateResult,
  row: EditMessage,
): ConversationCheckpoint | null {
  const turns = userTurns(thread);
  const sourceThreads = new Set(
    thread.turns
      ?.filter((turn) => turn.turn_id === row.turnId)
      .map((turn) => turn.thread_id),
  );
  const matches = turns.flat().filter((message) => {
    if (message.content !== row.body) return false;
    if (row.messageId) return row.messageId === message.message_id;
    const stable =
      message.message_id ??
      message.client_message_id ??
      `${message.thread_id}:${message.seq}`;
    return (
      row.id === `hydrated:${stable}` ||
      Boolean(
        row.turnId &&
        (row.turnId === message.turn_id ||
          sourceThreads.has(message.thread_id)),
      )
    );
  });
  if (matches.length !== 1) return null;
  const message = matches[0]!;
  const index = turns.findIndex((group) => group.includes(message));
  return {
    ...checkpointFor(turns[index]!, index),
    editMessageKey: messageKey(message),
    prefill: message.content,
  };
}

/** Recompute from fresh canonical history; never apply a stale numerical index. */
export function resolveCheckpoint(
  thread: SessionHydrateResult,
  selected: ConversationCheckpoint,
): { numTurns: number; prefill: string } | null {
  const users = userTurns(thread);
  const index = users.findIndex(
    (group) => messageKey(group[0]!) === selected.key,
  );
  const original = users[index]?.find(
    (message) =>
      messageKey(message) === (selected.editMessageKey ?? selected.key),
  );
  if (!original || original.content !== selected.prefill) return null;
  return { numTurns: users.length - index, prefill: selected.prefill };
}

import type { TurnMedia } from "@octos-org/octoscode-client/protocol";

/**
 * N79: a message the user sent while Octos could not be reached, or one whose
 * delivery Octos could not confirm. It waits in this browser until the user
 * sends, edits or discards it; nothing sends it on its own.
 */
export interface HeldMessage {
  id: string;
  text: string;
  media?: TurnMedia[];
  heldAt: number;
  /** Octos may already have it: the user checks the conversation first. */
  uncertain?: boolean;
}

const DRAFTS = "octoscode-web.draft.v1:";
const HELD = "octoscode-web.held.v1:";
const MAX_PER_SESSION = 20;

/** Held messages share the drafts' server-and-user scope, under their own prefix. */
export function heldScope(draftScope: string): string {
  return HELD + draftScope.slice(DRAFTS.length);
}

export function loadHeldMessages(
  scope: string,
  sessionKey: string,
  storage: Storage = window.localStorage,
): HeldMessage[] {
  try {
    const value: unknown = JSON.parse(
      storage.getItem(scope + sessionKey) ?? "[]",
    );
    return Array.isArray(value) ? value.filter(isHeldMessage) : [];
  } catch {
    return [];
  }
}

/** False when this browser refused the write; the list then lives in memory only. */
export function saveHeldMessages(
  scope: string,
  sessionKey: string,
  messages: readonly HeldMessage[],
  storage: Storage = window.localStorage,
): boolean {
  try {
    const key = scope + sessionKey;
    if (!messages.length) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(messages.slice(-MAX_PER_SESSION)));
    return true;
  } catch {
    return false;
  }
}

/** Forget removes every held message of that server and user. */
export function clearHeldMessages(
  scope: string,
  storage: Storage = window.localStorage,
): void {
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith(scope)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // An unreadable store holds nothing to clear.
  }
}

function isHeldMessage(value: unknown): value is HeldMessage {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<HeldMessage>;
  return (
    typeof entry.id === "string" &&
    typeof entry.text === "string" &&
    typeof entry.heldAt === "number" &&
    (entry.media === undefined ||
      (Array.isArray(entry.media) &&
        entry.media.every(
          (item) =>
            typeof item?.path === "string" &&
            typeof item.mime === "string" &&
            typeof item.size_bytes === "number",
        )))
  );
}

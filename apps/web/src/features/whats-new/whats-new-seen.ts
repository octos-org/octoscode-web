/**
 * N74: whether this page points out What's new once.
 *
 * The notes are keyed by WHATS_NEW_RELEASE. A browser that used this app
 * before, and was not yet shown these notes, gets one hint beside Help. A
 * first visit records the notes as seen instead: everything is new then, and
 * onboarding explains it. The decision is read once, before the connect
 * screen writes this origin's storage, and the release is recorded as soon as
 * the hint could show, so a reload or a restart does not show it again.
 *
 * Only the release id is stored: a display preference, never session content
 * or credentials.
 */
export const WHATS_NEW_RELEASE = "1.0";
const KEY = "octoscode-web.whats-new.v1";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "key" | "length">;

export function whatsNewHintDue(
  stored: string | null,
  usedBefore: boolean,
  release = WHATS_NEW_RELEASE,
): boolean {
  return stored !== release && (stored !== null || usedBefore);
}

function localStore(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

let pending: boolean | undefined;

/** Call before the first render; later calls keep the first answer. */
export function noteWhatsNewAtStartup(storage = localStore()): void {
  if (pending !== undefined) return;
  try {
    let usedBefore = false;
    for (let index = 0; storage && index < storage.length; index++) {
      const key = storage.key(index);
      if (key !== KEY && key?.startsWith("octoscode-web")) usedBefore = true;
    }
    pending = whatsNewHintDue(storage?.getItem(KEY) ?? null, usedBefore);
  } catch {
    pending = false;
  }
}

/** The hint is due on this page: shown until opened, never on a later load. */
export function whatsNewHintPending(): boolean {
  return pending === true;
}

export function recordWhatsNewShown(storage = localStore()): void {
  try {
    if (storage?.getItem(KEY) !== WHATS_NEW_RELEASE)
      storage?.setItem(KEY, WHATS_NEW_RELEASE);
  } catch {
    // Storage refused: the hint may show again next time, nothing else.
  }
}

export function dismissWhatsNewHint(): void {
  pending = false;
}

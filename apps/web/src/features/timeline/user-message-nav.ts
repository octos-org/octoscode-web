export interface UserMessageTarget {
  id: string;
  itemIndex: number;
  preview: string;
}

export interface UserMessageNavState {
  total: number;
  /** 0-based index of the active user message, or -1 when there are none. */
  activeIndex: number;
  canPrevious: boolean;
  canNext: boolean;
}

/**
 * Resolve the current user-message index from a stable entry id. Falls back to
 * the latest user message (tail of the conversation) when no id is active or
 * when a branch switch replaced the previous id.
 */
export function resolveUserMessageIndex(
  targets: readonly UserMessageTarget[],
  activeId: string | null,
): number {
  if (targets.length === 0) return -1;
  if (activeId !== null) {
    const found = targets.findIndex((item) => item.id === activeId);
    if (found >= 0) return found;
  }
  return targets.length - 1;
}

export function userMessageNavState(
  targets: readonly UserMessageTarget[],
  activeId: string | null,
): UserMessageNavState {
  const total = targets.length;
  const activeIndex = resolveUserMessageIndex(targets, activeId);
  return {
    total,
    activeIndex,
    canPrevious: activeIndex > 0,
    canNext: activeIndex >= 0 && activeIndex < total - 1,
  };
}

/**
 * Step strictly within `[0, targets.length - 1]` without wrapping; returns null
 * when already at the requested boundary.
 */
export function stepUserMessageTarget(
  targets: readonly UserMessageTarget[],
  fromIndex: number,
  direction: "previous" | "next",
): UserMessageTarget | null {
  if (targets.length === 0) return null;
  const nextIndex = direction === "previous" ? fromIndex - 1 : fromIndex + 1;
  if (nextIndex < 0 || nextIndex >= targets.length) return null;
  return targets[nextIndex] ?? null;
}

/** Compact single-line preview for screen-reader live announcements. */
export function userMessageSnippet(body: string, maxChars = 60): string {
  const singleLine = body.replace(/\s+/g, " ").trim();
  if (singleLine.length <= maxChars) return singleLine;
  return `${singleLine.slice(0, maxChars - 1)}…`;
}

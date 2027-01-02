const PLACEHOLDER_TITLES = new Set([
  "",
  "new session",
  "new chat",
  "untitled",
  "新会话",
  "新对话",
]);

/** True when a server title is still an unset default placeholder. */
export function isPlaceholderSessionTitle(
  title: string | null | undefined,
): boolean {
  return PLACEHOLDER_TITLES.has((title ?? "").trim().toLowerCase());
}

/** Return the trimmed title when meaningful, or null for unset placeholders. */
export function meaningfulSessionTitle(
  title: string | null | undefined,
): string | null {
  const trimmed = title?.trim() ?? "";
  return isPlaceholderSessionTitle(trimmed) ? null : trimmed;
}

/** A Session without a server title reads as its first prompt's first line. */
export function sessionTitleFromPrompt(prompt: string): string {
  const firstLine = prompt.trim().split(/\r?\n/, 1)[0]!.trim();
  const characters = Array.from(firstLine);
  return characters.length > 48
    ? `${characters.slice(0, 48).join("").trimEnd()}…`
    : firstLine;
}

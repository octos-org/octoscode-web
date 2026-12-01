/**
 * The result file starts with the server's own front matter; people read the
 * body. Only a REAL block at position 0 — `---`, one or more `key:` lines, a
 * closing `---` — parses (CRLF tolerated). A body that itself opens with a
 * `---` line, or a block missing its closing marker, is never eaten.
 */
const FRONT_MATTER =
  /^---\r?\n((?:[A-Za-z][\w-]*:[^\n]*\r?\n)+)---(?:\r?\n|$)/u;

export interface ResultParts {
  /** The outcome the server recorded in the front matter, if it wrote one. */
  readonly outcome: string | null;
  readonly body: string | null;
}

export function resultParts(result: string | null): ResultParts {
  if (result === null) return { outcome: null, body: null };
  const match = FRONT_MATTER.exec(result);
  const outcome = match
    ? (/^outcome:\s*(\S+)\s*$/mu.exec(match[1]!)?.[1] ?? null)
    : null;
  const text = (match ? result.slice(match[0].length) : result).trim();
  return { outcome, body: text || null };
}

export function resultBody(result: string | null): string | null {
  return resultParts(result).body;
}

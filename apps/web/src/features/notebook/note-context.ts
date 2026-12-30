import { stripStudioPrefix } from "./studio-presets.ts";

export const NOTEBOOK_SYNTHESIS_CHAR_BUDGET = 12_000;
export const STUDIO_NOTE_CONTEXT_CHAR_BUDGET = 8_000;

export interface NoteContextInput {
  id?: string | undefined;
  title: string;
  markdown: string;
}

export interface AllocatedNoteSlice {
  id?: string | undefined;
  title: string;
  content: string;
  originalChars: number;
  keptChars: number;
  truncated: boolean;
}

export interface NoteContextAllocation {
  /** Clean combined display title for the selected notes. */
  title: string;
  /** Formatted Markdown sections ready to inject into a prompt. */
  combinedMarkdown: string;
  /** Per-note allocated slices in original selection order. */
  slices: readonly AllocatedNoteSlice[];
  totalChars: number;
  totalOriginalChars: number;
  truncatedCount: number;
}

export function cleanNoteHeading(raw: string): string {
  return stripStudioPrefix(raw)
    .replace(/[*_`#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function stripDuplicateLeadingHeading(markdown: string, title: string): string {
  const match = /^\s*#{1,3}\s+(.+?)\s*(?:\r?\n|$)/.exec(markdown);
  if (!match?.[1]) return markdown.trim();
  const heading = cleanNoteHeading(match[1]).toLowerCase();
  const normalizedTitle = title.trim().toLowerCase();
  if (
    heading &&
    normalizedTitle &&
    (heading === normalizedTitle ||
      normalizedTitle.startsWith(heading) ||
      heading.startsWith(normalizedTitle))
  ) {
    return markdown.slice(match[0].length).trim();
  }
  return markdown.trim();
}

function safeUtf16Slice(text: string, maxChars: number): string {
  if (maxChars <= 0) return "";
  if (text.length <= maxChars) return text;
  let end = maxChars;
  // Avoid splitting a UTF-16 surrogate pair
  const code = text.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) {
    end -= 1;
  }
  return text.slice(0, end);
}

function truncateAtBoundary(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const hard = safeUtf16Slice(text, maxChars);
  if (hard.length < 40) return hard.trimEnd();
  const floor = Math.floor(hard.length * 0.65);
  const paraIdx = hard.lastIndexOf("\n\n");
  if (paraIdx >= floor) return hard.slice(0, paraIdx).trimEnd();
  const lineIdx = hard.lastIndexOf("\n");
  if (lineIdx >= floor) return hard.slice(0, lineIdx).trimEnd();
  const punct = Math.max(
    hard.lastIndexOf("。"),
    hard.lastIndexOf("！"),
    hard.lastIndexOf("？"),
    hard.lastIndexOf(". "),
    hard.lastIndexOf("! "),
    hard.lastIndexOf("? "),
  );
  if (punct >= floor) return hard.slice(0, punct + 1).trimEnd();
  const spaceIdx = hard.lastIndexOf(" ");
  if (spaceIdx >= floor) return hard.slice(0, spaceIdx).trimEnd();
  return hard.trimEnd();
}

/**
 * Water-filling fair character-budget allocator for multi-note contexts.
 *
 * Unlike naive `combined.slice(0, budget)` (which lets a long first note starve
 * and drop all subsequent notes), shorter notes keep 100% of their text and
 * remaining budget is distributed evenly across longer notes with clean
 * paragraph/sentence boundary truncation.
 */
export function allocateNoteContext(
  notes: readonly NoteContextInput[],
  budgetChars: number,
  fallbackTitle = "Notes",
): NoteContextAllocation {
  const cleaned = notes
    .map((note, idx) => {
      const title = cleanNoteHeading(note.title) || `Note ${idx + 1}`;
      const body = stripDuplicateLeadingHeading(note.markdown, title);
      return {
        ...(note.id ? { id: note.id } : {}),
        title,
        body,
      };
    })
    .filter((note) => note.body.length > 0);

  if (cleaned.length === 0) {
    return {
      title: fallbackTitle,
      combinedMarkdown: "",
      slices: [],
      totalChars: 0,
      totalOriginalChars: 0,
      truncatedCount: 0,
    };
  }

  const count = cleaned.length;
  const primaryTitle =
    count === 1
      ? cleaned[0]!.title
      : `${cleaned[0]!.title} (+${count - 1})`;

  const headers = cleaned.map(
    (note, idx) => `## Note ${idx + 1}/${count}: ${note.title}\n`,
  );
  const separatorOverhead = (count - 1) * 2;
  const headerOverhead =
    headers.reduce((sum, h) => sum + h.length, 0) + separatorOverhead;
  const bodyBudget = Math.max(count * 80, budgetChars - headerOverhead);

  // Water-filling allocation: sort indices by body length ascending so shorter
  // notes take only what they need and surplus flows evenly to longer notes.
  const allocations = Array.from({ length: count }, () => 0);
  const byLength = cleaned
    .map((note, idx) => ({ idx, len: note.body.length }))
    .sort((a, b) => a.len - b.len);

  let remainingBudget = bodyBudget;
  for (let pos = 0; pos < byLength.length; pos += 1) {
    const item = byLength[pos]!;
    const remainingCount = byLength.length - pos;
    const fairShare = Math.floor(remainingBudget / remainingCount);
    const grant = Math.min(item.len, Math.max(1, fairShare));
    allocations[item.idx] = grant;
    remainingBudget = Math.max(0, remainingBudget - grant);
  }

  const slices: AllocatedNoteSlice[] = cleaned.map((note, idx) => {
    const limit = allocations[idx]!;
    const originalChars = note.body.length;
    if (originalChars <= limit) {
      return {
        ...(note.id ? { id: note.id } : {}),
        title: note.title,
        content: note.body,
        originalChars,
        keptChars: originalChars,
        truncated: false,
      };
    }
    const marker = `\n… [truncated: kept ~${limit} of ${originalChars} chars]`;
    const bodyLimit = Math.max(40, limit - marker.length);
    const cut = truncateAtBoundary(note.body, bodyLimit);
    const finalMarker = `\n… [truncated: kept ${cut.length} of ${originalChars} chars]`;
    return {
      ...(note.id ? { id: note.id } : {}),
      title: note.title,
      content: `${cut}${finalMarker}`,
      originalChars,
      keptChars: cut.length,
      truncated: true,
    };
  });

  const combinedMarkdown = slices
    .map((slice, idx) => `${headers[idx]}${slice.content}`)
    .join("\n\n");

  return {
    title: primaryTitle,
    combinedMarkdown,
    slices,
    totalChars: combinedMarkdown.length,
    totalOriginalChars: slices.reduce((sum, s) => sum + s.originalChars, 0),
    truncatedCount: slices.filter((s) => s.truncated).length,
  };
}

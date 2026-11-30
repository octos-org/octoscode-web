export interface MarkdownHeading {
  /** Stable DOM id scoped to the reply, unique across duplicate headings. */
  id: string;
  /** Visible heading text with inline Markdown punctuation stripped. */
  text: string;
  /** Heading level 1..6. */
  level: 1 | 2 | 3 | 4 | 5 | 6;
  /** Nesting depth relative to the shallowest heading in this reply (0..3). */
  depth: number;
}

/**
 * Minimum length when a reply has only two headings, so short two-line answers
 * stay uncluttered while genuine multi-section or long replies get a TOC.
 */
export const REPLY_TOC_MIN_CHARS_FOR_TWO_HEADINGS = 600;

export function shouldShowReplyToc(
  markdown: string,
  headings: readonly MarkdownHeading[],
): boolean {
  if (headings.length >= 3) return true;
  return (
    headings.length >= 2 &&
    markdown.length >= REPLY_TOC_MIN_CHARS_FOR_TWO_HEADINGS
  );
}

/** Deterministic, Unicode-safe anchor slug for a heading's visible text. */
export function slugifyHeading(text: string): string {
  const normalized = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 48);
  return normalized || "section";
}

export function createHeadingIdAllocator(
  scopeId: string,
): (text: string) => string {
  const safeScope = scopeId.replace(/[^a-zA-Z0-9_-]/g, "-") || "reply";
  const counts = new Map<string, number>();
  return (text: string) => {
    const slug = slugifyHeading(text);
    const seen = (counts.get(slug) ?? 0) + 1;
    counts.set(slug, seen);
    return seen === 1
      ? `md-h-${safeScope}-${slug}`
      : `md-h-${safeScope}-${slug}-${seen}`;
  };
}

/** Strip common inline Markdown syntax so TOC labels match rendered heading text. */
function plainHeadingText(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/;
const ATX_HEADING = /^ {0,3}(#{1,6})(?:[ \t]+|$)(.*)$/;
const SETEXT_UNDERLINE = /^ {0,3}(=+|-+)[ \t]*$/;

/**
 * Extract top-level CommonMark headings (ATX `#`..`######` and Setext `===`/`---`)
 * while strictly ignoring fenced code blocks, 4-space indented code blocks, and
 * blockquotes. Produces the same anchor ids as `rehypeHeadingIds`.
 */
export function extractMarkdownHeadings(
  markdown: string,
  scopeId: string,
): MarkdownHeading[] {
  const lines = markdown.split(/\r?\n/);
  const allocateId = createHeadingIdAllocator(scopeId);
  const rawHeadings: { level: 1 | 2 | 3 | 4 | 5 | 6; text: string }[] = [];

  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;
  let prevWasBlank = true;
  let paragraphLine: string | null = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (fenceChar) {
      const closeMatch = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
      if (
        closeMatch &&
        closeMatch[1]![0] === fenceChar &&
        closeMatch[1]!.length >= fenceLen
      ) {
        fenceChar = null;
        fenceLen = 0;
      }
      prevWasBlank = false;
      paragraphLine = null;
      continue;
    }

    const fenceMatch = FENCE_OPEN.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1]!;
      // Backtick info strings cannot contain backticks in CommonMark.
      if (
        marker[0] === "~" ||
        !line.slice(fenceMatch[0].length).includes("`")
      ) {
        fenceChar = marker[0] as "`" | "~";
        fenceLen = marker.length;
        prevWasBlank = false;
        paragraphLine = null;
        continue;
      }
    }

    if (/^[ \t]*$/.test(line)) {
      prevWasBlank = true;
      paragraphLine = null;
      continue;
    }

    // Indented code block (4 spaces or a tab after a blank line).
    if (prevWasBlank && (/^ {4}/.test(line) || line.startsWith("\t"))) {
      paragraphLine = null;
      continue;
    }

    // Setext heading underline for the immediately preceding paragraph line.
    if (paragraphLine !== null) {
      const setext = SETEXT_UNDERLINE.exec(line);
      if (setext) {
        const text = plainHeadingText(paragraphLine);
        if (text) {
          rawHeadings.push({
            level: setext[1]![0] === "=" ? 1 : 2,
            text,
          });
        }
        paragraphLine = null;
        prevWasBlank = false;
        continue;
      }
    }

    // Skip blockquotes and list/table/thematic lines from Setext candidacy.
    if (/^ {0,3}>/.test(line)) {
      paragraphLine = null;
      prevWasBlank = false;
      continue;
    }

    const atx = ATX_HEADING.exec(line);
    if (atx) {
      const level = atx[1]!.length as 1 | 2 | 3 | 4 | 5 | 6;
      // CommonMark closing `#` sequence must be preceded by space/tab.
      const cleaned = atx[2]!.replace(/(?:^|[ \t])#+[ \t]*$/, "").trim();
      const text = plainHeadingText(cleaned);
      if (text) rawHeadings.push({ level, text });
      paragraphLine = null;
      prevWasBlank = false;
      continue;
    }

    const isBlockStarter =
      /^ {0,3}(?:[-*+]|[0-9]{1,9}[.)])[ \t]+/.test(line) ||
      /^ {0,3}(?:[-*_][ \t]*){3,}$/.test(line) ||
      /^ {0,3}\|/.test(line);
    paragraphLine = isBlockStarter ? null : line.trim();
    prevWasBlank = false;
  }

  if (rawHeadings.length === 0) return [];
  const minLevel = Math.min(...rawHeadings.map((item) => item.level));
  return rawHeadings.map((item) => ({
    id: allocateId(item.text),
    text: item.text,
    level: item.level,
    depth: Math.min(3, item.level - minLevel),
  }));
}

interface HastNode {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function hastText(node: HastNode): string {
  if (node.type === "text") return node.value ?? "";
  if (!node.children) return "";
  return node.children.map(hastText).join("");
}

/**
 * Rehype plugin assigning deterministic ids and `tabIndex: -1` to top-level
 * h1..h6 elements using the exact same allocator as `extractMarkdownHeadings`.
 */
export function createRehypeHeadingIds(scopeId: string) {
  return function rehypeHeadingIds() {
    return (tree: HastNode) => {
      const allocateId = createHeadingIdAllocator(scopeId);
      for (const child of tree.children ?? []) {
        if (
          child.type === "element" &&
          child.tagName &&
          /^h[1-6]$/.test(child.tagName)
        ) {
          const text = hastText(child).replace(/\s+/g, " ").trim();
          if (!text) continue;
          const id = allocateId(text);
          child.properties = {
            ...child.properties,
            id,
            tabIndex: -1,
            "data-md-heading": "true",
          };
        }
      }
    };
  };
}

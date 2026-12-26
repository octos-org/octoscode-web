/**
 * Pure, bounded projection of a streaming reasoning block into calm,
 * kinetic visual signals:
 * - Humanized duration (`4m 24s` / `4 分 24 秒`) and compact count (`25.1K`)
 * - Two-line Thought Whisper pair (`previous` softly receding, `current` gliding in)
 * - Semantic milestone pills extracted from headings / numbered reasoning phases
 *
 * Imported only from the lazy Timeline chunk (+0 B to initial JS bundle).
 */

export interface ThoughtWhisperPair {
  readonly previous: string | null;
  readonly current: string | null;
}

export interface FormattedDuration {
  readonly key: "{seconds} s" | "{minutes}m {seconds}s";
  readonly params: Readonly<Record<string, number>>;
}

const TAIL_WINDOW_CHARS = 2800;
const HEAD_SCAN_CHARS = 4000;
const TAIL_SCAN_CHARS = 28000;

export function formatThinkingDuration(seconds: number): FormattedDuration {
  const safe = Math.max(0, Math.round(seconds));
  if (safe < 60) {
    return { key: "{seconds} s", params: { seconds: safe } };
  }
  return {
    key: "{minutes}m {seconds}s",
    params: {
      minutes: Math.floor(safe / 60),
      seconds: safe % 60,
    },
  };
}

export function formatCompactThoughtCount(count: number): string {
  if (count >= 100_000) return `${Math.round(count / 1_000)}K`;
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(Math.max(0, Math.round(count)));
}

function truncateClean(text: string, maxChars: number): string {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= maxChars) return compact;
  return `${compact.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

function cleanLine(text: string): string {
  return text
    .replace(/^[-*•\d.)、\s]+/, "")
    .replace(/[*_`#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isNoiseFragment(text: string): boolean {
  if (text.length < 8) return true;
  if (/^[{[][\s"'\w:,-]*$/.test(text)) return true;
  if (/^https?:\/\/\S+$/.test(text)) return true;
  return false;
}

/**
 * Extract the latest two distinct completed thought sentences or headings from
 * the tail of a streaming reasoning body. Skips code blocks, JSON fragments,
 * and incomplete trailing tokens so the live ticker glides without jitter.
 */
export function extractThoughtWhisperPair(body: string): ThoughtWhisperPair {
  const trimmed = body.trim();
  if (trimmed.length < 14) return { previous: null, current: null };

  const tail =
    trimmed.length > TAIL_WINDOW_CHARS
      ? trimmed.slice(-TAIL_WINDOW_CHARS)
      : trimmed;
  const prose = tail.replace(/```[\s\S]*?(?:```|$)/g, "\n").trim();
  if (!prose) return { previous: null, current: null };

  const candidates: string[] = [];
  const pushUnique = (raw: string) => {
    const cleaned = truncateClean(cleanLine(raw), 112);
    if (isNoiseFragment(cleaned)) return;
    if (candidates.at(-1) === cleaned) return;
    candidates.push(cleaned);
  };

  // Collect completed sentences and explicit markdown/bold headings in order.
  const lines = prose
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const heading =
      /^#{1,4}\s+(.{4,120})$/.exec(line) ??
      /^\*\*([^*]{4,100})\*\*[:：]?$/.exec(line);
    if (heading?.[1]) {
      pushUnique(heading[1]);
      continue;
    }
    const hasSentenceBoundary = /[。！？.!?]/.test(line);
    if (hasSentenceBoundary) {
      const parts = line
        .split(/(?<=[。！？.!?])(?:\s+|$)/)
        .map((part) => part.trim())
        .filter(Boolean);
      for (const part of parts) {
        if (/[。！？.!?]$/.test(part)) {
          pushUnique(part);
        }
      }
    } else if (i < lines.length - 1) {
      // Completed non-terminal line without punctuation (e.g. concise outline item).
      pushUnique(line);
    }
  }

  if (candidates.length === 0) {
    const fallback = lines.at(-2) ?? lines.at(-1);
    if (fallback) pushUnique(fallback);
  }

  const current = candidates.at(-1) ?? null;
  const previous = candidates.length >= 2 ? (candidates.at(-2) ?? null) : null;
  return { previous, current };
}

/**
 * Extract up to `maxCount` recent semantic milestones (headings, bold section
 * titles, or numbered phases) from a long reasoning stream so readers can see
 * macro progress at a glance.
 */
export function extractThoughtMilestones(
  body: string,
  maxCount = 4,
): readonly string[] {
  const trimmed = body.trim();
  if (trimmed.length < 40) return [];

  const sample =
    trimmed.length > HEAD_SCAN_CHARS + TAIL_SCAN_CHARS
      ? `${trimmed.slice(0, HEAD_SCAN_CHARS)}\n${trimmed.slice(-TAIL_SCAN_CHARS)}`
      : trimmed;
  const prose = sample.replace(/```[\s\S]*?(?:```|$)/g, "\n");
  const lines = prose.split("\n");

  const seen = new Set<string>();
  const milestones: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.length > 96) continue;
    const match =
      /^#{1,4}\s+(.{3,64})$/.exec(line) ??
      /^\*\*([^*]{3,56})\*\*[:：]?\s*$/.exec(line) ??
      /^(?:[一二三四五六七八九十]+[、.]|\d+[.)、])\s*\*{0,2}([^*。！？.!?\n]{3,44})\*{0,2}[:：]?\s*$/.exec(
        line,
      );
    const labelRaw = match?.[1];
    if (!labelRaw) continue;
    const label = truncateClean(
      labelRaw.replace(/[*_`#:：]+$/g, "").replace(/^[*_`#\s]+/, ""),
      24,
    );
    if (label.length < 3 || /^https?:\/\//i.test(label)) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    milestones.push(label);
  }

  return milestones.slice(-maxCount);
}

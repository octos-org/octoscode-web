import type {
  PodcastRecord,
  PodcastTurnInput,
} from "@octos-org/octospace-client/media-proxy";

export function episodePaletteIndex(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % 6;
}

/**
 * Strips raw Markdown punctuation (`**`, `` ` ``, `#`, `[badge]`) from saved
 * note/episode titles so podcast listings read like editorial episode titles.
 */
export function cleanEpisodeTitle(raw: string): string {
  const cleaned = raw
    .replace(/^\[[^\]]+\]\s*/, "")
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .replace(/`+/g, "")
    .replace(/^#+\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || raw.trim();
}

export function episodeLanguageTag(ep: PodcastRecord): "zh" | "en" {
  const sample = ep.turns.map((t) => t.text).join(" ") || ep.title;
  return /[\u4e00-\u9fff]/.test(sample) ? "zh" : "en";
}

export function formatDuration(sec: number | null | undefined): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "0:00";
  const total = Math.round(sec);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function formatEpisodeDate(epochSec: number, zh: boolean): string {
  if (!epochSec || !Number.isFinite(epochSec)) return "";
  const date = new Date(epochSec * 1000);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    const hh = String(date.getHours()).padStart(2, "0");
    const mm = String(date.getMinutes()).padStart(2, "0");
    return zh ? `今天 ${hh}:${mm}` : `Today ${hh}:${mm}`;
  }
  return zh
    ? `${date.getMonth() + 1}月${date.getDate()}日`
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function hostInitial(
  name: string | null | undefined,
  fallback: string,
): string {
  const clean = (name ?? "").trim();
  if (!clean) return fallback;
  return Array.from(clean)[0]!.toUpperCase();
}

export interface TimedTurn {
  turn: PodcastTurnInput;
  startSec: number;
  endSec: number;
}

/**
 * Estimates proportional start/end timestamps per turn for live transcript
 * highlighting and click-to-seek navigation.
 */
export function estimateTurnTimestamps(
  turns: readonly PodcastTurnInput[],
  totalDurationSec: number,
): TimedTurn[] {
  if (turns.length === 0) return [];
  const total = Math.max(totalDurationSec, turns.length * 3);
  const weights = turns.map((t) => {
    const cjk = (t.text.match(/[\u4e00-\u9fff]/g) ?? []).length;
    const words = t.text
      .replace(/[\u4e00-\u9fff]/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    return Math.max(4, cjk * 1.15 + words * 1.8);
  });
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = 0;
  return turns.map((turn, idx) => {
    const span = (weights[idx]! / sum) * total;
    const startSec = cursor;
    cursor += span;
    return {
      turn,
      startSec,
      endSec: idx === turns.length - 1 ? total : cursor,
    };
  });
}

export function formatTurnsToScript(
  turns: readonly PodcastTurnInput[],
): string {
  return turns
    .map((t, idx) => {
      const tag =
        (t.speaker ?? "").toLowerCase().includes("b") || idx % 2 === 1
          ? "Host B"
          : "Host A";
      return `${tag}: ${t.text}`;
    })
    .join("\n");
}

// N84: delivery versions of one path inside a Session, plus the client-side
// byte shelf that makes them comparable. Core keeps only the latest copy of
// a delivered path (`delivered_copy_path` is deterministic), so the bytes of
// an older version must be captured here when its delivery event arrives —
// before a later delivery overwrites it. Text-ish kinds only, bounded; other
// kinds compare by size and time, and a version whose bytes were never
// captured is reported as unavailable instead of diffed against a wrong copy.
import type { TimelineEntry } from "../timeline/entry-model.ts";
import { artifactKind } from "../artifact-preview/artifact-kind.ts";

export interface DeliveryVersion {
  /** Stable identity of this delivery event (timeline entry id). */
  key: string;
  path: string;
  turnId?: string | undefined;
  sizeBytes?: number | undefined;
  /** 1-based delivery order within the session. */
  index: number;
}

/**
 * Every delivery event for `path`, in timeline order (the session's real
 * delivery order). Repeated folds of the same entry dedupe by entry id.
 */
export function deliveryVersions(
  timeline: readonly TimelineEntry[],
  path: string,
): DeliveryVersion[] {
  const seen = new Set<string>();
  const out: DeliveryVersion[] = [];
  for (const entry of timeline) {
    if (entry.kind !== "assistant" || seen.has(entry.id)) continue;
    if (!entry.media?.includes(path)) continue;
    seen.add(entry.id);
    out.push({
      key: `${path}#${entry.id}`,
      path,
      turnId: entry.turnId,
      sizeBytes: entry.attachmentSizes?.[path],
      index: out.length + 1,
    });
  }
  return out;
}

/**
 * The same path's version list for every delivered path in the session.
 * Only paths delivered at least twice survive (one version compares nothing).
 */
export function deliveryVersionsByPath(
  timeline: readonly TimelineEntry[],
): Map<string, readonly DeliveryVersion[]> {
  const paths = new Set(
    timeline.flatMap((entry) =>
      entry.kind === "assistant" ? (entry.media ?? []) : [],
    ),
  );
  const map = new Map<string, readonly DeliveryVersion[]>();
  for (const path of paths) {
    const versions = deliveryVersions(timeline, path);
    if (versions.length > 1) map.set(path, versions);
  }
  return map;
}

/** Session-scoped byte shelf for text-ish delivered versions. */
export class DeliveryBytesCache {
  private readonly rows = new Map<string, string>();
  constructor(private readonly limit = 16) {}
  get(key: string): string | undefined {
    return this.rows.get(key);
  }
  set(key: string, bytes: string): void {
    this.rows.delete(key);
    this.rows.set(key, bytes);
    while (this.rows.size > this.limit) {
      const oldest = this.rows.keys().next().value;
      if (oldest === undefined) break;
      this.rows.delete(oldest);
    }
  }
}

export type CompareMode = "text" | "csv" | "meta";

/** Compare mode by extension: text/CSV diff, everything else metadata-only. */
export function compareModeFor(path: string): CompareMode {
  const kind = artifactKind(path);
  if (kind === "csv") return "csv";
  return ["markdown", "code", "text", "html", "svg"].includes(kind)
    ? "text"
    : "meta";
}

/** Byte shelf entry cap: text versions larger than this are not captured. */
export const DELIVERY_CAPTURE_BYTES = 512 * 1024;

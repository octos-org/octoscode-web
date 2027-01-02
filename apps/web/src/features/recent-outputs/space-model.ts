import type {
  PodcastRecord,
  VideoRecord,
} from "@octos-org/octospace-client/media-proxy";
import {
  artifactExtension,
  artifactKind,
} from "../artifact-preview/artifact-kind.ts";
import { isInternalScratchPath } from "../timeline/artifact-tools.ts";
import { workspaceRelativeArtifactPath } from "../timeline/session-file-read.ts";
import type {
  RecentOutputRecord,
  RecentOutputSession,
} from "./recent-outputs-model.ts";
import type { WorkspaceTreeEntry } from "@octos-org/octospace-client/session-files";

export const fileKinds = {
  research: "Research",
  document: "Documents",
  slides: "Slides",
  sheet: "Sheets",
  image: "Images",
  site: "Sites",
  media: "Audio & video",
  code: "Code",
  other: "Other",
} as const;
export type SpaceKind = keyof typeof fileKinds;
export type SpaceTab = "suggested" | "all" | "folders" | SpaceKind;

export interface SpaceFile extends RecentOutputRecord {
  origin: "delivery" | "workspace" | "podcast" | "video";
  modifiedAt: number | null;
  group: SpaceKind;
  path: string;
  support: boolean;
  mediaHandle?: string;
  mediaTitle?: string;
  mediaSummary?: string;
  durationSec?: number;
  mimeType?: string;
}

export interface SpaceFolder {
  session: RecentOutputSession;
  path: string;
}

export function rootKey(
  session: Pick<
    RecentOutputSession,
    "workspaceRoot" | "profileId" | "workMode"
  >,
) {
  return JSON.stringify([
    session.profileId,
    session.workMode,
    session.workspaceRoot,
  ]);
}

export function locationKey(file: SpaceFile) {
  return JSON.stringify([rootKey(file), parentFolder(file.path)]);
}

export function parentFolder(path: string): string {
  const end = path.lastIndexOf("/");
  return end < 0 ? "" : path.slice(0, end);
}

export function isVisibleEntry(
  entry: WorkspaceTreeEntry,
  root: string,
): boolean {
  if (
    entry.symlink ||
    entry.name.startsWith(".") ||
    entry.name.startsWith("~$")
  )
    return false;
  if (isInternalScratchPath(entry.path, root)) return false;
  return (
    entry.kind === "file" ||
    !["node_modules", "__pycache__", "target", "vendor"].includes(entry.name)
  );
}

export function fileGroup(path: string): SpaceKind {
  const ext = artifactExtension(path);
  if (["pptx", "ppt", "pptm", "ppsx", "odp", "key"].includes(ext))
    return "slides";
  if (["xlsx", "xls", "xlsm", "ods", "csv", "tsv", "numbers"].includes(ext))
    return "sheet";
  const kind = artifactKind(path);
  if (kind === "html") return "site";
  if (kind === "image" || kind === "svg") return "image";
  if (kind === "audio" || kind === "video") return "media";
  if (
    kind === "markdown" ||
    kind === "pdf" ||
    kind === "designcraft" ||
    kind === "text" ||
    ["doc", "docx", "odt", "rtf", "pages", "idml"].includes(ext)
  ) {
    return /(?:^|[\s/_.-])(?:research|reports?|analysis|studies)(?:[\s/_.-]|$)|调研|研究|报告|分析/i.test(
      path,
    )
      ? "research"
      : "document";
  }
  if (kind === "json" || kind === "yaml" || kind === "code") return "code";
  return "other";
}

function normalizeUnixMs(ts: number | undefined | null): number | null {
  if (!ts || !Number.isFinite(ts) || ts <= 0) return null;
  return ts < 1e12 ? ts * 1000 : ts;
}

export function podcastSpaceFile(
  record: PodcastRecord,
  profileId: string,
): SpaceFile {
  const cleanTitle =
    record.title.replace(/^\[[^\]]+\]\s*/, "").trim() || record.filename;
  const hosts = [record.host_a_label, record.host_b_label]
    .filter(Boolean)
    .join(" & ");
  const createdMs = normalizeUnixMs(record.created_at);
  return {
    id: `podcast:${record.id}`,
    reference: record.filename,
    path: record.filename,
    name: record.filename,
    group: "media",
    kind: "audio",
    origin: "podcast",
    support: false,
    sessionId: `podcast:${record.id}`,
    profileId: profileId || "local",
    workspaceRoot: "__studio__/podcast",
    workspaceLabel: "Podcast Studio",
    workMode: "chat",
    deliveredAtMs: createdMs,
    modifiedAt: createdMs,
    turnId: null,
    sizeBytes: record.size_bytes,
    mediaHandle: record.handle,
    mediaTitle: cleanTitle,
    mediaSummary: hosts
      ? `${hosts} · ${record.turn_count} turns`
      : `${record.turn_count} turns`,
    durationSec: record.duration_sec,
    mimeType: record.mime_type,
  };
}

export function videoSpaceFile(
  record: VideoRecord,
  profileId: string,
): SpaceFile {
  const cleanTitle = record.title.trim() || record.filename;
  const createdMs = normalizeUnixMs(record.created_at);
  return {
    id: `video:${record.id}`,
    reference: record.filename,
    path: record.filename,
    name: record.filename,
    group: "media",
    kind: "video",
    origin: "video",
    support: false,
    sessionId: `video:${record.id}`,
    profileId: profileId || "local",
    workspaceRoot: "__studio__/video",
    workspaceLabel: "Video Studio",
    workMode: "chat",
    deliveredAtMs: createdMs,
    modifiedAt: createdMs,
    turnId: null,
    sizeBytes: record.size_bytes,
    mediaHandle: record.handle,
    mediaTitle: cleanTitle,
    mediaSummary: record.prompt,
    durationSec: record.clip_s,
    mimeType: record.mime_type,
  };
}

export function workspaceFile(
  session: RecentOutputSession,
  entry: WorkspaceTreeEntry,
): SpaceFile {
  const { path, name } = entry;
  return {
    id: JSON.stringify([rootKey(session), path]),
    reference: path,
    path,
    name,
    group: fileGroup(path),
    kind: artifactKind(path),
    origin: "workspace",
    support: false,
    sessionId: session.sessionId,
    profileId: session.profileId,
    workspaceRoot: session.workspaceRoot,
    workspaceLabel: session.workspaceLabel,
    workMode: session.workMode,
    deliveredAtMs: null,
    modifiedAt: entry.modifiedAt ?? null,
    turnId: null,
    ...(entry.sizeBytes !== undefined ? { sizeBytes: entry.sizeBytes } : {}),
  };
}

/** Recompute from the full listing so source indexes on a later page also count. */
function classifySources(files: SpaceFile[]): SpaceFile[] {
  const indexes = new Set<string>();
  const reports = new Set<string>();
  const isReport = (file: SpaceFile) =>
    /^(?:report|报告)\.[^.]+$/i.test(file.name);
  for (const file of files) {
    if (file.name === "_search_results.md") indexes.add(locationKey(file));
    if (file.group === "research" && isReport(file))
      reports.add(locationKey(file));
  }
  return files.map((file) => {
    if (file.origin !== "workspace" || isReport(file)) return file;
    const folder = locationKey(file);
    const support =
      indexes.has(folder) ||
      /(?:^|\/)(?:sources?|references|assets|原始资料|素材)\//i.test(
        file.path,
      ) ||
      (reports.has(folder) &&
        (file.group === "research" ||
          (file.group === "site" && !/^index\.html?$/i.test(file.name))));
    return support ? { ...file, support } : file;
  });
}

/** Match a delivery to a physical file only inside the same profile and workspace. */
export function mergeSpaceFiles(
  deliveries: readonly RecentOutputRecord[],
  files: readonly SpaceFile[],
): SpaceFile[] {
  const physical = new Map(files.map((file) => [file.id, file]));
  const all = new Map(physical);
  for (const record of deliveries) {
    const path = workspaceRelativeArtifactPath(
      record.reference,
      record.workspaceRoot,
    );
    const key = path ? JSON.stringify([rootKey(record), path]) : record.id;
    const prev = all.get(key);
    const onDisk = physical.get(key);
    if (
      prev?.origin === "delivery" &&
      (prev.deliveredAtMs ?? 0) >= (record.deliveredAtMs ?? 0)
    )
      continue;
    all.set(key, {
      ...record,
      origin: "delivery",
      group: fileGroup(path ?? record.name),
      support: false,
      path: path ?? record.name,
      modifiedAt: onDisk?.modifiedAt ?? null,
      ...(onDisk?.sizeBytes !== undefined
        ? { sizeBytes: onDisk.sizeBytes }
        : {}),
    });
  }
  return classifySources([...all.values()]);
}

export function fileDate(file: SpaceFile): number | null {
  return file.modifiedAt ?? file.deliveredAtMs;
}

export function suggestedFile(file: SpaceFile): boolean {
  return (
    file.origin === "delivery" ||
    file.origin === "podcast" ||
    file.origin === "video" ||
    (!file.support && file.group !== "code" && file.group !== "other")
  );
}

export function spaceTitle(file: SpaceFile): string {
  if (file.mediaTitle) return file.mediaTitle;
  const parent = parentFolder(file.path).split("/").at(-1);
  const stem = file.name.replace(/\.[^.]+$/, "");
  if (
    parent &&
    /^(index|report|presentation|slides|summary|readme|报告|汇总)$/i.test(stem)
  )
    return parent;
  return stem || file.name;
}

export function matchesTerms(
  query: string,
  fields: readonly (string | undefined | null)[],
): boolean {
  const text = fields.join("\n").toLocaleLowerCase();
  return query
    .toLocaleLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

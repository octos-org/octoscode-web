/** Core's bounded, redacted v2 replay path; absent on older Core versions. */
export function structuredWritePath(toolName: string, value: unknown): string {
  return ["write_file", "edit_file"].includes(toolName)
    ? (validPath(value) ?? "")
    : "";
}

/** A file path explicitly written by a live tool; never inferred from result prose. */
export function writtenArtifactPath(
  toolName: string,
  argumentsJson: string,
): string {
  if (!["write_file", "edit_file"].includes(toolName)) return "";
  try {
    const parsed: unknown = JSON.parse(argumentsJson);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return "";
    const row = parsed as Record<string, unknown>;
    for (const key of ["path", "file_path", "filepath", "filePath", "file"]) {
      const value = validPath(row[key]);
      if (value) return value;
    }
  } catch {
    // Core's arguments_preview may be a key/value rendering or a truncated
    // large write body. Decode only the explicit field, never result prose.
    const field =
      /(?:^|[,{]\s*)"?(?:path|file_path|filepath|filePath|file)"?\s*:\s*("(?:\\.|[^"\\])*")/.exec(
        argumentsJson,
      );
    if (!field) return "";
    try {
      return validPath(JSON.parse(field[1]!)) ?? "";
    } catch {
      return "";
    }
  }
  return "";
}

function validPath(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    /\p{Cc}/u.test(value) ||
    value.length > 16_384
  ) {
    return null;
  }
  const normalized = value.replace(/\\/g, "/");
  return !normalized.split("/").includes("..") &&
    !normalized.startsWith("up/") &&
    !normalized.startsWith("pf/")
    ? normalized
    : null;
}

function stripPrivateTmp(path: string): string {
  return path.startsWith("/private/tmp/")
    ? path.slice("/private".length)
    : path;
}

/**
 * Internal agent scratch/state paths (`.octos/*`, `__pycache__/*`, workspace
 * `tmp/*`/`.tmp/*`, or out-of-workspace `/tmp/*`) that should not be surfaced
 * as user-facing preview/download cards or deliverables.
 */
export function isInternalScratchPath(
  path: string,
  workspaceRoot = "",
): boolean {
  const normalized = path.replace(/\\/g, "/").replace(/^(\.\/)+/, "");
  if (!normalized) return false;
  let relative = normalized;
  let insideWorkspace = false;
  if (workspaceRoot) {
    const normRoot = stripPrivateTmp(
      workspaceRoot.replace(/\\/g, "/").replace(/\/+$/, ""),
    );
    const normPath = stripPrivateTmp(normalized);
    if (normRoot && normPath.startsWith(`${normRoot}/`)) {
      relative = normPath.slice(normRoot.length + 1);
      insideWorkspace = true;
    }
  }
  const segments = relative.split("/").filter(Boolean);
  if (segments.length === 0) return false;
  if (segments.includes(".octos") || segments.includes("__pycache__")) {
    return true;
  }
  if (
    !relative.startsWith("/") &&
    (segments[0] === "tmp" || segments[0] === ".tmp")
  ) {
    return true;
  }
  if (
    !insideWorkspace &&
    (normalized.startsWith("/tmp/") || normalized.startsWith("/private/tmp/"))
  ) {
    return Boolean(workspaceRoot);
  }
  return false;
}

const DELIVERABLE_ARTIFACT_EXTENSIONS = new Set([
  "html",
  "htm",
  "md",
  "markdown",
  "pdf",
  "svg",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "csv",
  "pptx",
  "designcraft",
  "idml",
  "docx",
  "xlsx",
  "mp3",
  "wav",
  "m4a",
  "ogg",
  "mp4",
  "webm",
]);

function artifactFileExtension(path: string): string {
  const normalized = path.replace(/\\/g, "/");
  const slash = normalized.lastIndexOf("/");
  const base = slash >= 0 ? normalized.slice(slash + 1) : normalized;
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return "";
  return base.slice(dot + 1).toLowerCase();
}

/**
 * Whether a workspace file path written by a tool represents a user-facing
 * deliverable artifact (document, presentation, report, sheet, chart/image,
 * HTML page, or media) rather than an intermediate code/script file such as
 * `.py`, `.rs`, `.ts`, `.sh`, or `.json`. Mirrors `is_previewable_deliverable_ext`
 * in `octos-server`.
 */
export function isDeliverableArtifactPath(
  path: string,
  workspaceRoot = "",
): boolean {
  const trimmed = path.trim();
  if (!trimmed || isInternalScratchPath(trimmed, workspaceRoot)) return false;
  return DELIVERABLE_ARTIFACT_EXTENSIONS.has(artifactFileExtension(trimmed));
}

const PRIMARY_DELIVERABLE_EXTENSIONS = new Set([
  "pptx",
  "html",
  "htm",
  "pdf",
  "docx",
  "xlsx",
  "designcraft",
  "idml",
  "md",
  "markdown",
]);

const RASTER_IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif"]);

function isWorkDirPath(path: string): boolean {
  const normalized = path.replace(/\\/g, "/").replace(/^(\.\/)+/, "");
  return normalized.startsWith("work/") || normalized.includes("/work/");
}

/**
 * Filter a message's delivered media list for display: when a real primary
 * deliverable (e.g. `output/deck.pptx`) is present, suppress intermediate QA
 * contact sheets or rendered slide images living under `work/` (such as
 * `work/final-sheet.png`).
 */
export function filterVisibleAttachments(media: readonly string[]): string[] {
  const hasPrimary = media.some(
    (path) =>
      !isWorkDirPath(path) &&
      PRIMARY_DELIVERABLE_EXTENSIONS.has(artifactFileExtension(path)),
  );
  if (!hasPrimary) return [...media];
  return media.filter(
    (path) =>
      !(
        isWorkDirPath(path) &&
        RASTER_IMAGE_EXTENSIONS.has(artifactFileExtension(path))
      ),
  );
}

function autoPreviewPriority(path: string): number {
  const ext = artifactFileExtension(path);
  if (!ext) return 0;
  if (ext === "html" || ext === "htm" || ext === "pptx") return 5;
  if (ext === "md" || ext === "markdown" || ext === "docx" || ext === "xlsx")
    return 4;
  if (ext === "pdf" || ext === "svg") return 3;
  if (
    ext === "png" ||
    ext === "jpg" ||
    ext === "jpeg" ||
    ext === "webp" ||
    ext === "gif"
  ) {
    return 2;
  }
  if (
    ext === "csv" ||
    ext === "mp3" ||
    ext === "wav" ||
    ext === "m4a" ||
    ext === "ogg" ||
    ext === "mp4" ||
    ext === "webm"
  ) {
    return 1;
  }
  return 0;
}

function normalizeDeliverableForPanel(
  path: string,
  workspaceRoot: string,
): string {
  const normalized = path.replace(/\\/g, "/").replace(/^(\.\/)+/, "");
  if (!workspaceRoot) return normalized;
  const root = stripPrivateTmp(
    workspaceRoot.replace(/\\/g, "/").replace(/\/+$/, ""),
  );
  const candidate = stripPrivateTmp(normalized);
  if (root && candidate.startsWith(`${root}/`)) {
    return candidate.slice(root.length + 1);
  }
  return normalized;
}

/**
 * Pick the highest-priority previewable deliverable (`.html` > `.md` > `.pdf`/`.svg`
 * > images > `.csv`/media) produced in `turnId` for automatic rendering in the
 * side panel. While the turn runs, only an explicit file attachment is ready
 * to preview. A tool write can still be a draft. Ignores scratch paths, uploads
 * (`up/*`), and code files (`.rs`/`.ts`/`.py`).
 */
export function pickAutoPreviewDeliverable(
  entries: readonly {
    kind: string;
    turnId?: string | undefined;
    status?: string | undefined;
    media?: readonly string[] | undefined;
    deliveredPath?: string | undefined;
    artifactPath?: string | undefined;
  }[],
  turnId: string,
  workspaceRoot = "",
  phase: "running" | "finished" = "finished",
): string | null {
  let bestPath: string | null = null;
  let bestPriority = 0;
  const consider = (raw: string) => {
    const trimmed = raw.trim();
    if (
      !trimmed ||
      trimmed.startsWith("up/") ||
      trimmed.startsWith("pf/") ||
      isInternalScratchPath(trimmed, workspaceRoot)
    ) {
      return;
    }
    const rel = normalizeDeliverableForPanel(trimmed, workspaceRoot);
    const priority = autoPreviewPriority(rel);
    if (priority > 0 && priority >= bestPriority) {
      bestPriority = priority;
      bestPath = rel;
    }
  };
  for (const entry of entries) {
    if (entry.turnId !== turnId) continue;
    if (entry.kind === "system" && entry.deliveredPath) {
      consider(entry.deliveredPath);
    } else if (phase === "running") {
      continue;
    } else if (entry.kind === "assistant") {
      for (const path of entry.media ?? []) consider(path);
    } else if (
      entry.kind === "tool" &&
      entry.status === "complete" &&
      entry.artifactPath
    ) {
      consider(entry.artifactPath);
    }
  }
  return bestPath;
}

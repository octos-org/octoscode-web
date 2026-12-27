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

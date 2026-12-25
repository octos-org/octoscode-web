import { isProtocolUuid as isPreviewId } from "./protocol-id.ts";
export { isProtocolUuid as isPreviewId } from "./protocol-id.ts";
import { isRecord } from "./rpc.ts";
import type {
  DiffPreview,
  DiffPreviewFile,
  DiffPreviewGetResult,
  DiffPreviewHunk,
  DiffPreviewLine,
  PermissionNetworkPolicy,
  PermissionProfileListResult,
  PermissionProfileMode,
  PermissionProfileSelection,
  PermissionProfileSetResult,
  WorkspaceGitDiffMeta,
} from "./types.ts";

function slimPermissionToSelection(
  id: unknown,
): PermissionProfileSelection | null {
  switch (id) {
    case "read_only":
    case "read-only":
      return { mode: "read_only", network: "deny" };
    case "sandbox":
    case "workspace_write":
      return { mode: "workspace_write", network: "deny" };
    case "full":
    case "full_access":
    case "danger_full_access":
      return { mode: "danger_full_access", network: "allow" };
    default:
      return null;
  }
}

export function parsePermissionProfileListResult(
  value: unknown,
  fallbackSessionId?: string,
): PermissionProfileListResult | null {
  if (!isRecord(value)) return null;
  // v3-slim: { profiles: [{ id: "read_only" | "sandbox" | "full", label, description }] }
  if (
    value.current === undefined &&
    Array.isArray(value.profiles) &&
    value.profiles.every((p) => isRecord(p) && typeof p.id === "string")
  ) {
    const parsed = value.profiles
      .map((p) => slimPermissionToSelection((p as Record<string, unknown>).id))
      .filter((p): p is PermissionProfileSelection => p !== null);
    if (!parsed.length) return null;
    const current =
      slimPermissionToSelection(value.current_profile) ??
      parsed.find((p) => p.mode === "workspace_write") ??
      parsed[0]!;
    return {
      session_id:
        typeof value.session_id === "string"
          ? value.session_id
          : (fallbackSessionId ?? ""),
      current,
      profiles: parsed,
    };
  }
  if (typeof value.session_id !== "string") return null;
  const current = parsePermissionProfileSelection(value.current);
  const profiles = value.profiles ?? [];
  if (!current || !Array.isArray(profiles)) return null;
  const parsedProfiles = profiles.map(parsePermissionProfileSelection);
  if (parsedProfiles.some((profile) => profile === null)) return null;
  return {
    session_id: value.session_id,
    current,
    profiles: parsedProfiles as PermissionProfileSelection[],
  };
}

export function parsePermissionProfileSetResult(
  value: unknown,
  fallbackSessionId?: string,
): PermissionProfileSetResult | null {
  if (!isRecord(value)) return null;
  // v3-slim: { ok: true, profile: "read_only" | "sandbox" | "full" }
  if (value.applied === undefined && typeof value.ok === "boolean") {
    const current = slimPermissionToSelection(value.profile);
    if (!current) return null;
    return {
      session_id:
        typeof value.session_id === "string"
          ? value.session_id
          : (fallbackSessionId ?? ""),
      current,
      applied: value.ok,
    };
  }
  if (
    typeof value.session_id !== "string" ||
    typeof value.applied !== "boolean"
  ) {
    return null;
  }
  const current = parsePermissionProfileSelection(value.current);
  return current
    ? { session_id: value.session_id, current, applied: value.applied }
    : null;
}

function parseUnifiedDiffFiles(
  diffText: string,
  filesChanged: readonly string[],
): DiffPreviewFile[] {
  const files: DiffPreviewFile[] = [];
  const chunks = diffText.split(/^diff --git /m).filter((c) => c.trim());
  for (const chunk of chunks) {
    const lines = chunk.split(/\r?\n/);
    const header = lines[0] ?? "";
    const match = /^a\/(.+?)\s+b\/(.+)$/.exec(header);
    let path = match?.[2] ?? "";
    const oldPath = match?.[1];
    let status = "modified";
    const hunks: DiffPreviewHunk[] = [];
    let currentHunk: DiffPreviewHunk | null = null;
    let oldLine = 0;
    let newLine = 0;
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]!;
      if (line.startsWith("new file mode")) status = "added";
      else if (line.startsWith("deleted file mode")) status = "deleted";
      else if (line.startsWith("+++ b/")) path = line.slice(6);
      else if (line.startsWith("@@ ")) {
        const hm = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
        oldLine = hm ? Number(hm[1]) : 1;
        newLine = hm ? Number(hm[2]) : 1;
        currentHunk = { header: line, lines: [] };
        hunks.push(currentHunk);
      } else if (currentHunk) {
        if (line.startsWith("+")) {
          currentHunk.lines.push({
            kind: "added",
            content: line.slice(1),
            new_line: newLine++,
          });
        } else if (line.startsWith("-")) {
          currentHunk.lines.push({
            kind: "removed",
            content: line.slice(1),
            old_line: oldLine++,
          });
        } else if (line.startsWith(" ")) {
          currentHunk.lines.push({
            kind: "context",
            content: line.slice(1),
            old_line: oldLine++,
            new_line: newLine++,
          });
        }
      }
    }
    if (path) {
      files.push({
        path,
        status,
        ...(oldPath && oldPath !== path ? { old_path: oldPath } : {}),
        hunks,
      });
    }
  }
  const seen = new Set(files.map((f) => f.path));
  for (const p of filesChanged) {
    if (typeof p === "string" && p && !seen.has(p)) {
      files.push({ path: p, status: "modified", hunks: [] });
    }
  }
  return files;
}

export function parseDiffPreviewGetResult(
  value: unknown,
  fallbackSessionId?: string,
  fallbackPreviewId?: string,
): DiffPreviewGetResult | null {
  if (!isRecord(value)) return null;
  // v3-slim DiffResult: { diff: string, files_changed: string[] }
  if (
    value.preview === undefined &&
    typeof value.diff === "string" &&
    Array.isArray(value.files_changed)
  ) {
    const files = parseUnifiedDiffFiles(
      value.diff,
      value.files_changed.filter((f): f is string => typeof f === "string"),
    );
    return {
      status: "ready",
      source: "workspace",
      preview: {
        session_id: fallbackSessionId ?? "",
        preview_id: fallbackPreviewId ?? "00000000-0000-4000-8000-000000000000",
        files,
      },
      git: {
        branch: null,
        detached: false,
        staged_count: 0,
        unstaged_count: files.length,
        untracked_count: 0,
        truncated: false,
      },
    };
  }
  if (
    typeof value.status !== "string" ||
    !value.status ||
    typeof value.source !== "string" ||
    !value.source
  ) {
    return null;
  }
  const preview = parseDiffPreview(value.preview);
  if (!preview) return null;
  const git =
    value.git === undefined ? undefined : parseWorkspaceGitDiffMeta(value.git);
  if (value.git !== undefined && !git) return null;
  return {
    status: value.status,
    source: value.source,
    preview,
    ...(git ? { git } : {}),
  };
}

function parseWorkspaceGitDiffMeta(
  value: unknown,
): WorkspaceGitDiffMeta | null {
  if (
    !isRecord(value) ||
    (value.branch !== null && typeof value.branch !== "string") ||
    typeof value.detached !== "boolean" ||
    !isOptionalU32(value.staged_count) ||
    typeof value.staged_count !== "number" ||
    !isOptionalU32(value.unstaged_count) ||
    typeof value.unstaged_count !== "number" ||
    !isOptionalU32(value.untracked_count) ||
    typeof value.untracked_count !== "number" ||
    typeof value.truncated !== "boolean"
  ) {
    return null;
  }
  return {
    branch: value.branch,
    detached: value.detached,
    staged_count: value.staged_count,
    unstaged_count: value.unstaged_count,
    untracked_count: value.untracked_count,
    truncated: value.truncated,
  };
}

function parsePermissionProfileSelection(
  value: unknown,
): PermissionProfileSelection | null {
  if (!isRecord(value)) return null;
  const mode = normalizePermissionMode(value.mode);
  const network = normalizeNetworkPolicy(value.network);
  return mode && network ? { mode, network } : null;
}

function normalizePermissionMode(value: unknown): PermissionProfileMode | null {
  switch (value) {
    case "read_only":
    case "read-only":
      return "read_only";
    case "workspace_write":
    case "workspace-write":
      return "workspace_write";
    case "danger_full_access":
    case "danger-full-access":
      return "danger_full_access";
    default:
      return null;
  }
}

function normalizeNetworkPolicy(
  value: unknown,
): PermissionNetworkPolicy | null {
  return value === "allow" || value === "deny" ? value : null;
}

function parseDiffPreview(value: unknown): DiffPreview | null {
  if (
    !isRecord(value) ||
    typeof value.session_id !== "string" ||
    !isPreviewId(value.preview_id) ||
    (value.title !== undefined && typeof value.title !== "string")
  ) {
    return null;
  }
  const files = value.files ?? [];
  if (!Array.isArray(files)) return null;
  const parsedFiles = files.map(parseDiffFile);
  if (parsedFiles.some((file) => file === null)) return null;
  return {
    session_id: value.session_id,
    preview_id: value.preview_id,
    ...(typeof value.title === "string" ? { title: value.title } : {}),
    files: parsedFiles as DiffPreviewFile[],
  };
}

function parseDiffFile(value: unknown): DiffPreviewFile | null {
  if (
    !isRecord(value) ||
    typeof value.path !== "string" ||
    typeof value.status !== "string" ||
    !value.status ||
    (value.old_path !== undefined && typeof value.old_path !== "string")
  ) {
    return null;
  }
  const hunks = value.hunks ?? [];
  if (!Array.isArray(hunks)) return null;
  const parsedHunks = hunks.map(parseDiffHunk);
  if (parsedHunks.some((hunk) => hunk === null)) return null;
  return {
    path: value.path,
    status: value.status,
    ...(typeof value.old_path === "string" ? { old_path: value.old_path } : {}),
    hunks: parsedHunks as DiffPreviewHunk[],
  };
}

function parseDiffHunk(value: unknown): DiffPreviewHunk | null {
  if (!isRecord(value) || typeof value.header !== "string") return null;
  const lines = value.lines ?? [];
  if (!Array.isArray(lines)) return null;
  const parsedLines = lines.map(parseDiffLine);
  if (parsedLines.some((line) => line === null)) return null;
  return { header: value.header, lines: parsedLines as DiffPreviewLine[] };
}

function parseDiffLine(value: unknown): DiffPreviewLine | null {
  if (
    !isRecord(value) ||
    typeof value.kind !== "string" ||
    !value.kind ||
    typeof value.content !== "string" ||
    !isOptionalU32(value.old_line) ||
    !isOptionalU32(value.new_line)
  ) {
    return null;
  }
  return {
    kind: value.kind,
    content: value.content,
    ...(typeof value.old_line === "number" ? { old_line: value.old_line } : {}),
    ...(typeof value.new_line === "number" ? { new_line: value.new_line } : {}),
  };
}

function isOptionalU32(value: unknown): boolean {
  return (
    value === undefined ||
    (typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 0 &&
      value <= 4_294_967_295)
  );
}

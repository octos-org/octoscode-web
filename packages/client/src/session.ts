import { isRecord } from "./rpc.ts";
import type {
  SessionFileReadResult,
  SessionOpened,
  SessionOpenResult,
} from "./types.ts";
import { parseUiProtocolCapabilities } from "./workspace.ts";
import { isNonEmptyString, parseUiCursor } from "./wire-decoders.ts";

export function parseSessionOpenResult(
  value: unknown,
  fallbackCapabilities?: import("./types.ts").UiProtocolCapabilities,
): SessionOpenResult | null {
  if (!isRecord(value)) return null;
  // v3-slim SessionOpenResult: { session: SessionSummary, created: boolean }
  if (value.opened === undefined && isRecord(value.session)) {
    const s = value.session;
    if (!isNonEmptyString(s.session_id)) return null;
    const opened: SessionOpened = {
      session_id: s.session_id,
      ...(isNonEmptyString(s.profile_id)
        ? { active_profile_id: s.profile_id }
        : {}),
      ...(typeof s.workspace_root === "string"
        ? { workspace_root: s.workspace_root }
        : {}),
      ...(isNonEmptyString(s.model) ? { model: s.model } : {}),
      ...(typeof s.effort === "string" ? { reasoning_effort: s.effort } : {}),
      ...(s.seat === "editor" || s.seat === "reviewer" ? { seat: s.seat } : {}),
      ...(fallbackCapabilities ? { capabilities: fallbackCapabilities } : {}),
      work_mode:
        s.work_mode === "chat" || s.work_mode === "notebook"
          ? s.work_mode
          : "code",
    };
    return { opened };
  }
  const opened = parseSessionOpened(value.opened);
  if (!opened) return null;
  const sessionRef = isNonEmptyString(value.session_ref)
    ? value.session_ref
    : opened.session_ref;
  return {
    opened:
      sessionRef && opened.session_ref !== sessionRef
        ? { ...opened, session_ref: sessionRef }
        : opened,
    ...(sessionRef ? { session_ref: sessionRef } : {}),
  };
}

function parseSessionOpened(value: unknown): SessionOpened | null {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value.session_id) ||
    (value.session_ref !== undefined && !isNonEmptyString(value.session_ref)) ||
    (value.active_profile_id !== undefined &&
      !isNonEmptyString(value.active_profile_id)) ||
    (value.workspace_root !== undefined &&
      typeof value.workspace_root !== "string") ||
    (value.reasoning_effort !== undefined &&
      value.reasoning_effort !== null &&
      typeof value.reasoning_effort !== "string")
  ) {
    return null;
  }
  const cursor =
    value.cursor === undefined ? undefined : parseUiCursor(value.cursor);
  const capabilities =
    value.capabilities === undefined
      ? undefined
      : parseUiProtocolCapabilities(value.capabilities);
  if (cursor === null || capabilities === null) return null;
  return {
    session_id: value.session_id,
    ...(typeof value.session_ref === "string"
      ? { session_ref: value.session_ref }
      : {}),
    ...(typeof value.active_profile_id === "string"
      ? { active_profile_id: value.active_profile_id }
      : {}),
    ...(cursor ? { cursor } : {}),
    ...(capabilities ? { capabilities } : {}),
    ...(typeof value.workspace_root === "string"
      ? { workspace_root: value.workspace_root }
      : {}),
    ...(value.panes === undefined ? {} : { panes: value.panes }),
    ...(value.reasoning_effort === undefined
      ? {}
      : { reasoning_effort: value.reasoning_effort }),
    ...(value.work_mode === "chat" ||
    value.work_mode === "code" ||
    value.work_mode === "notebook"
      ? { work_mode: value.work_mode }
      : {}),
    ...(value.seat === "editor" || value.seat === "reviewer"
      ? { seat: value.seat }
      : {}),
  };
}

/** The Git snapshot can describe another admitted directory. Only label the open workspace. */
export function branchAtSessionOpen(
  panes: unknown,
  workspaceRoot: string,
): string | null {
  if (!isRecord(panes) || !isRecord(panes.git)) return null;
  const { repo_root, branch } = panes.git;
  return workspaceRoot &&
    repo_root === workspaceRoot &&
    isNonEmptyString(branch)
    ? branch
    : null;
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function parseSessionFileReadResult(
  value: unknown,
  fallbackSessionId?: string,
): SessionFileReadResult | null {
  if (!isRecord(value)) return null;
  // v3-slim SessionFilesReadResult: { path, content, truncated, size_bytes }
  if (
    value.encoding === undefined &&
    typeof value.content === "string" &&
    isNonEmptyString(value.path) &&
    typeof value.size_bytes === "number" &&
    Number.isSafeInteger(value.size_bytes) &&
    value.size_bytes >= 0
  ) {
    return {
      session_id: isNonEmptyString(value.session_id)
        ? value.session_id
        : (fallbackSessionId ?? ""),
      path: value.path,
      size_bytes: value.size_bytes,
      offset: 0,
      eof: value.truncated !== true,
      mime_type: "text/plain; charset=utf-8",
      encoding: "base64",
      content_base64: encodeUtf8Base64(value.content),
    };
  }
  if (
    !isNonEmptyString(value.session_id) ||
    !isNonEmptyString(value.path) ||
    typeof value.size_bytes !== "number" ||
    !Number.isSafeInteger(value.size_bytes) ||
    value.size_bytes < 0 ||
    typeof value.offset !== "number" ||
    !Number.isSafeInteger(value.offset) ||
    value.offset < 0 ||
    typeof value.eof !== "boolean" ||
    !isNonEmptyString(value.mime_type) ||
    value.encoding !== "base64" ||
    typeof value.content_base64 !== "string"
  ) {
    return null;
  }
  return {
    session_id: value.session_id,
    path: value.path,
    size_bytes: value.size_bytes,
    offset: value.offset,
    eof: value.eof,
    mime_type: value.mime_type,
    encoding: "base64",
    content_base64: value.content_base64,
  };
}

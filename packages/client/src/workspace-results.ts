import { isRecord } from "./rpc.ts";
import {
  isNonEmptyString,
  isNonNegativeInteger,
  optionalString,
} from "./wire-decoders.ts";
import type {
  LaunchResolveResult,
  SessionDeleteResult,
  ChatCreateResult,
  SessionFileInfo,
  SessionFilesListResult,
  SessionListEntry,
  SessionListResult,
  SessionTitleSetResult,
} from "./types.ts";
const LAUNCH_DECISIONS = new Set([
  "resume",
  "activate",
  "cross_profile",
  "no_profile",
]);
const MAX_LAUNCH_PROFILE_ID_LENGTH = 64;
const MAX_LAUNCH_EXISTING_PROFILES = 256;

export function parseLaunchResolveResult(
  value: unknown,
): LaunchResolveResult | null {
  if (
    !isRecord(value) ||
    typeof value.decision !== "string" ||
    !LAUNCH_DECISIONS.has(value.decision) ||
    (value.resolved_profile !== undefined &&
      !isBoundedLaunchProfileId(value.resolved_profile)) ||
    (value.existing_profiles !== undefined &&
      (!Array.isArray(value.existing_profiles) ||
        value.existing_profiles.length > MAX_LAUNCH_EXISTING_PROFILES ||
        !value.existing_profiles.every(isBoundedLaunchProfileId)))
  ) {
    return null;
  }
  const existingProfiles = value.existing_profiles ?? [];
  const resolvedProfile = value.resolved_profile;
  const singleProfileDecision =
    value.decision === "resume" || value.decision === "activate";
  if (
    (value.decision === "no_profile" &&
      (resolvedProfile !== undefined || existingProfiles.length !== 0)) ||
    (singleProfileDecision &&
      (!isBoundedLaunchProfileId(resolvedProfile) ||
        existingProfiles.length !== 0)) ||
    (value.decision === "cross_profile" &&
      (!isBoundedLaunchProfileId(resolvedProfile) ||
        existingProfiles.length === 0 ||
        new Set(existingProfiles).size !== existingProfiles.length ||
        existingProfiles.includes(resolvedProfile)))
  ) {
    return null;
  }
  return {
    decision: value.decision as LaunchResolveResult["decision"],
    ...optionalString(value.resolved_profile, "resolved_profile"),
    existing_profiles: existingProfiles,
  };
}

function isBoundedLaunchProfileId(value: unknown): value is string {
  return (
    isNonEmptyString(value) && value.length <= MAX_LAUNCH_PROFILE_ID_LENGTH
  );
}

export function parseSessionListResult(
  value: unknown,
): SessionListResult | null {
  if (!isRecord(value) || !Array.isArray(value.sessions)) return null;
  const scoped =
    value.work_mode !== "chat" &&
    isNonEmptyString(value.workspace_root) &&
    isNonEmptyString(value.profile_id);
  const sessions = value.sessions.map((row) => parseSessionEntry(row, scoped));
  if (sessions.some((entry) => entry === null)) return null;
  // The scope attestation counts only when complete; half of one (or a
  // malformed one) attests nothing, so the listing reads as unscoped.
  if (value.work_mode === "chat" && isNonEmptyString(value.profile_id))
    return {
      sessions: sessions as SessionListEntry[],
      work_mode: "chat",
      profile_id: value.profile_id,
    };
  return isNonEmptyString(value.workspace_root) &&
    isNonEmptyString(value.profile_id)
    ? {
        sessions: sessions as SessionListEntry[],
        workspace_root: value.workspace_root,
        ...(value.fork_origins_complete === true
          ? { fork_origins_complete: true as const }
          : {}),
        profile_id: value.profile_id,
      }
    : { sessions: sessions as SessionListEntry[] };
}

/** Only the chat asked for, in a folder of its own, is a created chat. */
export function parseChatCreateResult(value: unknown): ChatCreateResult | null {
  return isRecord(value) &&
    isNonEmptyString(value.session_id) &&
    isNonEmptyString(value.profile_id) &&
    isNonEmptyString(value.workspace_root) &&
    value.work_mode === "chat"
    ? {
        session_id: value.session_id,
        profile_id: value.profile_id,
        workspace_root: value.workspace_root,
        work_mode: "chat",
      }
    : null;
}

export function parseSessionDeleteResult(
  value: unknown,
): SessionDeleteResult | null {
  return isRecord(value) ? {} : null;
}

export function parseSessionTitleSetResult(
  value: unknown,
): SessionTitleSetResult | null {
  return isRecord(value) &&
    isNonEmptyString(value.session_id) &&
    isNonEmptyString(value.title)
    ? { session_id: value.session_id, title: value.title }
    : null;
}

export function parseSessionFilesListResult(
  value: unknown,
): SessionFilesListResult | null {
  if (!isRecord(value)) return null;
  const raw = Array.isArray(value.files)
    ? value.files
    : Array.isArray(value.entries)
      ? value.entries
      : null;
  if (!raw) return null;
  const files = raw.map(parseSessionFile);
  return files.some((file) => file === null)
    ? null
    : { files: files as SessionFileInfo[] };
}

function parseSessionEntry(
  value: unknown,
  scoped: boolean,
): SessionListEntry | null {
  if (!isRecord(value)) return null;
  const id = isNonEmptyString(value.id)
    ? value.id
    : isNonEmptyString(value.session_id)
      ? value.session_id
      : null;
  if (
    !id ||
    !isNonNegativeInteger(value.message_count) ||
    !optionalStringsValid(value, ["title", "updated_at", "last_prompt"]) ||
    (value.active_turn !== undefined && typeof value.active_turn !== "boolean")
  ) {
    return null;
  }
  const origin = scoped ? value.fork_origin : undefined;
  const fork =
    isRecord(origin) &&
    isNonEmptyString(origin.parent_session_id) &&
    origin.parent_session_id !== id &&
    isNonNegativeInteger(origin.copied_messages) &&
    (origin.after_turn === undefined || isNonNegativeInteger(origin.after_turn))
      ? {
          parent_session_id: origin.parent_session_id,
          copied_messages: origin.copied_messages,
          ...(origin.after_turn === undefined
            ? {}
            : { after_turn: origin.after_turn }),
        }
      : null;
  return {
    id,
    ...(fork ? { fork_origin: fork } : {}),
    message_count: value.message_count,
    ...(isNonEmptyString(value.profile_id)
      ? { profile_id: value.profile_id }
      : {}),
    ...optionalString(value.title, "title"),
    ...optionalString(value.updated_at, "updated_at"),
    ...optionalString(value.last_prompt, "last_prompt"),
    // Carried through only when the server actually said so: an older server
    // omits it, and omission must stay distinguishable from "idle".
    ...(typeof value.active_turn === "boolean"
      ? { active_turn: value.active_turn }
      : {}),
    // An unknown mode is dropped: absent reads as Code (two-modes T-A).
    ...(value.work_mode === "chat" || value.work_mode === "code"
      ? { work_mode: value.work_mode }
      : {}),
    ...(isNonEmptyString(value.workspace_root)
      ? { workspace_root: value.workspace_root }
      : {}),
  };
}

function parseSessionFile(value: unknown): SessionFileInfo | null {
  if (!isRecord(value) || !isNonEmptyString(value.path)) return null;
  const filename = isNonEmptyString(value.filename)
    ? value.filename
    : isNonEmptyString(value.name)
      ? value.name
      : null;
  if (!filename) return null;
  const sizeBytes = isNonNegativeInteger(value.size_bytes)
    ? value.size_bytes
    : 0;
  const modifiedAt =
    typeof value.modified_at === "string" ? value.modified_at : "";
  return {
    filename,
    path: value.path,
    size_bytes: sizeBytes,
    modified_at: modifiedAt,
  };
}

function optionalStringsValid(
  value: Record<string, unknown>,
  keys: readonly string[],
): boolean {
  return keys.every(
    (key) => value[key] === undefined || typeof value[key] === "string",
  );
}

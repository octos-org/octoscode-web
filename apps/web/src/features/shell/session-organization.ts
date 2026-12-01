import { normalizeWorkspacePath } from "../templates/my-templates.ts";

/**
 * N91: Browser-local session pins and tags, scoped by server origin + user +
 * workspace (matching N78 "My templates"). Nothing here is uploaded to Core or
 * alters Core session permissions/content. Versioned schema is reserved for
 * N94 preference export/import.
 */

export const SESSION_ORGANIZATION_PREFIX =
  "octoscode-web.session-organization.v1:";
export const SESSION_ORGANIZATION_SCHEMA =
  "octoscode.web.session-organization.v1" as const;
export const SESSION_ORGANIZATION_VERSION = 1 as const;
export const CHAT_ORGANIZATION_WORKSPACE = "__chat__";

export const MAX_PINS_PER_WORKSPACE = 200;
export const MAX_TAGGED_SESSIONS_PER_WORKSPACE = 500;
export const MAX_TAGS_PER_SESSION = 8;
export const MAX_TAG_LENGTH = 32;

export interface SessionOrganizationV1 {
  readonly schema: typeof SESSION_ORGANIZATION_SCHEMA;
  readonly version: typeof SESSION_ORGANIZATION_VERSION;
  readonly pinned: readonly string[];
  readonly tags: Readonly<Record<string, readonly string[]>>;
}

export interface SessionOrganizationExportEntry {
  readonly workspace: string;
  readonly data: SessionOrganizationV1;
}

export type SessionOrganizationStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem" | "key" | "length"
>;

const EMPTY_ORGANIZATION: SessionOrganizationV1 = Object.freeze({
  schema: SESSION_ORGANIZATION_SCHEMA,
  version: SESSION_ORGANIZATION_VERSION,
  pinned: Object.freeze([]),
  tags: Object.freeze({}),
});

function serverOrigin(endpoint: string): string {
  const url = new URL(endpoint);
  if (url.protocol === "ws:") url.protocol = "http:";
  if (url.protocol === "wss:") url.protocol = "https:";
  return url.origin;
}

/** Shared prefix for every workspace shelf of one user on one server (Forget & N94). */
export function sessionOrganizationUserPrefix(
  endpoint: string,
  principal: string,
): string {
  return `${SESSION_ORGANIZATION_PREFIX}${JSON.stringify([serverOrigin(endpoint), principal])}`;
}

export function sessionOrganizationScope(
  endpoint: string,
  principal: string,
  workspace: string,
): string {
  const normalized =
    workspace === CHAT_ORGANIZATION_WORKSPACE
      ? CHAT_ORGANIZATION_WORKSPACE
      : normalizeWorkspacePath(workspace);
  return `${sessionOrganizationUserPrefix(endpoint, principal)}${JSON.stringify(normalized)}`;
}

/** Stable per-session key inside a workspace shelf (isolates profiles & branches). */
export function sessionEntryKey(profileId: string, sessionId: string): string {
  return JSON.stringify([profileId, sessionId]);
}

export function normalizeTagLabel(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, MAX_TAG_LENGTH);
}

function normalizeTagList(values: readonly string[]): readonly string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const label = normalizeTagLabel(value);
    if (!label) continue;
    const folded = label.toLocaleLowerCase();
    if (seen.has(folded)) continue;
    seen.add(folded);
    result.push(label);
    if (result.length >= MAX_TAGS_PER_SESSION) break;
  }
  return Object.freeze(result);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

/**
 * Strict versioned parser for localStorage and future N94 import validation.
 * Rejects unknown keys (including tokens, credentials, or transcripts).
 */
export function parseSessionOrganization(
  raw: string | null,
): SessionOrganizationV1 | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed)) return null;
  if (
    Object.keys(parsed).some(
      (key) => !["schema", "version", "pinned", "tags"].includes(key),
    )
  )
    return null;
  if (
    parsed.schema !== SESSION_ORGANIZATION_SCHEMA ||
    parsed.version !== SESSION_ORGANIZATION_VERSION ||
    !Array.isArray(parsed.pinned) ||
    !isPlainRecord(parsed.tags)
  )
    return null;

  const pinned: string[] = [];
  const seenPins = new Set<string>();
  for (const item of parsed.pinned) {
    if (typeof item !== "string" || !item || seenPins.has(item)) continue;
    seenPins.add(item);
    pinned.push(item);
    if (pinned.length >= MAX_PINS_PER_WORKSPACE) break;
  }

  const tags: Record<string, readonly string[]> = {};
  let taggedCount = 0;
  for (const [entryKey, rawTags] of Object.entries(parsed.tags)) {
    if (!entryKey || !Array.isArray(rawTags)) return null;
    if (rawTags.some((tag) => typeof tag !== "string")) return null;
    const cleaned = normalizeTagList(rawTags);
    if (cleaned.length === 0) continue;
    tags[entryKey] = cleaned;
    taggedCount += 1;
    if (taggedCount >= MAX_TAGGED_SESSIONS_PER_WORKSPACE) break;
  }

  return Object.freeze({
    schema: SESSION_ORGANIZATION_SCHEMA,
    version: SESSION_ORGANIZATION_VERSION,
    pinned: Object.freeze(pinned),
    tags: Object.freeze(tags),
  });
}

function defaultStorage(): SessionOrganizationStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadSessionOrganization(
  scope: string,
  storage: Pick<Storage, "getItem"> | null = defaultStorage(),
): SessionOrganizationV1 {
  try {
    return (
      parseSessionOrganization(storage?.getItem(scope) ?? null) ??
      EMPTY_ORGANIZATION
    );
  } catch {
    return EMPTY_ORGANIZATION;
  }
}

export function saveSessionOrganization(
  scope: string,
  data: SessionOrganizationV1,
  storage: Pick<Storage, "setItem" | "removeItem"> | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    if (data.pinned.length === 0 && Object.keys(data.tags).length === 0) {
      storage.removeItem(scope);
    } else {
      storage.setItem(scope, JSON.stringify(data));
    }
    return true;
  } catch {
    return false;
  }
}

export function toggleSessionPin(
  current: SessionOrganizationV1,
  entryKey: string,
): SessionOrganizationV1 {
  const alreadyPinned = current.pinned.includes(entryKey);
  const pinned = alreadyPinned
    ? current.pinned.filter((key) => key !== entryKey)
    : [entryKey, ...current.pinned].slice(0, MAX_PINS_PER_WORKSPACE);
  return Object.freeze({
    ...current,
    pinned: Object.freeze(pinned),
  });
}

export function addSessionTag(
  current: SessionOrganizationV1,
  entryKey: string,
  rawTag: string,
): SessionOrganizationV1 {
  const label = normalizeTagLabel(rawTag);
  if (!label) return current;
  const existing = current.tags[entryKey] ?? [];
  const nextTags = normalizeTagList([...existing, label]);
  if (
    nextTags.length === existing.length &&
    nextTags.every((tag, index) => tag === existing[index])
  )
    return current;
  if (
    !(entryKey in current.tags) &&
    Object.keys(current.tags).length >= MAX_TAGGED_SESSIONS_PER_WORKSPACE
  )
    return current;
  return Object.freeze({
    ...current,
    tags: Object.freeze({ ...current.tags, [entryKey]: nextTags }),
  });
}

export function removeSessionTag(
  current: SessionOrganizationV1,
  entryKey: string,
  tagToRemove: string,
): SessionOrganizationV1 {
  const existing = current.tags[entryKey];
  if (!existing) return current;
  const needle = tagToRemove.toLocaleLowerCase();
  const nextTags = existing.filter((tag) => tag.toLocaleLowerCase() !== needle);
  if (nextTags.length === existing.length) return current;
  const copy: Record<string, readonly string[]> = { ...current.tags };
  if (nextTags.length === 0) delete copy[entryKey];
  else copy[entryKey] = Object.freeze(nextTags);
  return Object.freeze({
    ...current,
    tags: Object.freeze(copy),
  });
}

export function renameSessionTag(
  current: SessionOrganizationV1,
  entryKey: string,
  oldTag: string,
  rawNewTag: string,
): SessionOrganizationV1 {
  const nextLabel = normalizeTagLabel(rawNewTag);
  const existing = current.tags[entryKey];
  if (!nextLabel || !existing) return current;
  const needle = oldTag.toLocaleLowerCase();
  if (!existing.some((tag) => tag.toLocaleLowerCase() === needle))
    return current;
  const replaced = existing.map((tag) =>
    tag.toLocaleLowerCase() === needle ? nextLabel : tag,
  );
  const nextTags = normalizeTagList(replaced);
  return Object.freeze({
    ...current,
    tags: Object.freeze({ ...current.tags, [entryKey]: nextTags }),
  });
}

export function pruneSessionOrganizationEntry(
  current: SessionOrganizationV1,
  entryKey: string,
): SessionOrganizationV1 {
  const hadPin = current.pinned.includes(entryKey);
  const hadTags = entryKey in current.tags;
  if (!hadPin && !hadTags) return current;
  const tags: Record<string, readonly string[]> = { ...current.tags };
  delete tags[entryKey];
  return Object.freeze({
    ...current,
    pinned: Object.freeze(current.pinned.filter((key) => key !== entryKey)),
    tags: Object.freeze(tags),
  });
}

/** Forget: remove every workspace shelf for this user on this server. */
export function clearSessionOrganization(
  userPrefix: string,
  storage: Pick<
    Storage,
    "key" | "length" | "removeItem"
  > | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(userPrefix)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Private mode already forgets; nothing to do.
  }
}

/** N94 export seam: collect every validated workspace shelf for one user on one server. */
export function exportSessionOrganizationForUser(
  userPrefix: string,
  storage: SessionOrganizationStorage | null = defaultStorage(),
): SessionOrganizationExportEntry[] {
  if (!storage) return [];
  const entries: SessionOrganizationExportEntry[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key?.startsWith(userPrefix)) continue;
      let workspace: unknown;
      try {
        workspace = JSON.parse(key.slice(userPrefix.length));
      } catch {
        continue;
      }
      if (typeof workspace !== "string" || !workspace) continue;
      const data = parseSessionOrganization(storage.getItem(key));
      if (!data) continue;
      if (data.pinned.length === 0 && Object.keys(data.tags).length === 0)
        continue;
      entries.push({ workspace, data });
    }
  } catch {
    return [];
  }
  entries.sort((a, b) => a.workspace.localeCompare(b.workspace));
  return entries;
}

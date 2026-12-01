import {
  readThemePreference,
  type ThemePreference,
} from "../../app/use-theme.ts";
import {
  CHAT_ORGANIZATION_WORKSPACE,
  exportSessionOrganizationForUser,
  MAX_PINS_PER_WORKSPACE,
  MAX_TAG_LENGTH,
  MAX_TAGGED_SESSIONS_PER_WORKSPACE,
  MAX_TAGS_PER_SESSION,
  normalizeTagLabel,
  SESSION_ORGANIZATION_SCHEMA,
  SESSION_ORGANIZATION_VERSION,
  sessionOrganizationScope,
  sessionOrganizationUserPrefix,
  type SessionOrganizationV1,
} from "../shell/session-organization.ts";
import {
  exportMyTemplatesForUser,
  isStrictMyTemplate,
  MY_TEMPLATE_LIMIT,
  myTemplateScope,
  myTemplateUserPrefix,
  normalizeWorkspacePath,
  type MyTemplate,
} from "../templates/my-templates.ts";
import { findTaskTemplate } from "../templates/task-templates.ts";
import {
  DISPLAY_PREFERENCES_KEY,
  isDisplayTheme,
  isInterfaceDensity,
  isMotionPreference,
  isTextSize,
  isUiLanguage,
  RECENT_TEMPLATE_LIMIT,
  type DisplayPreferences,
  type TemplateShortcuts,
} from "./model.ts";

export const PREFERENCES_BUNDLE_SCHEMA = "octoscode.web.preferences-bundle.v1";
export const PREFERENCES_BUNDLE_VERSION = 1;
export const PREFERENCES_IMPORT_MAX_BYTES = 512 * 1024;
export const PREFERENCES_MAX_WORKSPACES = 64;
export const PREFERENCES_MAX_FAVORITE_TEMPLATES = 64;
const MAX_WORKSPACE_KEY_LENGTH = 512;
const MAX_ENTRY_KEY_LENGTH = 512;
const THEME_STORAGE_KEY = "dsw-theme";

export type PreferencesImportMode = "merge" | "replace";

export type PreferencesPreviewStatus =
  "add" | "overwrite" | "conflict" | "unchanged" | "skipped";

export interface PreferencesBundleScope {
  readonly kind: "browser" | "account";
  readonly serverOrigin?: string;
  readonly workspaceCount: number;
}

export interface PreferencesBundleV1 {
  readonly schema: typeof PREFERENCES_BUNDLE_SCHEMA;
  readonly version: typeof PREFERENCES_BUNDLE_VERSION;
  readonly exportedAt: string;
  readonly scope: PreferencesBundleScope;
  readonly appearance: ThemePreference;
  readonly display: DisplayPreferences;
  readonly templateShortcuts: TemplateShortcuts;
  readonly myTemplates?: Readonly<Record<string, readonly MyTemplate[]>>;
  readonly sessionOrganization?: Readonly<
    Record<string, SessionOrganizationV1>
  >;
}

export interface PreferencesAccountContext {
  readonly endpoint: string;
  readonly principal: string;
}

export type PreferencesImportProblem =
  | { readonly code: "too_large"; readonly bytes: number }
  | { readonly code: "empty" }
  | { readonly code: "not_utf8" }
  | { readonly code: "invalid_json" }
  | { readonly code: "invalid_schema" }
  | { readonly code: "unsupported_version"; readonly version: unknown }
  | { readonly code: "forbidden_field"; readonly field: string }
  | { readonly code: "unknown_field"; readonly field: string }
  | { readonly code: "invalid_value"; readonly field: string };

export type ParsePreferencesBundleResult =
  | { readonly ok: true; readonly bundle: PreferencesBundleV1 }
  | { readonly ok: false; readonly problem: PreferencesImportProblem };

export interface PreferencesPreviewItem {
  readonly id: string;
  readonly category:
    "appearance" | "display" | "shortcuts" | "templates" | "organization";
  readonly status: PreferencesPreviewStatus;
  readonly labelKey: string;
  readonly labelParams?: Readonly<Record<string, string | number>>;
  readonly currentValue?: string;
  readonly nextValue?: string;
  readonly detailKey?: string;
  readonly detailParams?: Readonly<Record<string, string | number>>;
}

export interface PreferencesImportPlan {
  readonly mode: PreferencesImportMode;
  readonly sourceScope: PreferencesBundleScope;
  readonly currentOrigin: string | null;
  readonly originMismatch: boolean;
  readonly signedIn: boolean;
  readonly items: readonly PreferencesPreviewItem[];
  readonly counts: Readonly<Record<PreferencesPreviewStatus, number>>;
  readonly planned: {
    readonly appearance: ThemePreference;
    readonly display: DisplayPreferences;
    readonly templateShortcuts: TemplateShortcuts;
    readonly myTemplates: Readonly<
      Record<string, readonly MyTemplate[]>
    > | null;
    readonly sessionOrganization: Readonly<
      Record<string, SessionOrganizationV1>
    > | null;
    readonly removedTemplateWorkspaces: readonly string[];
    readonly removedOrgWorkspaces: readonly string[];
  };
}

export interface PreferencesRollbackSnapshot {
  readonly appearance: ThemePreference;
  readonly display: DisplayPreferences;
  readonly templateShortcuts: TemplateShortcuts;
  readonly storageEntries: readonly (readonly [string, string | null])[];
}

export type ApplyPreferencesImportResult =
  | { readonly ok: true; readonly rollback: PreferencesRollbackSnapshot }
  | { readonly ok: false; readonly error: string };

export type PreferencesStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem" | "key" | "length"
>;

const TOP_LEVEL_KEYS = new Set([
  "schema",
  "version",
  "exportedAt",
  "scope",
  "appearance",
  "display",
  "templateShortcuts",
  "myTemplates",
  "sessionOrganization",
]);

const SCOPE_KEYS = new Set(["kind", "serverOrigin", "workspaceCount"]);
const DISPLAY_KEYS = new Set([
  "theme",
  "language",
  "textSize",
  "density",
  "motion",
  "vimMode",
]);
const SHORTCUT_KEYS = new Set(["favorites", "recent"]);
const ORG_KEYS = new Set(["schema", "version", "pinned", "tags"]);

const FORBIDDEN_PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const FORBIDDEN_SECRET_KEYS = new Set([
  "token",
  "accesstoken",
  "refreshtoken",
  "authtoken",
  "bearertoken",
  "auth",
  "authorization",
  "password",
  "passwd",
  "secret",
  "apikey",
  "cookie",
  "cookies",
  "credential",
  "credentials",
  "transcript",
  "messages",
  "conversation",
  "conversations",
  "history",
  "draft",
  "drafts",
  "turns",
  "sessioncontent",
  "principal",
]);

function resolveStorage(
  storage?: PreferencesStorage | null,
): PreferencesStorage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function safeServerOrigin(endpoint: string): string {
  const url = new URL(endpoint);
  if (url.protocol === "ws:") url.protocol = "http:";
  if (url.protocol === "wss:") url.protocol = "https:";
  return url.origin;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeForbiddenKey(key: string): string {
  return key.toLowerCase().replace(/[-_\s]/g, "");
}

function findForbiddenKey(value: unknown, depth = 0): string | null {
  if (depth > 12 || !value || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findForbiddenKey(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (
      FORBIDDEN_PROTO_KEYS.has(key) ||
      FORBIDDEN_SECRET_KEYS.has(normalizeForbiddenKey(key))
    ) {
      return key;
    }
    const found = findForbiddenKey(record[key], depth + 1);
    if (found) return found;
  }
  return null;
}

function isAppearance(value: unknown): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
}

function isValidEntryKey(key: string): boolean {
  if (!key || key.length > MAX_ENTRY_KEY_LENGTH) return false;
  try {
    const parsed: unknown = JSON.parse(key);
    return (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      typeof parsed[0] === "string" &&
      typeof parsed[1] === "string" &&
      parsed[0].length > 0 &&
      parsed[1].length > 0
    );
  } catch {
    return false;
  }
}

function isValidWorkspaceKey(key: string): boolean {
  return key.trim().length > 0 && key.length <= MAX_WORKSPACE_KEY_LENGTH;
}

function canonicalWorkspaceKey(key: string): string {
  return key === CHAT_ORGANIZATION_WORKSPACE
    ? CHAT_ORGANIZATION_WORKSPACE
    : normalizeWorkspacePath(key);
}

function validateStrictSessionOrganization(
  value: unknown,
  fieldPrefix: string,
):
  | { readonly ok: true; readonly shelf: SessionOrganizationV1 }
  | { readonly ok: false; readonly problem: PreferencesImportProblem } {
  if (!isPlainObject(value)) {
    return {
      ok: false,
      problem: { code: "invalid_value", field: fieldPrefix },
    };
  }
  for (const key of Object.keys(value)) {
    if (!ORG_KEYS.has(key)) {
      return {
        ok: false,
        problem: { code: "unknown_field", field: `${fieldPrefix}.${key}` },
      };
    }
  }
  if (
    value.schema !== SESSION_ORGANIZATION_SCHEMA ||
    value.version !== SESSION_ORGANIZATION_VERSION ||
    !Array.isArray(value.pinned) ||
    !isPlainObject(value.tags)
  ) {
    return {
      ok: false,
      problem: { code: "invalid_value", field: fieldPrefix },
    };
  }
  if (value.pinned.length > MAX_PINS_PER_WORKSPACE) {
    return {
      ok: false,
      problem: { code: "invalid_value", field: `${fieldPrefix}.pinned` },
    };
  }
  const pinned: string[] = [];
  const seenPinned = new Set<string>();
  for (const item of value.pinned) {
    if (typeof item !== "string" || !isValidEntryKey(item)) {
      return {
        ok: false,
        problem: { code: "invalid_value", field: `${fieldPrefix}.pinned` },
      };
    }
    if (!seenPinned.has(item)) {
      seenPinned.add(item);
      pinned.push(item);
    }
  }
  const tagEntries = Object.entries(value.tags);
  if (tagEntries.length > MAX_TAGGED_SESSIONS_PER_WORKSPACE) {
    return {
      ok: false,
      problem: { code: "invalid_value", field: `${fieldPrefix}.tags` },
    };
  }
  const tags: Record<string, readonly string[]> = {};
  for (const [entryKey, rawList] of tagEntries) {
    if (
      !isValidEntryKey(entryKey) ||
      !Array.isArray(rawList) ||
      rawList.length > MAX_TAGS_PER_SESSION
    ) {
      return {
        ok: false,
        problem: { code: "invalid_value", field: `${fieldPrefix}.tags` },
      };
    }
    const cleanTags: string[] = [];
    const seenTags = new Set<string>();
    for (const rawTag of rawList) {
      if (typeof rawTag !== "string" || rawTag.length > MAX_TAG_LENGTH * 2) {
        return {
          ok: false,
          problem: { code: "invalid_value", field: `${fieldPrefix}.tags` },
        };
      }
      const label = normalizeTagLabel(rawTag);
      if (!label) {
        return {
          ok: false,
          problem: { code: "invalid_value", field: `${fieldPrefix}.tags` },
        };
      }
      const folded = label.toLocaleLowerCase();
      if (!seenTags.has(folded)) {
        seenTags.add(folded);
        cleanTags.push(label);
      }
    }
    if (cleanTags.length > 0) tags[entryKey] = cleanTags;
  }
  return {
    ok: true,
    shelf: {
      schema: SESSION_ORGANIZATION_SCHEMA,
      version: SESSION_ORGANIZATION_VERSION,
      pinned,
      tags,
    },
  };
}

/**
 * N94: Build a versioned, token-free preferences export bundle for this
 * browser and (when signed in) the current user's workspace shelves.
 */
export function exportPreferencesBundle(
  context: {
    readonly appearance: ThemePreference;
    readonly display: DisplayPreferences;
    readonly templateShortcuts: TemplateShortcuts;
    readonly account: PreferencesAccountContext | null;
    readonly exportedAt?: string;
  },
  storage?: PreferencesStorage | null,
): PreferencesBundleV1 {
  const store = resolveStorage(storage);
  let myTemplates: Record<string, MyTemplate[]> | undefined;
  let sessionOrganization: Record<string, SessionOrganizationV1> | undefined;
  const workspaces = new Set<string>();

  if (context.account) {
    const templatePrefix = myTemplateUserPrefix(
      context.account.endpoint,
      context.account.principal,
    );
    const exportedTemplates = exportMyTemplatesForUser(templatePrefix, store);
    if (Object.keys(exportedTemplates).length > 0) {
      myTemplates = exportedTemplates;
      for (const ws of Object.keys(exportedTemplates)) workspaces.add(ws);
    }

    const orgPrefix = sessionOrganizationUserPrefix(
      context.account.endpoint,
      context.account.principal,
    );
    const exportedOrg = exportSessionOrganizationForUser(orgPrefix, store);
    if (exportedOrg.length > 0) {
      sessionOrganization = {};
      for (const entry of exportedOrg) {
        sessionOrganization[entry.workspace] = entry.data;
        workspaces.add(entry.workspace);
      }
    }
  }

  return {
    schema: PREFERENCES_BUNDLE_SCHEMA,
    version: PREFERENCES_BUNDLE_VERSION,
    exportedAt: context.exportedAt ?? new Date().toISOString(),
    scope: context.account
      ? {
          kind: "account",
          serverOrigin: safeServerOrigin(context.account.endpoint),
          workspaceCount: workspaces.size,
        }
      : {
          kind: "browser",
          workspaceCount: 0,
        },
    appearance: context.appearance,
    display: {
      theme: context.display.theme,
      language: context.display.language,
      textSize: context.display.textSize,
      density: context.display.density,
      motion: context.display.motion,
      vimMode: context.display.vimMode,
    },
    templateShortcuts: {
      favorites: [...context.templateShortcuts.favorites],
      recent: [...context.templateShortcuts.recent].slice(
        0,
        RECENT_TEMPLATE_LIMIT,
      ),
    },
    ...(myTemplates ? { myTemplates } : {}),
    ...(sessionOrganization ? { sessionOrganization } : {}),
  };
}

/**
 * Strict fail-closed parser for N94 import bundles. Rejects oversized files,
 * non-UTF-8/invalid JSON, prototype pollution, credentials/session content,
 * unknown fields, and out-of-range values before anything touches storage.
 */
export function parsePreferencesBundle(
  input: Uint8Array | string,
): ParsePreferencesBundleResult {
  const bytes =
    typeof input === "string" ? new TextEncoder().encode(input) : input;
  if (bytes.byteLength === 0) return { ok: false, problem: { code: "empty" } };
  if (bytes.byteLength > PREFERENCES_IMPORT_MAX_BYTES) {
    return {
      ok: false,
      problem: { code: "too_large", bytes: bytes.byteLength },
    };
  }

  let text: string;
  if (typeof input === "string") {
    text = input;
  } else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return { ok: false, problem: { code: "not_utf8" } };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, problem: { code: "invalid_json" } };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, problem: { code: "invalid_schema" } };
  }

  // Reject credentials, tokens, transcripts, or prototype pollution anywhere.
  const forbidden = findForbiddenKey(parsed);
  if (forbidden) {
    return {
      ok: false,
      problem: { code: "forbidden_field", field: forbidden },
    };
  }

  for (const key of Object.keys(parsed)) {
    if (!TOP_LEVEL_KEYS.has(key)) {
      return { ok: false, problem: { code: "unknown_field", field: key } };
    }
  }

  if (parsed.schema !== PREFERENCES_BUNDLE_SCHEMA) {
    return { ok: false, problem: { code: "invalid_schema" } };
  }
  if (parsed.version !== PREFERENCES_BUNDLE_VERSION) {
    return {
      ok: false,
      problem: { code: "unsupported_version", version: parsed.version },
    };
  }
  if (
    typeof parsed.exportedAt !== "string" ||
    parsed.exportedAt.length > 64 ||
    Number.isNaN(Date.parse(parsed.exportedAt))
  ) {
    return {
      ok: false,
      problem: { code: "invalid_value", field: "exportedAt" },
    };
  }

  // Scope metadata
  if (!isPlainObject(parsed.scope)) {
    return { ok: false, problem: { code: "invalid_value", field: "scope" } };
  }
  for (const key of Object.keys(parsed.scope)) {
    if (!SCOPE_KEYS.has(key)) {
      return {
        ok: false,
        problem: { code: "unknown_field", field: `scope.${key}` },
      };
    }
  }
  const scopeKind = parsed.scope.kind;
  const scopeCount = parsed.scope.workspaceCount;
  if (
    (scopeKind !== "browser" && scopeKind !== "account") ||
    typeof scopeCount !== "number" ||
    !Number.isInteger(scopeCount) ||
    scopeCount < 0 ||
    scopeCount > PREFERENCES_MAX_WORKSPACES
  ) {
    return { ok: false, problem: { code: "invalid_value", field: "scope" } };
  }
  let parsedServerOrigin: string | undefined;
  if (parsed.scope.serverOrigin !== undefined) {
    if (
      typeof parsed.scope.serverOrigin !== "string" ||
      parsed.scope.serverOrigin.length > 256
    ) {
      return {
        ok: false,
        problem: { code: "invalid_value", field: "scope.serverOrigin" },
      };
    }
    try {
      const url = new URL(parsed.scope.serverOrigin);
      if (
        (url.protocol !== "http:" && url.protocol !== "https:") ||
        url.origin !== parsed.scope.serverOrigin
      ) {
        return {
          ok: false,
          problem: { code: "invalid_value", field: "scope.serverOrigin" },
        };
      }
      parsedServerOrigin = url.origin;
    } catch {
      return {
        ok: false,
        problem: { code: "invalid_value", field: "scope.serverOrigin" },
      };
    }
  }

  // Appearance
  if (!isAppearance(parsed.appearance)) {
    return {
      ok: false,
      problem: { code: "invalid_value", field: "appearance" },
    };
  }

  // Display preferences
  if (!isPlainObject(parsed.display)) {
    return { ok: false, problem: { code: "invalid_value", field: "display" } };
  }
  for (const key of Object.keys(parsed.display)) {
    if (!DISPLAY_KEYS.has(key)) {
      return {
        ok: false,
        problem: { code: "unknown_field", field: `display.${key}` },
      };
    }
  }
  if (
    !isDisplayTheme(parsed.display.theme) ||
    !isUiLanguage(parsed.display.language) ||
    !isTextSize(parsed.display.textSize) ||
    !isInterfaceDensity(parsed.display.density) ||
    !isMotionPreference(parsed.display.motion) ||
    typeof parsed.display.vimMode !== "boolean"
  ) {
    return { ok: false, problem: { code: "invalid_value", field: "display" } };
  }

  // Template shortcuts
  if (!isPlainObject(parsed.templateShortcuts)) {
    return {
      ok: false,
      problem: { code: "invalid_value", field: "templateShortcuts" },
    };
  }
  for (const key of Object.keys(parsed.templateShortcuts)) {
    if (!SHORTCUT_KEYS.has(key)) {
      return {
        ok: false,
        problem: { code: "unknown_field", field: `templateShortcuts.${key}` },
      };
    }
  }
  const rawFavorites = parsed.templateShortcuts.favorites;
  const rawRecent = parsed.templateShortcuts.recent;
  if (
    !Array.isArray(rawFavorites) ||
    !Array.isArray(rawRecent) ||
    rawFavorites.length > PREFERENCES_MAX_FAVORITE_TEMPLATES ||
    rawRecent.length > RECENT_TEMPLATE_LIMIT
  ) {
    return {
      ok: false,
      problem: { code: "invalid_value", field: "templateShortcuts" },
    };
  }
  const favorites: string[] = [];
  for (const id of rawFavorites) {
    if (typeof id !== "string" || !findTaskTemplate(id)) {
      return {
        ok: false,
        problem: {
          code: "invalid_value",
          field: "templateShortcuts.favorites",
        },
      };
    }
    if (!favorites.includes(id)) favorites.push(id);
  }
  const recent: string[] = [];
  for (const id of rawRecent) {
    if (typeof id !== "string" || !findTaskTemplate(id)) {
      return {
        ok: false,
        problem: { code: "invalid_value", field: "templateShortcuts.recent" },
      };
    }
    if (!recent.includes(id)) recent.push(id);
  }

  // Optional My Templates (N78)
  let myTemplates: Record<string, MyTemplate[]> | undefined;
  if (parsed.myTemplates !== undefined) {
    if (!isPlainObject(parsed.myTemplates)) {
      return {
        ok: false,
        problem: { code: "invalid_value", field: "myTemplates" },
      };
    }
    const entries = Object.entries(parsed.myTemplates);
    if (entries.length > PREFERENCES_MAX_WORKSPACES) {
      return {
        ok: false,
        problem: { code: "invalid_value", field: "myTemplates" },
      };
    }
    myTemplates = {};
    for (const [workspaceKey, rows] of entries) {
      if (
        !isValidWorkspaceKey(workspaceKey) ||
        !Array.isArray(rows) ||
        rows.length > MY_TEMPLATE_LIMIT
      ) {
        return {
          ok: false,
          problem: { code: "invalid_value", field: "myTemplates" },
        };
      }
      const validRows: MyTemplate[] = [];
      const seenIds = new Set<string>();
      for (const row of rows) {
        if (!isStrictMyTemplate(row)) {
          return {
            ok: false,
            problem: { code: "invalid_value", field: "myTemplates" },
          };
        }
        if (!seenIds.has(row.id)) {
          seenIds.add(row.id);
          validRows.push({ ...row, name: row.name.trim() });
        }
      }
      myTemplates[normalizeWorkspacePath(workspaceKey)] = validRows;
    }
  }

  // Optional Session Organization (N91)
  let sessionOrganization: Record<string, SessionOrganizationV1> | undefined;
  if (parsed.sessionOrganization !== undefined) {
    if (!isPlainObject(parsed.sessionOrganization)) {
      return {
        ok: false,
        problem: { code: "invalid_value", field: "sessionOrganization" },
      };
    }
    const entries = Object.entries(parsed.sessionOrganization);
    if (entries.length > PREFERENCES_MAX_WORKSPACES) {
      return {
        ok: false,
        problem: { code: "invalid_value", field: "sessionOrganization" },
      };
    }
    sessionOrganization = {};
    for (const [workspaceKey, rawShelf] of entries) {
      if (!isValidWorkspaceKey(workspaceKey)) {
        return {
          ok: false,
          problem: { code: "invalid_value", field: "sessionOrganization" },
        };
      }
      const checked = validateStrictSessionOrganization(
        rawShelf,
        `sessionOrganization.${workspaceKey}`,
      );
      if (!checked.ok) return checked;
      sessionOrganization[canonicalWorkspaceKey(workspaceKey)] = checked.shelf;
    }
  }

  return {
    ok: true,
    bundle: {
      schema: PREFERENCES_BUNDLE_SCHEMA,
      version: PREFERENCES_BUNDLE_VERSION,
      exportedAt: parsed.exportedAt,
      scope: {
        kind: scopeKind,
        ...(parsedServerOrigin ? { serverOrigin: parsedServerOrigin } : {}),
        workspaceCount: scopeCount,
      },
      appearance: parsed.appearance,
      display: {
        theme: parsed.display.theme,
        language: parsed.display.language,
        textSize: parsed.display.textSize,
        density: parsed.display.density,
        motion: parsed.display.motion,
        vimMode: parsed.display.vimMode,
      },
      templateShortcuts: { favorites, recent },
      ...(myTemplates ? { myTemplates } : {}),
      ...(sessionOrganization ? { sessionOrganization } : {}),
    },
  };
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function sameMyTemplate(a: MyTemplate, b: MyTemplate): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.prompt === b.prompt &&
    a.materials === b.materials &&
    a.access === b.access &&
    a.network === b.network &&
    a.mode === b.mode
  );
}

function sameOrgShelf(
  a: SessionOrganizationV1,
  b: SessionOrganizationV1,
): boolean {
  if (!sameList(a.pinned, b.pinned)) return false;
  const aKeys = Object.keys(a.tags).sort();
  const bKeys = Object.keys(b.tags).sort();
  if (!sameList(aKeys, bKeys)) return false;
  return aKeys.every((k) => sameList(a.tags[k] ?? [], b.tags[k] ?? []));
}

function mergeOrgShelves(
  current: SessionOrganizationV1,
  incoming: SessionOrganizationV1,
): SessionOrganizationV1 {
  const pinned: string[] = [...current.pinned];
  const pinnedSet = new Set(pinned);
  for (const key of incoming.pinned) {
    if (pinned.length >= MAX_PINS_PER_WORKSPACE) break;
    if (!pinnedSet.has(key)) {
      pinnedSet.add(key);
      pinned.push(key);
    }
  }
  const tags: Record<string, readonly string[]> = {};
  for (const [key, list] of Object.entries(current.tags)) {
    tags[key] = [...list];
  }
  for (const [key, incomingTags] of Object.entries(incoming.tags)) {
    const existing = tags[key] ? [...tags[key]] : [];
    if (
      !tags[key] &&
      Object.keys(tags).length >= MAX_TAGGED_SESSIONS_PER_WORKSPACE
    )
      continue;
    const folded = new Set(existing.map((tag) => tag.toLocaleLowerCase()));
    for (const tag of incomingTags) {
      if (existing.length >= MAX_TAGS_PER_SESSION) break;
      const lower = tag.toLocaleLowerCase();
      if (!folded.has(lower)) {
        folded.add(lower);
        existing.push(tag);
      }
    }
    if (existing.length > 0) tags[key] = existing;
  }
  return {
    schema: SESSION_ORGANIZATION_SCHEMA,
    version: SESSION_ORGANIZATION_VERSION,
    pinned,
    tags,
  };
}

function mergeUniqueStrings(
  base: readonly string[],
  extra: readonly string[],
  limit: number,
): string[] {
  const merged = [...base];
  for (const id of extra) {
    if (merged.length >= limit) break;
    if (!merged.includes(id)) merged.push(id);
  }
  return merged;
}

function workspaceDisplayLabel(workspaceKey: string): string {
  if (workspaceKey === CHAT_ORGANIZATION_WORKSPACE) return "Chat";
  const parts = workspaceKey.split("/").filter(Boolean);
  return parts.at(-1) ?? workspaceKey;
}

/**
 * N94: Compute an item-by-item preview of every add, overwrite, conflict,
 * unchanged, or skipped preference before the user confirms import.
 */
export function buildPreferencesImportPreview(
  current: PreferencesBundleV1,
  incoming: PreferencesBundleV1,
  mode: PreferencesImportMode,
  account: PreferencesAccountContext | null,
): PreferencesImportPlan {
  const items: PreferencesPreviewItem[] = [];

  const scalarRow = (
    id: string,
    category: PreferencesPreviewItem["category"],
    labelKey: string,
    curVal: string,
    nextVal: string,
  ) => {
    items.push({
      id,
      category,
      status: curVal === nextVal ? "unchanged" : "overwrite",
      labelKey,
      currentValue: curVal,
      nextValue: nextVal,
    });
  };

  scalarRow(
    "appearance",
    "appearance",
    "Light / dark appearance",
    current.appearance,
    incoming.appearance,
  );
  scalarRow(
    "display.theme",
    "display",
    "Theme",
    current.display.theme,
    incoming.display.theme,
  );
  scalarRow(
    "display.language",
    "display",
    "Language",
    current.display.language,
    incoming.display.language,
  );
  scalarRow(
    "display.textSize",
    "display",
    "Text size",
    current.display.textSize,
    incoming.display.textSize,
  );
  scalarRow(
    "display.density",
    "display",
    "Interface density",
    current.display.density,
    incoming.display.density,
  );
  scalarRow(
    "display.motion",
    "display",
    "Interface animations",
    current.display.motion,
    incoming.display.motion,
  );
  scalarRow(
    "display.vimMode",
    "shortcuts",
    "Vim editing",
    current.display.vimMode ? "on" : "off",
    incoming.display.vimMode ? "on" : "off",
  );

  // Starter template shortcuts
  const plannedFavorites =
    mode === "merge"
      ? mergeUniqueStrings(
          current.templateShortcuts.favorites,
          incoming.templateShortcuts.favorites,
          PREFERENCES_MAX_FAVORITE_TEMPLATES,
        )
      : [...incoming.templateShortcuts.favorites];
  const plannedRecent =
    mode === "merge"
      ? mergeUniqueStrings(
          incoming.templateShortcuts.recent,
          current.templateShortcuts.recent,
          RECENT_TEMPLATE_LIMIT,
        )
      : [...incoming.templateShortcuts.recent];

  const shortcutsSame =
    sameList(current.templateShortcuts.favorites, plannedFavorites) &&
    sameList(current.templateShortcuts.recent, plannedRecent);
  const droppedFavorites = current.templateShortcuts.favorites.filter(
    (id) => !plannedFavorites.includes(id),
  );
  items.push({
    id: "shortcuts.templates",
    category: "shortcuts",
    status: shortcutsSame
      ? "unchanged"
      : droppedFavorites.length > 0
        ? "overwrite"
        : "add",
    labelKey: "Starter template shortcuts",
    detailKey: "{favorites} starred · {recent} recent",
    detailParams: {
      favorites: plannedFavorites.length,
      recent: plannedRecent.length,
    },
  });

  // Scoped sections: My templates (N78) & Session pins/tags (N91)
  const signedIn = account !== null;
  let plannedTemplates: Record<string, MyTemplate[]> | null = null;
  const removedTemplateWorkspaces: string[] = [];
  let plannedOrg: Record<string, SessionOrganizationV1> | null = null;
  const removedOrgWorkspaces: string[] = [];

  const incomingTemplates = incoming.myTemplates ?? {};
  const currentTemplates = current.myTemplates ?? {};
  const incomingOrg = incoming.sessionOrganization ?? {};
  const currentOrg = current.sessionOrganization ?? {};

  if (!signedIn) {
    const templateCount = Object.values(incomingTemplates).reduce(
      (sum, list) => sum + list.length,
      0,
    );
    if (templateCount > 0) {
      items.push({
        id: "templates.skipped",
        category: "templates",
        status: "skipped",
        labelKey: "My templates ({count})",
        labelParams: { count: templateCount },
        detailKey: "Sign in to import workspace templates.",
      });
    }
    const orgWorkspaces = Object.keys(incomingOrg).length;
    if (orgWorkspaces > 0) {
      items.push({
        id: "org.skipped",
        category: "organization",
        status: "skipped",
        labelKey: "Pinned sessions & tags ({count} workspaces)",
        labelParams: { count: orgWorkspaces },
        detailKey: "Sign in to import session pins and tags.",
      });
    }
  } else {
    plannedTemplates = {};
    const templateWorkspaces = new Set([
      ...Object.keys(currentTemplates),
      ...Object.keys(incomingTemplates),
    ]);
    for (const workspace of [...templateWorkspaces].sort()) {
      const curList = currentTemplates[workspace] ?? [];
      const incList = incomingTemplates[workspace] ?? [];
      const wsLabel = workspaceDisplayLabel(workspace);

      if (mode === "merge") {
        const merged = [...curList];
        for (const inc of incList) {
          const sameId = curList.find((row) => row.id === inc.id);
          const sameName = curList.find(
            (row) =>
              row.id !== inc.id &&
              row.name.toLocaleLowerCase() === inc.name.toLocaleLowerCase(),
          );
          if (sameId && sameMyTemplate(sameId, inc)) {
            items.push({
              id: `tpl:${workspace}:${inc.id}`,
              category: "templates",
              status: "unchanged",
              labelKey: "Template “{name}” ({workspace})",
              labelParams: { name: inc.name, workspace: wsLabel },
            });
          } else if (sameId || sameName) {
            items.push({
              id: `tpl:${workspace}:${inc.id}`,
              category: "templates",
              status: "conflict",
              labelKey: "Template “{name}” ({workspace})",
              labelParams: { name: inc.name, workspace: wsLabel },
              detailKey:
                "Kept local version in Merge (switch to Replace to overwrite).",
            });
          } else {
            if (merged.length < MY_TEMPLATE_LIMIT) merged.unshift(inc);
            items.push({
              id: `tpl:${workspace}:${inc.id}`,
              category: "templates",
              status: "add",
              labelKey: "Template “{name}” ({workspace})",
              labelParams: { name: inc.name, workspace: wsLabel },
            });
          }
        }
        if (merged.length > 0) {
          plannedTemplates[workspace] = merged.slice(0, MY_TEMPLATE_LIMIT);
        }
      } else {
        // Replace mode
        for (const inc of incList) {
          const sameId = curList.find((row) => row.id === inc.id);
          const sameName = curList.find(
            (row) =>
              row.id !== inc.id &&
              row.name.toLocaleLowerCase() === inc.name.toLocaleLowerCase(),
          );
          if (sameId && sameMyTemplate(sameId, inc)) {
            items.push({
              id: `tpl:${workspace}:${inc.id}`,
              category: "templates",
              status: "unchanged",
              labelKey: "Template “{name}” ({workspace})",
              labelParams: { name: inc.name, workspace: wsLabel },
            });
          } else if (sameId || sameName) {
            items.push({
              id: `tpl:${workspace}:${inc.id}`,
              category: "templates",
              status: "overwrite",
              labelKey: "Template “{name}” ({workspace})",
              labelParams: { name: inc.name, workspace: wsLabel },
              detailKey: "Replaces existing local template.",
            });
          } else {
            items.push({
              id: `tpl:${workspace}:${inc.id}`,
              category: "templates",
              status: "add",
              labelKey: "Template “{name}” ({workspace})",
              labelParams: { name: inc.name, workspace: wsLabel },
            });
          }
        }
        const incIds = new Set(incList.map((row) => row.id));
        const incNames = new Set(
          incList.map((row) => row.name.toLocaleLowerCase()),
        );
        for (const cur of curList) {
          if (
            !incIds.has(cur.id) &&
            !incNames.has(cur.name.toLocaleLowerCase())
          ) {
            items.push({
              id: `tpl-drop:${workspace}:${cur.id}`,
              category: "templates",
              status: "conflict",
              labelKey: "Template “{name}” ({workspace})",
              labelParams: { name: cur.name, workspace: wsLabel },
              detailKey: "Not in import file; will be removed in Replace.",
            });
          }
        }
        if (incList.length > 0) {
          plannedTemplates[workspace] = incList.slice(0, MY_TEMPLATE_LIMIT);
        } else if (curList.length > 0) {
          removedTemplateWorkspaces.push(workspace);
        }
      }
    }

    // Session pins & tags (N91)
    plannedOrg = {};
    const orgWorkspaces = new Set([
      ...Object.keys(currentOrg),
      ...Object.keys(incomingOrg),
    ]);
    const emptyShelf: SessionOrganizationV1 = {
      schema: SESSION_ORGANIZATION_SCHEMA,
      version: SESSION_ORGANIZATION_VERSION,
      pinned: [],
      tags: {},
    };
    for (const workspace of [...orgWorkspaces].sort()) {
      const curShelf = currentOrg[workspace] ?? emptyShelf;
      const incShelf = incomingOrg[workspace] ?? emptyShelf;
      const wsLabel = workspaceDisplayLabel(workspace);
      const nextShelf =
        mode === "merge" ? mergeOrgShelves(curShelf, incShelf) : incShelf;
      const curHasData =
        curShelf.pinned.length > 0 || Object.keys(curShelf.tags).length > 0;
      const nextHasData =
        nextShelf.pinned.length > 0 || Object.keys(nextShelf.tags).length > 0;
      const incHasData =
        incShelf.pinned.length > 0 || Object.keys(incShelf.tags).length > 0;

      if (mode === "merge" && !incHasData) {
        if (curHasData) plannedOrg[workspace] = curShelf;
        continue;
      }

      if (nextHasData) plannedOrg[workspace] = nextShelf;
      else if (curHasData) removedOrgWorkspaces.push(workspace);

      let status: PreferencesPreviewStatus;
      let detailKey: string | undefined;
      if (sameOrgShelf(curShelf, nextShelf)) {
        status = "unchanged";
      } else if (!curHasData) {
        status = "add";
      } else if (mode === "replace" && !incHasData) {
        status = "conflict";
        detailKey = "Not in import file; local pins and tags will be cleared.";
      } else if (mode === "replace") {
        status = "overwrite";
        detailKey = "Replaces local pins and tags for this workspace.";
      } else {
        status = "add";
        detailKey = "Merges pins and tags into this workspace.";
      }
      items.push({
        id: `org:${workspace}`,
        category: "organization",
        status,
        labelKey: "Pins & tags ({workspace})",
        labelParams: { workspace: wsLabel },
        detailKey: detailKey ?? "{pins} pinned · {tagged} tagged",
        detailParams: {
          pins: nextShelf.pinned.length,
          tagged: Object.keys(nextShelf.tags).length,
        },
      });
    }
  }

  const counts: Record<PreferencesPreviewStatus, number> = {
    add: 0,
    overwrite: 0,
    conflict: 0,
    unchanged: 0,
    skipped: 0,
  };
  for (const item of items) counts[item.status] += 1;

  const currentOrigin = account ? safeServerOrigin(account.endpoint) : null;
  const originMismatch = Boolean(
    currentOrigin &&
    incoming.scope.serverOrigin &&
    currentOrigin !== incoming.scope.serverOrigin,
  );

  return {
    mode,
    sourceScope: incoming.scope,
    currentOrigin,
    originMismatch,
    signedIn,
    items,
    counts,
    planned: {
      appearance: incoming.appearance,
      display: incoming.display,
      templateShortcuts: {
        favorites: plannedFavorites,
        recent: plannedRecent,
      },
      myTemplates: plannedTemplates,
      sessionOrganization: plannedOrg,
      removedTemplateWorkspaces,
      removedOrgWorkspaces,
    },
  };
}

/**
 * N94: Apply a previewed import plan transactionally. Snapshots every touched
 * storage key first and rolls back automatically if any write fails.
 */
export function applyPreferencesImport(
  plan: PreferencesImportPlan,
  context: {
    readonly currentAppearance: ThemePreference;
    readonly currentDisplay: DisplayPreferences;
    readonly currentTemplateShortcuts: TemplateShortcuts;
    readonly account: PreferencesAccountContext | null;
    readonly applyAppearance: (next: ThemePreference) => void;
    readonly applyDisplay: (
      display: DisplayPreferences,
      templates: TemplateShortcuts,
    ) => boolean;
    readonly onScopedUpdated?: () => void;
  },
  storage?: PreferencesStorage | null,
): ApplyPreferencesImportResult {
  const store = resolveStorage(storage);
  if (!store) {
    return { ok: false, error: "Browser storage is unavailable." };
  }

  const touchedKeys = new Set<string>([
    THEME_STORAGE_KEY,
    DISPLAY_PREFERENCES_KEY,
  ]);
  const writeEntries: Array<readonly [string, string | null]> = [];

  if (context.account && plan.planned.myTemplates) {
    for (const [workspace, rows] of Object.entries(plan.planned.myTemplates)) {
      const key = myTemplateScope(
        context.account.endpoint,
        context.account.principal,
        workspace,
      );
      touchedKeys.add(key);
      writeEntries.push([key, JSON.stringify(rows)]);
    }
    for (const workspace of plan.planned.removedTemplateWorkspaces) {
      const key = myTemplateScope(
        context.account.endpoint,
        context.account.principal,
        workspace,
      );
      touchedKeys.add(key);
      writeEntries.push([key, null]);
    }
  }

  if (context.account && plan.planned.sessionOrganization) {
    for (const [workspace, shelf] of Object.entries(
      plan.planned.sessionOrganization,
    )) {
      const key = sessionOrganizationScope(
        context.account.endpoint,
        context.account.principal,
        workspace,
      );
      touchedKeys.add(key);
      writeEntries.push([key, JSON.stringify(shelf)]);
    }
    for (const workspace of plan.planned.removedOrgWorkspaces) {
      const key = sessionOrganizationScope(
        context.account.endpoint,
        context.account.principal,
        workspace,
      );
      touchedKeys.add(key);
      writeEntries.push([key, null]);
    }
  }

  const snapshotEntries: Array<readonly [string, string | null]> = [];
  try {
    for (const key of touchedKeys) {
      snapshotEntries.push([key, store.getItem(key)]);
    }
  } catch {
    return { ok: false, error: "Browser storage could not be read." };
  }

  const rollback: PreferencesRollbackSnapshot = {
    appearance: context.currentAppearance,
    display: { ...context.currentDisplay },
    templateShortcuts: {
      favorites: [...context.currentTemplateShortcuts.favorites],
      recent: [...context.currentTemplateShortcuts.recent],
    },
    storageEntries: snapshotEntries,
  };

  try {
    for (const [key, value] of writeEntries) {
      if (value === null) store.removeItem(key);
      else store.setItem(key, value);
    }
    if (plan.planned.appearance === "system") {
      store.removeItem(THEME_STORAGE_KEY);
    } else {
      store.setItem(THEME_STORAGE_KEY, plan.planned.appearance);
    }
    const displaySaved = context.applyDisplay(
      plan.planned.display,
      plan.planned.templateShortcuts,
    );
    if (!displaySaved) {
      throw new Error("Display preferences write failed.");
    }
    context.applyAppearance(plan.planned.appearance);
    context.onScopedUpdated?.();
    return { ok: true, rollback };
  } catch {
    rollbackPreferencesImport(rollback, context, store);
    return {
      ok: false,
      error:
        "Browser preferences could not be saved. Previous settings were restored.",
    };
  }
}

/** Restore every preference and storage key captured before an import. */
export function rollbackPreferencesImport(
  rollback: PreferencesRollbackSnapshot,
  context: {
    readonly applyAppearance: (next: ThemePreference) => void;
    readonly applyDisplay: (
      display: DisplayPreferences,
      templates: TemplateShortcuts,
    ) => boolean;
    readonly onScopedUpdated?: () => void;
  },
  storage?: PreferencesStorage | null,
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    for (const [key, value] of rollback.storageEntries) {
      if (value === null) store.removeItem(key);
      else store.setItem(key, value);
    }
    context.applyDisplay(rollback.display, rollback.templateShortcuts);
    context.applyAppearance(rollback.appearance);
    context.onScopedUpdated?.();
    return true;
  } catch {
    return false;
  }
}

export function readCurrentAppearance(
  storage?: PreferencesStorage | null,
): ThemePreference {
  const store = resolveStorage(storage);
  if (!store) return "system";
  return readThemePreference({ localStorage: store as Storage });
}

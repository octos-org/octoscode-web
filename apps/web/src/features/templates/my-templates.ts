import type { TaskTemplate } from "./task-templates.ts";

/**
 * N78 "My templates": templates saved from a real turn. Browser-local only,
 * scoped to the server origin and the authenticated user — like durable
 * composer drafts. Nothing here is sent to the server, and the record holds
 * no token, no transcript: only the fields the person typed into the dialog.
 */

const PREFIX = "octoscode-web.my-templates.v1:";
export const MY_TEMPLATE_LIMIT = 24;
export const MY_TEMPLATE_TEXT_LIMIT = 4_000;
export const MY_TEMPLATE_NAME_LIMIT = 120;
export const MY_TEMPLATE_ID_LIMIT = 120;

const MY_TEMPLATE_KEYS = new Set([
  "id",
  "name",
  "prompt",
  "materials",
  "access",
  "network",
  "mode",
  "createdAt",
]);

function serverOrigin(endpoint: string): string {
  const url = new URL(endpoint);
  if (url.protocol === "ws:") url.protocol = "http:";
  if (url.protocol === "wss:") url.protocol = "https:";
  return url.origin;
}

export interface MyTemplate {
  id: string;
  name: string;
  prompt: string;
  materials: string;
  /** Never wider than the Session permission the dialog started from. */
  access: "read" | "write" | "draft";
  network: "none" | "ask" | "sources";
  mode: "code" | "chat";
  createdAt: number;
}

/**
 * Canonical workspace identity for the scope: slash style and trailing
 * slashes collapse, so a browsed folder and its typed form land on the same
 * shelf. Symlink/canonical differences are the server's, not this client's.
 */
export function normalizeWorkspacePath(path: string): string {
  const trimmed = path.trim().replaceAll("\\", "/");
  return trimmed.replace(/\/$/, "") || "/";
}

/** The prefix all of one user's shelves share, for Forget. */
export function myTemplateUserPrefix(
  endpoint: string,
  principal: string,
): string {
  return `${PREFIX}${JSON.stringify([serverOrigin(endpoint), principal])}`;
}

export function myTemplateScope(
  endpoint: string,
  principal: string,
  workspace: string,
): string {
  return `${myTemplateUserPrefix(endpoint, principal)}${JSON.stringify(normalizeWorkspacePath(workspace))}`;
}

function isMyTemplate(value: unknown): value is MyTemplate {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.name === "string" &&
    row.name.trim().length > 0 &&
    typeof row.prompt === "string" &&
    row.prompt.trim().length > 0 &&
    typeof row.materials === "string" &&
    (row.access === "read" ||
      row.access === "write" ||
      row.access === "draft") &&
    (row.network === "none" ||
      row.network === "ask" ||
      row.network === "sources") &&
    (row.mode === "code" || row.mode === "chat") &&
    typeof row.createdAt === "number"
  );
}

export function loadMyTemplates(scope: string): MyTemplate[] {
  try {
    const raw = window.localStorage.getItem(scope);
    if (!raw) return [];
    const rows: unknown = JSON.parse(raw);
    if (!Array.isArray(rows)) return [];
    // Newest first; the writer bounds it, concurrent tabs can briefly exceed.
    return rows.filter(isMyTemplate);
  } catch {
    // Denied/private storage behaves like an empty shelf, like drafts.
    return [];
  }
}

function writeMyTemplates(scope: string, rows: readonly MyTemplate[]): boolean {
  try {
    window.localStorage.setItem(scope, JSON.stringify(rows));
    return true;
  } catch {
    return false;
  }
}

export function saveMyTemplate(scope: string, template: MyTemplate): boolean {
  const rows = [
    template,
    ...loadMyTemplates(scope).filter((row) => row.id !== template.id),
  ].slice(0, MY_TEMPLATE_LIMIT);
  return writeMyTemplates(scope, rows);
}

export function renameMyTemplate(
  scope: string,
  id: string,
  name: string,
): boolean {
  const rows = loadMyTemplates(scope);
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0 || name.trim().length === 0) return false;
  rows[index] = { ...rows[index]!, name: name.trim() };
  return writeMyTemplates(scope, rows);
}

export function deleteMyTemplate(scope: string, id: string): boolean {
  return writeMyTemplates(
    scope,
    loadMyTemplates(scope).filter((row) => row.id !== id),
  );
}

export function isStrictMyTemplate(value: unknown): value is MyTemplate {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  const keys = Object.keys(row);
  if (
    keys.length !== MY_TEMPLATE_KEYS.size ||
    keys.some((key) => !MY_TEMPLATE_KEYS.has(key))
  )
    return false;
  return (
    typeof row.id === "string" &&
    row.id.trim().length > 0 &&
    row.id.length <= MY_TEMPLATE_ID_LIMIT &&
    typeof row.name === "string" &&
    row.name.trim().length > 0 &&
    row.name.length <= MY_TEMPLATE_NAME_LIMIT &&
    typeof row.prompt === "string" &&
    row.prompt.trim().length > 0 &&
    row.prompt.length <= MY_TEMPLATE_TEXT_LIMIT &&
    typeof row.materials === "string" &&
    row.materials.length <= MY_TEMPLATE_TEXT_LIMIT &&
    (row.access === "read" ||
      row.access === "write" ||
      row.access === "draft") &&
    (row.network === "none" ||
      row.network === "ask" ||
      row.network === "sources") &&
    (row.mode === "code" || row.mode === "chat") &&
    typeof row.createdAt === "number" &&
    Number.isFinite(row.createdAt) &&
    row.createdAt >= 0
  );
}

/**
 * N94: Export every workspace template shelf owned by this user prefix,
 * keyed by normalized workspace path. Never includes credentials or transcripts.
 */
export function exportMyTemplatesForUser(
  userPrefix: string,
  storage?: Pick<Storage, "getItem" | "key" | "length"> | null,
): Record<string, MyTemplate[]> {
  const result: Record<string, MyTemplate[]> = {};
  try {
    const store =
      storage !== undefined
        ? storage
        : typeof window === "undefined"
          ? null
          : window.localStorage;
    if (!store) return result;
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index);
      if (!key?.startsWith(userPrefix)) continue;
      const workspacePart = key.slice(userPrefix.length);
      let workspace: unknown;
      try {
        workspace = JSON.parse(workspacePart);
      } catch {
        continue;
      }
      if (typeof workspace !== "string" || !workspace) continue;
      const raw = store.getItem(key);
      if (!raw) continue;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      const valid = parsed
        .filter(isStrictMyTemplate)
        .slice(0, MY_TEMPLATE_LIMIT);
      if (valid.length > 0) result[workspace] = valid;
    }
  } catch {
    return {};
  }
  return result;
}

/** Forget: drop every workspace shelf this user has on this server. */
export function clearMyTemplates(userPrefix: string): void {
  try {
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(userPrefix)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
  } catch {
    // Private mode already forgets; nothing to do.
  }
}

/**
 * The home's TaskTemplate shape, so reuse goes through the exact static flow
 * (composer fill, read-only handling). The person wrote one text; it is kept
 * as-is for both languages rather than machine-translated.
 */
export function myTemplateToTaskTemplate(my: MyTemplate): TaskTemplate {
  return {
    id: `my:${my.id}`,
    category: "general",
    access: my.access,
    network: my.network,
    copy: {
      en: {
        title: my.name,
        summary: my.materials,
        materials: my.materials,
        prompt: my.prompt,
        example: "",
      },
      zh: {
        title: my.name,
        summary: my.materials,
        materials: my.materials,
        prompt: my.prompt,
        example: "",
      },
    },
  };
}

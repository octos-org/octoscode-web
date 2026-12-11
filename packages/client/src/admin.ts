import { serverApiUrl, serverFetch } from "./server-url.ts";
import { isRecord } from "./rpc.ts";

/**
 * Core's administration routes (`/api/admin/*`, `/api/auth/*`), the ones the
 * former `/admin/` dashboard used (RFC octos#3456). Core decides every
 * permission: a token that is not an administrator gets 401 from all of them,
 * and changing a role is reserved for the server's admin token itself (403
 * for an administrator who signed in with email).
 *
 * Response bodies are never shown, except the `{ code, message }` Core writes
 * for a rejected request (400/409): those name what to change.
 */
export type AdminFailure =
  | "signed-out"
  | "forbidden"
  | "unsupported"
  | "conflict"
  | "rejected"
  | "failed"
  | "invalid";

export class AdminRequestError extends Error {
  readonly kind: AdminFailure;
  readonly status: number | null;
  /** Core's error code, for a rejected or conflicting request. */
  readonly code: string | null;
  /** Core's own explanation, for a rejected or conflicting request. */
  readonly serverMessage: string | null;

  constructor(
    kind: AdminFailure,
    status: number | null,
    detail: { code?: string; message?: string } = {},
  ) {
    super(
      detail.message ??
        (status === null
          ? `Admin request failed (${kind})`
          : `Admin request failed with HTTP ${status}`),
    );
    this.name = "AdminRequestError";
    this.kind = kind;
    this.status = status;
    this.code = detail.code ?? null;
    this.serverMessage = detail.message ?? null;
  }
}

export interface AdminAccess {
  /** The signed-in user's id (`admin` for the server's admin token). */
  readonly userId: string;
  readonly email: string;
  /** Core's own answer: may this identity use the admin routes? */
  readonly admin: boolean;
  /** Signed in with the server's admin token, not an email account. */
  readonly adminToken: boolean;
}

export interface SignInStatus {
  readonly bootstrapMode: boolean;
  readonly emailLogin: boolean;
  readonly adminTokenLogin: boolean;
  readonly selfRegistration: boolean;
  readonly localSolo: boolean;
}

export type UserRole = "admin" | "user";

export interface AdminUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  readonly createdAt: string;
  readonly lastLoginAt: string | null;
}

export function createAdminCommands(options: {
  endpoint: string;
  token?: string;
  fetch?: typeof fetch;
}) {
  async function call(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    route: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const url = serverApiUrl(options.endpoint, route.split("?")[0]!);
    const query = route.split("?")[1];
    if (query) url.search = query;
    const headers = new Headers({ Accept: "application/json" });
    if (body !== undefined) headers.set("Content-Type", "application/json");
    let response: Response;
    try {
      response = await serverFetch(options, url, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        ...(signal ? { signal } : {}),
      });
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") throw cause;
      throw new AdminRequestError("failed", null);
    }
    if (!response.ok) {
      const kind = failureFor(response.status);
      const detail =
        kind === "rejected" || kind === "conflict"
          ? await errorDetail(response)
          : {};
      throw new AdminRequestError(kind, response.status, detail);
    }
    if (response.status === 204) return null;
    try {
      return await response.json();
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") throw cause;
      throw new AdminRequestError("invalid", response.status);
    }
  }
  const read = <T>(value: T | null): T => {
    if (value === null) throw new AdminRequestError("invalid", null);
    return value;
  };
  const path = (value: string) => encodeURIComponent(value);
  return {
    async access(signal?: AbortSignal): Promise<AdminAccess> {
      return read(parseAccess(await call("GET", "auth/me", undefined, signal)));
    },
    async signIn(signal?: AbortSignal): Promise<SignInStatus> {
      return read(
        parseSignIn(await call("GET", "auth/status", undefined, signal)),
      );
    },
    async users(signal?: AbortSignal): Promise<AdminUser[]> {
      const value = await call("GET", "admin/users", undefined, signal);
      return read(
        isRecord(value) ? parseList(value.users, parseUser, 10_000) : null,
      );
    },
    async setRole(id: string, role: UserRole): Promise<AdminUser> {
      return read(
        parseUser(await call("PATCH", `admin/users/${path(id)}`, { role })),
      );
    },
    /** A one-time login link token for this user; open it as `?login=<token>`. */
    async loginLink(id: string): Promise<string> {
      const value = await call("POST", "admin/users/login-link", {
        user_id: id,
      });
      if (!isRecord(value) || typeof value.token !== "string" || !value.token)
        throw new AdminRequestError("invalid", null);
      return value.token;
    },
    async deleteUser(id: string): Promise<void> {
      await call("DELETE", `admin/users/${path(id)}`);
    },
  };
}

export type AdminCommands = ReturnType<typeof createAdminCommands>;

function failureFor(status: number): AdminFailure {
  // 503: this server keeps no user, setup or audit store.
  if (status === 404 || status === 405 || status === 503) return "unsupported";
  if (status === 401) return "signed-out";
  if (status === 403) return "forbidden";
  if (status === 409) return "conflict";
  if (status === 400 || status === 422) return "rejected";
  return "failed";
}

async function errorDetail(
  response: Response,
): Promise<{ code?: string; message?: string }> {
  try {
    const value: unknown = await response.json();
    if (!isRecord(value)) return {};
    return {
      ...(typeof value.code === "string" && value.code.length <= 80
        ? { code: value.code }
        : {}),
      ...(typeof value.message === "string"
        ? { message: value.message.slice(0, 300) }
        : {}),
    };
  } catch {
    return {};
  }
}

const text = (value: unknown, max = 1_024): string | null =>
  typeof value === "string" && value.length <= max ? value : null;
const optionalText = (value: unknown): string | null | undefined =>
  value === undefined || value === null ? null : (text(value) ?? undefined);

function parseList<T>(
  value: unknown,
  parse: (entry: unknown) => T | null,
  max: number,
): T[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  const items: T[] = [];
  for (const entry of value) {
    const item = parse(entry);
    if (item === null) return null;
    items.push(item);
  }
  return items;
}

export function parseAccess(value: unknown): AdminAccess | null {
  if (!isRecord(value)) return null;
  if (isRecord(value.user)) {
    const userId = text(value.user.id);
    const email = text(value.user.email) ?? "";
    if (!userId) return null;
    const portal = isRecord(value.portal) ? value.portal : null;
    const admin =
      typeof portal?.can_access_admin_portal === "boolean"
        ? portal.can_access_admin_portal
        : value.user.role === "admin";
    return {
      userId,
      email,
      admin,
      adminToken: portal?.kind === "bootstrap_admin",
    };
  }
  const userId = text(value.user_id);
  if (!userId) return null;
  const email = text(value.email) ?? "";
  const admin =
    typeof value.is_admin === "boolean"
      ? value.is_admin
      : value.role === "admin";
  return {
    userId,
    email,
    admin,
    adminToken: value.is_admin_token === true,
  };
}

function parseSignIn(value: unknown): SignInStatus | null {
  if (!isRecord(value)) return null;
  const flag = (field: unknown) => field === true;
  return {
    bootstrapMode: flag(value.bootstrap_mode),
    emailLogin: flag(value.email_login_enabled),
    adminTokenLogin: flag(value.admin_token_login_enabled),
    selfRegistration: flag(value.allow_self_registration),
    localSolo: flag(value.local_solo_enabled),
  };
}

function parseUser(value: unknown): AdminUser | null {
  if (!isRecord(value)) return null;
  const id = text(value.id);
  const email = text(value.email);
  const name = text(value.name);
  const createdAt = text(value.created_at);
  const lastLoginAt = optionalText(value.last_login_at);
  const role =
    value.role === "admin" || value.role === "user" ? value.role : null;
  if (!id || email === null || name === null || !createdAt || !role)
    return null;
  if (lastLoginAt === undefined) return null;
  return { id, email, name, role, createdAt, lastLoginAt };
}

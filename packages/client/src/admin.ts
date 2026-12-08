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

export interface SetupState {
  readonly completedAt: string | null;
  readonly skipped: boolean;
}

export interface SmtpSettings {
  readonly host: string;
  readonly port: number;
  readonly username: string;
  readonly fromAddress: string;
  readonly passwordConfigured: boolean;
  readonly selfRegistration: boolean;
}

export interface SmtpUpdate {
  readonly host: string;
  readonly port: number;
  readonly username: string;
  readonly fromAddress: string;
  /** Omitted keeps the stored password. */
  readonly password?: string;
  readonly selfRegistration: boolean;
}

export type DeploymentMode = "local" | "tenant" | "cloud";
export type UserRole = "admin" | "user";

export interface AdminUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  readonly createdAt: string;
  readonly lastLoginAt: string | null;
}

export interface Invite {
  readonly email: string;
  readonly note: string | null;
  readonly createdAt: string;
  readonly registered: boolean;
  readonly userId: string | null;
}

export interface AuditEntry {
  readonly id: string;
  readonly timestamp: string;
  readonly actor: string;
  readonly action: string;
  readonly targetId: string;
  readonly before: unknown;
  readonly after: unknown;
}

export interface AuditPage {
  readonly entries: readonly AuditEntry[];
  readonly total: number;
  readonly offset: number;
}

export interface AuditQuery {
  readonly actor?: string;
  readonly action?: string;
  readonly from?: string;
  readonly to?: string;
  readonly limit: number;
  readonly offset: number;
}

/** What `POST /api/admin/profiles/{id}/purge` removed. */
export interface PurgeResult {
  readonly filesRemoved: number;
  readonly bytesFreed: number;
}

/** One tool call from `GET /api/admin/audit/activity`. */
export interface ActivityEntry {
  readonly timestamp: string;
  readonly member: string;
  readonly sessionId: string;
  readonly tool: string;
  readonly sites: readonly string[];
  readonly summary: string;
}

export interface ActivityQuery {
  readonly member?: string;
  readonly tool?: string;
  readonly site?: string;
  readonly from?: string;
  readonly to?: string;
  readonly limit: number;
  readonly offset: number;
}

export interface ActivityPage {
  readonly entries: readonly ActivityEntry[];
  readonly total: number;
  readonly offset: number;
  readonly facets: {
    readonly members: readonly string[];
    readonly tools: readonly string[];
    readonly sites: readonly string[];
  };
}

export interface OperatorTask {
  readonly profileId: string;
  readonly sessionId: string;
  readonly taskId: string;
  readonly tool: string;
  readonly state: string;
  readonly error: string | null;
  readonly diagnostic:
    | "terminal-failure"
    | "retryable-failure"
    | "orphaned"
    | "stale"
    | "missing-artifact"
    | null;
}

export interface OperatorTasks {
  readonly tasks: readonly OperatorTask[];
  readonly partial: boolean;
}

export interface SystemMetrics {
  readonly cpu: {
    readonly usagePercent: number;
    readonly cores: number | null;
    readonly brand: string;
  };
  readonly memory: { readonly total: number; readonly used: number };
  readonly swap: { readonly total: number; readonly used: number };
  readonly disks: readonly {
    readonly name: string;
    readonly mountPoint: string;
    readonly total: number;
    readonly used: number;
    readonly fileSystem: string;
  }[];
  readonly processes: readonly {
    readonly pid: number;
    readonly name: string;
    readonly cpuPercent: number;
    readonly memory: number;
  }[];
  readonly platform: {
    readonly hostname: string;
    readonly os: string;
    readonly osVersion: string;
    readonly uptimeSeconds: number;
  };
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
    async tokenRotated(signal?: AbortSignal): Promise<boolean> {
      const value = await call("GET", "admin/token/status", undefined, signal);
      if (!isRecord(value) || typeof value.rotated !== "boolean")
        throw new AdminRequestError("invalid", null);
      return value.rotated;
    },
    async rotateToken(newToken: string): Promise<void> {
      await call("POST", "admin/token/rotate", { new_token: newToken });
    },
    async setupState(signal?: AbortSignal): Promise<SetupState> {
      return read(
        parseSetup(await call("GET", "admin/setup/state", undefined, signal)),
      );
    },
    async finishSetup(): Promise<void> {
      await call("POST", "admin/setup/complete");
    },
    async profiles(offset: number, limit: number, signal?: AbortSignal) {
      const rows = await call(
        "GET",
        `admin/profiles?offset=${offset}&limit=${limit}`,
        undefined,
        signal,
      );
      return read(parseList(rows, parseProfileSummary, limit));
    },
    async createProfile(id: string, name: string) {
      const profile = read(
        parseProfileSummary(await call("POST", "admin/profiles", { id, name })),
      );
      if (profile.id !== id) throw new AdminRequestError("invalid", null);
      return profile;
    },
    async smtp(signal?: AbortSignal): Promise<SmtpSettings> {
      return read(
        parseSmtp(await call("GET", "admin/smtp", undefined, signal)),
      );
    },
    async saveSmtp(update: SmtpUpdate): Promise<void> {
      await call("POST", "admin/smtp", {
        host: update.host,
        port: update.port,
        username: update.username,
        from_address: update.fromAddress,
        ...(update.password === undefined ? {} : { password: update.password }),
        allow_self_registration: update.selfRegistration,
      });
    },
    /** Core sends a test message; `ok: false` carries the mail server's reason. */
    async testSmtp(to: string): Promise<{ ok: boolean; detail: string }> {
      const value = await call("POST", "admin/smtp/test", { to });
      if (!isRecord(value) || typeof value.ok !== "boolean")
        throw new AdminRequestError("invalid", null);
      const detail = value.ok ? value.message : value.error;
      return {
        ok: value.ok,
        detail: typeof detail === "string" ? detail.slice(0, 500) : "",
      };
    },
    async deploymentMode(signal?: AbortSignal): Promise<{
      mode: DeploymentMode;
      detected: DeploymentMode | null;
    }> {
      const [saved, detected] = await Promise.all([
        call("GET", "admin/deployment-mode", undefined, signal),
        call("GET", "admin/deployment-mode/detect", undefined, signal),
      ]);
      const mode = isRecord(saved) ? deploymentMode(saved.mode) : null;
      if (!mode || !isRecord(detected))
        throw new AdminRequestError("invalid", null);
      return { mode, detected: deploymentMode(detected.detected) };
    },
    async saveDeploymentMode(mode: DeploymentMode): Promise<void> {
      await call("POST", "admin/deployment-mode", { mode });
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
    /** The member's redacted data bundle, as the server wrote it. */
    async exportMember(id: string): Promise<unknown> {
      return read(await call("GET", `admin/profiles/${path(id)}/export`));
    },
    async purgeMember(id: string): Promise<PurgeResult> {
      const value = await call("POST", `admin/profiles/${path(id)}/purge`);
      const files = isRecord(value) ? value.files_removed : null;
      const bytes = isRecord(value) ? count(value.bytes_freed) : null;
      return read(
        Array.isArray(files) && bytes !== null
          ? { filesRemoved: files.length, bytesFreed: bytes }
          : null,
      );
    },
    async activity(
      query: ActivityQuery,
      signal?: AbortSignal,
    ): Promise<ActivityPage> {
      const params = new URLSearchParams();
      for (const key of ["member", "tool", "site", "from", "to"] as const) {
        const value = query[key]?.trim();
        if (value) params.set(key, value);
      }
      params.set("limit", String(query.limit));
      params.set("offset", String(query.offset));
      return read(
        parseActivity(
          await call(
            "GET",
            `admin/audit/activity?${params}`,
            undefined,
            signal,
          ),
        ),
      );
    },
    async invites(signal?: AbortSignal): Promise<Invite[]> {
      const value = await call(
        "GET",
        "admin/allowed-emails",
        undefined,
        signal,
      );
      return read(
        isRecord(value) ? parseList(value.entries, parseInvite, 10_000) : null,
      );
    },
    async invite(email: string, note: string): Promise<void> {
      await call("POST", "admin/allowed-emails", {
        email,
        ...(note ? { note } : {}),
      });
    },
    async removeInvite(email: string): Promise<void> {
      await call("DELETE", `admin/allowed-emails/${path(email)}`);
    },
    async audit(query: AuditQuery, signal?: AbortSignal): Promise<AuditPage> {
      const params = new URLSearchParams();
      for (const key of ["actor", "action", "from", "to"] as const) {
        const value = query[key]?.trim();
        if (value) params.set(key, value);
      }
      params.set("limit", String(query.limit));
      params.set("offset", String(query.offset));
      return read(
        parseAudit(
          await call("GET", `admin/audit?${params}`, undefined, signal),
        ),
      );
    },
    async metrics(
      processes: boolean,
      signal?: AbortSignal,
    ): Promise<SystemMetrics> {
      const route = "admin/system/metrics" + (processes ? "?procs=1" : "");
      return read(parseMetrics(await call("GET", route, undefined, signal)));
    },
    async operatorTasks(signal?: AbortSignal): Promise<OperatorTasks> {
      const value = await call(
        "GET",
        "admin/operator/tasks",
        undefined,
        signal,
      );
      if (!isRecord(value) || typeof value.partial !== "boolean") {
        throw new AdminRequestError("invalid", null);
      }
      const tasks = read(parseList(value.tasks, parseOperatorTask, 10_000));
      return { tasks, partial: value.partial };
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
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;

function parseOperatorTask(value: unknown): OperatorTask | null {
  if (!isRecord(value)) return null;
  const profileId = text(value.profile_id);
  const sessionId = text(value.session_id);
  const taskId = text(value.task_id);
  const tool = text(value.tool_name);
  const state = text(value.lifecycle_state);
  if (
    profileId === null ||
    sessionId === null ||
    taskId === null ||
    tool === null ||
    state === null
  )
    return null;
  if (value.error != null && typeof value.error !== "string") return null;
  const error = value.error ?? null;
  return {
    profileId,
    sessionId,
    taskId,
    tool,
    state,
    error,
    diagnostic: operatorTaskDiagnostic(value),
  };
}

function operatorTaskDiagnostic(
  task: Record<string, unknown>,
): OperatorTask["diagnostic"] {
  if (task.child_terminal_state === "terminal_failed")
    return "terminal-failure";
  if (task.child_terminal_state === "retryable_failed")
    return "retryable-failure";
  if (task.child_join_state === "orphaned") return "orphaned";
  if (isRecord(task.derived)) {
    if (task.derived.stale === true) return "stale";
    if (task.derived.missing_artifact === true) return "missing-artifact";
  }
  return null;
}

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

function deploymentMode(value: unknown): DeploymentMode | null {
  return value === "local" || value === "tenant" || value === "cloud"
    ? value
    : null;
}

export function parseAccess(value: unknown): AdminAccess | null {
  if (!isRecord(value) || !isRecord(value.user)) return null;
  const userId = text(value.user.id);
  const email = text(value.user.email) ?? "";
  if (!userId) return null;
  const portal = isRecord(value.portal) ? value.portal : null;
  // Older Cores have no portal: fall back to the role, which Core enforces.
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

function parseSetup(value: unknown): SetupState | null {
  if (!isRecord(value)) return null;
  const completedAt = optionalText(value.wizard_completed_at);
  if (completedAt === undefined) return null;
  return { completedAt, skipped: value.wizard_skipped === true };
}

function parseSmtp(value: unknown): SmtpSettings | null {
  if (!isRecord(value)) return null;
  const host = text(value.host);
  const username = text(value.username);
  const fromAddress = text(value.from_address);
  const port = count(value.port);
  if (host === null || username === null || fromAddress === null || !port)
    return null;
  return {
    host,
    port,
    username,
    fromAddress,
    passwordConfigured: value.password_configured === true,
    selfRegistration: value.allow_self_registration === true,
  };
}

function parseProfileSummary(
  value: unknown,
): { id: string; name: string } | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !value.id ||
    typeof value.name !== "string"
  )
    return null;
  return { id: value.id, name: value.name };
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

function parseInvite(value: unknown): Invite | null {
  if (!isRecord(value)) return null;
  const email = text(value.email);
  const createdAt = text(value.created_at);
  const note = optionalText(value.note);
  const userId = optionalText(value.registered_user_id);
  if (!email || !createdAt || note === undefined || userId === undefined)
    return null;
  return {
    email,
    note,
    createdAt,
    registered: value.registered === true,
    userId,
  };
}

function parseAudit(value: unknown): AuditPage | null {
  if (!isRecord(value)) return null;
  const total = count(value.total);
  const offset = count(value.offset);
  const entries = parseList(
    value.entries,
    (entry): AuditEntry | null => {
      if (!isRecord(entry)) return null;
      const id = text(entry.id);
      const timestamp = text(entry.timestamp);
      const actor = text(entry.actor);
      const action = text(entry.action);
      const targetId = text(entry.target_id);
      if (!id || !timestamp || actor === null || !action || targetId === null)
        return null;
      return {
        id,
        timestamp,
        actor,
        action,
        targetId,
        before: entry.before_summary ?? null,
        after: entry.after_summary ?? null,
      };
    },
    1_000,
  );
  if (total === null || offset === null || !entries) return null;
  return { entries, total, offset };
}

function parseActivity(value: unknown): ActivityPage | null {
  if (!isRecord(value) || !isRecord(value.facets)) return null;
  const total = count(value.total);
  const offset = count(value.offset);
  const names = (list: unknown) =>
    parseList(list, (item) => text(item), 10_000);
  const members = names(value.facets.members);
  const tools = names(value.facets.tools);
  const sites = names(value.facets.sites);
  const entries = parseList(
    value.entries,
    (entry): ActivityEntry | null => {
      if (!isRecord(entry)) return null;
      const timestamp = text(entry.timestamp);
      const tool = text(entry.tool);
      const sites = names(entry.sites ?? []);
      if (!timestamp || !tool || !sites) return null;
      return {
        timestamp,
        member: text(entry.member) ?? text(entry.profile_id) ?? "",
        sessionId: text(entry.session_id) ?? "",
        tool,
        sites,
        summary: text(entry.summary, 4_096) ?? "",
      };
    },
    1_000,
  );
  if (total === null || offset === null || !entries) return null;
  if (!members || !tools || !sites) return null;
  return { entries, total, offset, facets: { members, tools, sites } };
}

function parseMetrics(value: unknown): SystemMetrics | null {
  if (!isRecord(value)) return null;
  const { cpu, memory, swap, platform } = value;
  if (
    !isRecord(cpu) ||
    !isRecord(memory) ||
    !isRecord(swap) ||
    !isRecord(platform)
  )
    return null;
  const disks = parseList(
    value.disks,
    (disk) => {
      if (!isRecord(disk)) return null;
      const total = count(disk.total_bytes);
      const used = count(disk.used_bytes);
      const name = text(disk.name);
      const mountPoint = text(disk.mount_point);
      if (total === null || used === null || name === null || !mountPoint)
        return null;
      return {
        name,
        mountPoint,
        total,
        used,
        fileSystem: text(disk.file_system) ?? "",
      };
    },
    256,
  );
  const processes = parseList(
    value.top_processes ?? [],
    (process) => {
      if (!isRecord(process)) return null;
      const pid = count(process.pid);
      const name = text(process.name);
      const cpuPercent = count(process.cpu_percent);
      const memoryBytes = count(process.memory_bytes);
      if (
        pid === null ||
        name === null ||
        cpuPercent === null ||
        memoryBytes === null
      )
        return null;
      return { pid, name, cpuPercent, memory: memoryBytes };
    },
    1_000,
  );
  const numbers = [
    count(cpu.usage_percent),
    count(memory.total_bytes),
    count(memory.used_bytes),
    count(swap.total_bytes),
    count(swap.used_bytes),
    count(platform.uptime_secs),
  ];
  if (!disks || !processes || numbers.some((number) => number === null))
    return null;
  const [usage, memTotal, memUsed, swapTotal, swapUsed, uptime] =
    numbers as number[];
  const cores = count(cpu.core_count);
  return {
    cpu: {
      usagePercent: usage!,
      cores:
        cores !== null && cores > 0 && Number.isSafeInteger(cores)
          ? cores
          : null,
      brand: text(cpu.brand) ?? "",
    },
    memory: { total: memTotal!, used: memUsed! },
    swap: { total: swapTotal!, used: swapUsed! },
    disks,
    processes,
    platform: {
      hostname: text(platform.hostname) ?? "",
      os: text(platform.os) ?? "",
      osVersion: text(platform.os_version) ?? "",
      uptimeSeconds: uptime!,
    },
  };
}

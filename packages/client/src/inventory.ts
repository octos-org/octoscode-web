import {
  CORE_UI_FEATURES,
  CORE_UI_METHODS,
} from "./generated/core-contract.ts";
import { isRecord } from "./rpc.ts";
import { supportsMethod } from "./interaction.ts";
import type { UiProtocolCapabilities } from "./types.ts";
import {
  APPUI_INVENTORY_METHODS,
  MCP_CONNECTOR_METHODS,
  MCP_CONNECTOR_TEST_METHOD,
  MCP_CHAT_ACCESS,
  MCP_CHAT_FORGET,
  MCP_CHAT_CONSENT_FEATURE,
  MCP_OAUTH_METHODS,
  MCP_OAUTH_EXTENDED_METHODS,
} from "./inventory-methods.ts";

export interface RuntimeTool {
  name: string;
  category: string;
  status: string;
  policy: string;
  aliases: string[];
  backendTool?: string;
  detail?: string;
}
export interface RuntimeTools {
  sessionId: string;
  profileId: string;
  policyId: string;
  tools: RuntimeTool[];
  deferredModelTools?: string[];
}
export { MCP_CHAT_CONSENT_FEATURE } from "./inventory-methods.ts";

interface ChatConnectorAccess {
  enabled: boolean;
  alwaysAllowedTools: string[];
}

export interface RuntimeMcpServer {
  chatAccess?: ChatConnectorAccess;
  id: string;
  displayName?: string;
  transport?: string;
  url?: string;
  status: string;
  enabled: boolean;
  authorization?: string;
  /**
   * The connector's configured OAuth flag (Core #3145). Absent from older
   * servers, which say nothing about whether a connector signs in.
   */
  oauth?: boolean;
  /** Canonical OAuth provider family inferred by the server (e.g. `google`, `github`, `feishu`). */
  oauthProvider?: string;
  /**
   * Server-side OAuth readiness mode:
   * `broker` | `device_code` | `provider` | `env` | `custom_client` | `dcr` | `needs_client_id`.
   */
  oauthReadyMode?: string;
  toolCount: number;
  tools: string[];
  error?: string;
}
/** One operator-configured stdio entry, as projected by the server (T-0056). */
export interface McpStdioAllowlistEntry {
  entryId: string;
  displayName: string;
  description?: string;
}
/**
 * Whether this requester may run connector mutations, judged by the server
 * with the same checks as the mutations themselves (T-0056).
 */
export interface McpManagementAvailability {
  canManage: boolean;
  /** Present when `canManage` is false, e.g. `requires_profile_write`. */
  reason?: string;
}
export interface RuntimeMcp {
  sessionId: string;
  profileId: string;
  servers: RuntimeMcpServer[];
  summary: {
    connected: number;
    connecting: number;
    failed: number;
    disabled: number;
  };
  /** Absent on a server without the T-0056 facts: handle refusals passively. */
  management?: McpManagementAvailability;
  /** Absent on a server without the T-0056 facts; `[]` when none is configured. */
  stdioAllowlist?: McpStdioAllowlistEntry[];
  /**
   * Facts the server sent in a shape this client can't trust (T-0138). Not
   * the same as absent: an older server simply omits them, a broken one must
   * not be mistaken for it.
   */
  invalidFacts?: string[];
}
export interface McpConnectorPatch {
  name?: string;
  url?: string;
  headers?: Record<string, string>;
  clearHeaders?: boolean;
}
export interface McpConnectorTestRequest {
  connectorId?: string;
  url?: string;
  headers?: Record<string, string>;
  clearHeaders?: boolean;
}
export interface McpConnectorTestResult {
  ok: boolean;
  state: "connected" | "auth_required" | "error";
  latencyMs: number;
  toolCount: number;
  tools: string[];
  oauth?: boolean;
  authorization?: string;
  error?: string;
}
/** A connector as the server saved it, which may not be what it is running. */
export interface McpConnectorSaved {
  id: string;
  name: string;
  transport?: string;
  enabled: boolean;
  url?: string;
  /** Whether the connector signs in with OAuth; says nothing about stored tokens. */
  oauth?: boolean;
}
export interface McpConnectorRuntime {
  /**
   * The server keeps its startup config until it restarts. Core sends
   * `effective_from: "next_turn"` alongside this, but turns do not load the
   * change, so this one wins.
   */
  restartRequired: boolean;
  effectiveFrom?: string;
  error?: string;
}
export interface McpConnectorMutation {
  connector?: McpConnectorSaved;
  runtime?: McpConnectorRuntime;
  created: boolean;
  deleted: boolean;
  /** The server already lists this connector, so nothing is waiting to load. */
  listed: boolean;
  /** `mcp/oauth/complete` saved the sign-in. */
  completed?: boolean;
  /** `mcp/oauth/revoke` removed the stored sign-in. */
  revoked?: boolean;
}
/** An OAuth sign-in the server has started and is waiting to complete. */
export interface McpOAuthStart {
  flowId: string;
  /** Where the person signs in. Checked to be a web page before it is used. */
  authorizationUrl: string;
  redirectUri: string;
  /**
   * `web_origin`: the provider sends the person back to this web app.
   * `manual_callback_url`: back to an address nothing answers on, which the
   * person copies into the page.
   * `device_code`: RFC 8628 Device Flow; poll `mcp/oauth/device/poll`.
   */
  completion: string;
  expiresAt?: string;
  userCode?: string;
  verificationUri?: string;
  verificationUriComplete?: string;
  pollIntervalSecs?: number;
  expiresInSecs?: number;
}

export interface McpOAuthDevicePollResult {
  completed: boolean;
  pending: boolean;
  pollIntervalSecs?: number;
  mutation?: McpConnectorMutation;
}

export interface McpOAuthProviderSummary {
  provider: string;
  clientIdMasked: string;
  hasClientSecret: boolean;
}

export interface McpOAuthProviderListResult {
  providers: McpOAuthProviderSummary[];
  brokerEnabled: boolean;
}

const text = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 4096;
const nonempty = (value: unknown): value is string =>
  text(value) && value.length > 0;
const count = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const nullableText = (value: unknown) => value == null || text(value);
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= 10000 && value.every(text);

function sanitizeHeaders(
  headers: Record<string, string> | undefined,
): Record<string, string> | undefined {
  if (!headers) return undefined;
  const out: Record<string, string> = {};
  let hasAny = false;
  for (const [rawKey, rawVal] of Object.entries(headers)) {
    const key = rawKey.trim();
    const val = rawVal.trim();
    if (!key || !val) continue;
    out[key] = val;
    hasAny = true;
  }
  return hasAny ? out : undefined;
}

/** Only projected status fields enter the UI; arbitrary config/secret fields are discarded. */
export function parseRuntimeTools(
  value: unknown,
  sessionId: string,
  profileId: string,
): RuntimeTools | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.tools) ||
    value.tools.length > 10000
  )
    return null;
  // v3-slim: { tools: [{ name, source, description, enabled }] }
  if (value.session_id === undefined && value.policy_id === undefined) {
    const tools: RuntimeTool[] = [];
    for (const row of value.tools) {
      if (!isRecord(row) || !nonempty(row.name)) continue;
      tools.push({
        name: row.name,
        category: nonempty(row.source) ? row.source : "builtin",
        status: row.enabled === false ? "disabled" : "available",
        policy: row.enabled === false ? "deny" : "allow",
        aliases: [],
        ...(text(row.description) ? { detail: row.description } : {}),
      });
    }
    return { sessionId, profileId, policyId: "default", tools };
  }
  if (
    value.session_id !== sessionId ||
    value.profile_id !== profileId ||
    !text(value.policy_id)
  )
    return null;
  const names = new Set<string>();
  const tools: RuntimeTool[] = [];
  for (const row of value.tools) {
    if (
      !isRecord(row) ||
      !nonempty(row.name) ||
      names.has(row.name) ||
      !text(row.category) ||
      !text(row.status) ||
      !text(row.policy) ||
      !strings(row.aliases) ||
      !nullableText(row.backend_tool) ||
      !nullableText(row.detail)
    )
      return null;
    names.add(row.name);
    tools.push({
      name: row.name,
      category: row.category,
      status: row.status,
      policy: row.policy,
      aliases: row.aliases,
      ...(text(row.backend_tool) ? { backendTool: row.backend_tool } : {}),
      ...(text(row.detail) ? { detail: row.detail } : {}),
    });
  }
  const contract = value.coding_tool_contract;
  const deferred = isRecord(contract)
    ? contract.deferred_model_tools
    : undefined;
  if (deferred !== undefined && !strings(deferred)) return null;
  return {
    sessionId,
    profileId,
    policyId: value.policy_id,
    tools,
    ...(deferred === undefined ? {} : { deferredModelTools: deferred }),
  };
}

function parseChatAccess(value: unknown): ChatConnectorAccess | undefined {
  if (
    !isRecord(value) ||
    typeof value.enabled !== "boolean" ||
    !strings(value.always_allowed_tools) ||
    !value.always_allowed_tools.every(nonempty)
  )
    return undefined;
  return {
    enabled: value.enabled,
    alwaysAllowedTools: value.always_allowed_tools,
  };
}

export function supportsChatConnectorConsent(
  caps: UiProtocolCapabilities | undefined,
): boolean {
  return Boolean(
    caps?.supported_features?.includes(MCP_CHAT_CONSENT_FEATURE) &&
    caps.supported_features.includes(CORE_UI_FEATURES.APPROVAL_TYPED_V1) &&
    [
      APPUI_INVENTORY_METHODS.MCP,
      MCP_CHAT_ACCESS,
      MCP_CHAT_FORGET,
      CORE_UI_METHODS.APPROVAL_RESPOND,
    ].every((method) => supportsMethod(caps, method)),
  );
}

export function parseRuntimeMcp(
  value: unknown,
  sessionId: string,
  profileId: string,
): RuntimeMcp | null {
  if (!isRecord(value)) return null;
  // v3-slim: { connectors: [{ connector: { id, profile_id, name, transport, enabled }, state, tools, error }] }
  if (value.servers === undefined && Array.isArray(value.connectors)) {
    const servers: RuntimeMcpServer[] = [];
    const summary = { connected: 0, connecting: 0, failed: 0, disabled: 0 };
    for (const row of value.connectors) {
      if (!isRecord(row) || !isRecord(row.connector)) continue;
      const c = row.connector;
      if (profileId && nonempty(c.profile_id) && c.profile_id !== profileId)
        return null;
      if (!nonempty(c.id)) continue;
      const enabled = c.enabled !== false;
      const rawState = text(row.state)
        ? row.state
        : enabled
          ? "disconnected"
          : "disabled";
      const status =
        rawState === "error"
          ? "failed"
          : rawState === "disconnected"
            ? enabled
              ? "failed"
              : "disabled"
            : rawState;
      if (!enabled || status === "disabled") summary.disabled += 1;
      else if (status === "connected") summary.connected += 1;
      else if (status === "connecting") summary.connecting += 1;
      else summary.failed += 1;
      const toolNames = Array.isArray(row.tools)
        ? row.tools.flatMap((t) =>
            isRecord(t) && nonempty(t.name)
              ? [t.name]
              : typeof t === "string"
                ? [t]
                : [],
          )
        : [];
      const transport =
        isRecord(c.transport) && text(c.transport.type)
          ? c.transport.type
          : text(c.transport)
            ? c.transport
            : undefined;
      const url =
        isRecord(c.transport) && text(c.transport.url)
          ? c.transport.url
          : undefined;
      servers.push({
        id: c.id,
        ...(nonempty(c.name) ? { displayName: c.name } : {}),
        ...(transport ? { transport } : {}),
        ...(url ? { url } : {}),
        ...(typeof row.oauth === "boolean" ? { oauth: row.oauth } : {}),
        ...(text(row.authorization)
          ? { authorization: row.authorization }
          : {}),
        ...(text(row.oauth_provider)
          ? { oauthProvider: row.oauth_provider }
          : {}),
        ...(text(row.oauth_ready_mode)
          ? { oauthReadyMode: row.oauth_ready_mode }
          : {}),
        status,
        enabled,
        toolCount: toolNames.length,
        tools: toolNames,
        ...(text(row.error) ? { error: row.error } : {}),
      });
    }
    return {
      sessionId,
      profileId,
      servers,
      summary,
      management: { canManage: true },
    };
  }
  if (
    value.session_id !== sessionId ||
    value.profile_id !== profileId ||
    !Array.isArray(value.servers) ||
    value.servers.length > 10000 ||
    !isRecord(value.summary)
  )
    return null;
  const summary = value.summary;
  if (
    !count(summary.connected) ||
    !count(summary.connecting) ||
    !count(summary.failed) ||
    !count(summary.disabled)
  )
    return null;
  const ids = new Set<string>();
  const servers: RuntimeMcpServer[] = [];
  for (const row of value.servers) {
    if (
      !isRecord(row) ||
      !nonempty(row.id) ||
      ids.has(row.id) ||
      !text(row.status) ||
      !count(row.tool_count) ||
      !strings(row.tools) ||
      !nullableText(row.display_name) ||
      !nullableText(row.transport) ||
      (row.enabled !== undefined && typeof row.enabled !== "boolean") ||
      (row.oauth !== undefined && typeof row.oauth !== "boolean") ||
      !nullableText(row.authorization) ||
      !nullableText(row.error)
    )
      return null;
    ids.add(row.id);
    const chatAccess = parseChatAccess(row.chat_access);
    if (row.chat_access !== undefined && !chatAccess) return null;
    servers.push({
      ...(chatAccess ? { chatAccess } : {}),
      id: row.id,
      status: row.status,
      enabled: row.enabled === undefined ? true : row.enabled,
      toolCount: row.tool_count,
      tools: row.tools,
      ...(text(row.display_name) ? { displayName: row.display_name } : {}),
      ...(text(row.transport) ? { transport: row.transport } : {}),
      ...(text(row.authorization) ? { authorization: row.authorization } : {}),
      ...(typeof row.oauth === "boolean" ? { oauth: row.oauth } : {}),
      ...(text(row.oauth_provider)
        ? { oauthProvider: row.oauth_provider }
        : {}),
      ...(text(row.oauth_ready_mode)
        ? { oauthReadyMode: row.oauth_ready_mode }
        : {}),
      ...(text(row.error) ? { error: row.error } : {}),
    });
  }
  // Absent facts mean an older server; present but malformed ones are
  // reported, never silently treated as absent.
  const invalidFacts: string[] = [];
  let management: McpManagementAvailability | undefined;
  if (value.can_manage !== undefined) {
    const parsed = parseManagement(value);
    if (parsed) management = parsed;
    else invalidFacts.push("can_manage");
  }
  let stdioAllowlist: McpStdioAllowlistEntry[] | undefined;
  if (value.stdio_allowlist !== undefined) {
    const parsed = parseStdioAllowlist(value.stdio_allowlist);
    if (parsed) stdioAllowlist = parsed;
    else invalidFacts.push("stdio_allowlist");
  }
  return {
    sessionId,
    profileId,
    servers,
    summary: {
      connected: summary.connected,
      connecting: summary.connecting,
      failed: summary.failed,
      disabled: summary.disabled,
    },
    ...(management ? { management } : {}),
    ...(stdioAllowlist ? { stdioAllowlist } : {}),
    ...(invalidFacts.length ? { invalidFacts } : {}),
  };
}

/** Null when `can_manage` or its reason has the wrong shape. */
function parseManagement(
  value: Record<string, unknown>,
): McpManagementAvailability | null {
  if (typeof value.can_manage !== "boolean") return null;
  if (value.can_manage) return { canManage: true };
  const reason = value.manage_unavailable_reason;
  if (reason === undefined) return { canManage: false };
  if (!nonempty(reason) || reason.length > 128) return null;
  return { canManage: false, reason };
}

/** Only id, label and description enter the UI; nothing else is copied. */
function parseStdioAllowlist(value: unknown): McpStdioAllowlistEntry[] | null {
  if (!Array.isArray(value) || value.length > 1000) return null;
  const ids = new Set<string>();
  const entries: McpStdioAllowlistEntry[] = [];
  for (const row of value) {
    if (
      !isRecord(row) ||
      !nonempty(row.entry_id) ||
      ids.has(row.entry_id) ||
      !nullableText(row.display_name) ||
      !nullableText(row.description)
    )
      return null;
    ids.add(row.entry_id);
    entries.push({
      entryId: row.entry_id,
      displayName: nonempty(row.display_name) ? row.display_name : row.entry_id,
      ...(nonempty(row.description) ? { description: row.description } : {}),
    });
  }
  return entries;
}

/**
 * Only projected fields enter the UI. The mutation already happened, so a shape
 * this client can't read yields no connector instead of an error.
 */
export function parseMcpConnectorMutation(
  value: unknown,
): McpConnectorMutation {
  if (!isRecord(value))
    return { created: false, deleted: false, listed: false };
  const connector = parseSavedConnector(value.connector);
  const runtime = parseConnectorRuntime(value.runtime);
  return {
    ...(connector ? { connector } : {}),
    ...(runtime ? { runtime } : {}),
    created:
      value.created === true ||
      (value.created === undefined && connector !== null),
    deleted:
      value.deleted === true ||
      (value.deleted === undefined &&
        value.ok === true &&
        connector === null &&
        value.enabled === undefined &&
        value.status === undefined),
    listed: isRecord(value.status) || nonempty(value.status),
    ...(value.completed === true ? { completed: true } : {}),
    ...(value.revoked === true ? { revoked: true } : {}),
  };
}

/**
 * The sign-in page is opened in a window, so only a web page is accepted:
 * https, or http on this computer for a local test server.
 */
export function parseMcpOAuthStart(value: unknown): McpOAuthStart | null {
  if (
    !isRecord(value) ||
    !nonempty(value.flow_id) ||
    !nonempty(value.authorization_url) ||
    !nonempty(value.completion) ||
    !webPage(value.authorization_url)
  )
    return null;
  const isDeviceCode = value.completion === "device_code";
  const redirectUri = text(value.redirect_uri) ? value.redirect_uri : "";
  if (!isDeviceCode && !nonempty(redirectUri)) return null;
  return {
    flowId: value.flow_id,
    authorizationUrl: value.authorization_url,
    redirectUri,
    completion: value.completion,
    ...(nonempty(value.expires_at) ? { expiresAt: value.expires_at } : {}),
    ...(nonempty(value.user_code) ? { userCode: value.user_code } : {}),
    ...(nonempty(value.verification_uri) && webPage(value.verification_uri)
      ? { verificationUri: value.verification_uri }
      : {}),
    ...(nonempty(value.verification_uri_complete) &&
    webPage(value.verification_uri_complete)
      ? { verificationUriComplete: value.verification_uri_complete }
      : {}),
    ...(count(value.poll_interval_secs)
      ? { pollIntervalSecs: value.poll_interval_secs }
      : {}),
    ...(count(value.expires_in_secs)
      ? { expiresInSecs: value.expires_in_secs }
      : {}),
  };
}

function webPage(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (url.protocol === "https:") return true;
  return (
    url.protocol === "http:" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
  );
}

/** All four, or none: a sign-in that can start must be able to finish and stop. */
export function supportsMcpOAuth(
  capabilities: UiProtocolCapabilities | undefined,
): boolean {
  return Object.values(MCP_OAUTH_METHODS).every((method) =>
    supportsMethod(capabilities, method),
  );
}

function parseSavedConnector(value: unknown): McpConnectorSaved | null {
  if (!isRecord(value) || !nonempty(value.id)) return null;
  const name = nonempty(value.name) ? value.name : value.display_name;
  if (!nonempty(name) || typeof value.enabled !== "boolean") return null;
  const nestedTransport = isRecord(value.transport) ? value.transport : null;
  const transport = nonempty(value.transport)
    ? value.transport
    : nestedTransport && nonempty(nestedTransport.type)
      ? nestedTransport.type
      : undefined;
  const url = nonempty(value.url)
    ? value.url
    : nestedTransport && nonempty(nestedTransport.url)
      ? nestedTransport.url
      : undefined;
  return {
    id: value.id,
    name,
    enabled: value.enabled,
    ...(transport ? { transport } : {}),
    ...(url ? { url } : {}),
    ...(typeof value.oauth === "boolean" ? { oauth: value.oauth } : {}),
  };
}

function parseConnectorRuntime(value: unknown): McpConnectorRuntime | null {
  if (!isRecord(value) || typeof value.restart_required !== "boolean")
    return null;
  return {
    restartRequired: value.restart_required,
    ...(nonempty(value.effective_from)
      ? { effectiveFrom: value.effective_from }
      : {}),
    ...(nonempty(value.runtime_error) ? { error: value.runtime_error } : {}),
  };
}

/**
 * Core #2912 omits `mcp.connector.manage.v1` from SessionOpened's
 * supported_features even when negotiated. Keep requesting the feature, but
 * treat the five advertised methods as the availability contract.
 */
export function supportsMcpConnectorManagement(
  capabilities: UiProtocolCapabilities | undefined,
): boolean {
  return Object.values(MCP_CONNECTOR_METHODS).every((method) =>
    supportsMethod(capabilities, method),
  );
}

export function supportsMcpConnectorTest(
  capabilities: UiProtocolCapabilities | undefined,
): boolean {
  return supportsMethod(capabilities, MCP_CONNECTOR_TEST_METHOD);
}

function parseMcpConnectorTestResult(
  value: unknown,
): McpConnectorTestResult | null {
  if (!isRecord(value) || typeof value.ok !== "boolean") return null;
  const rawState = value.state;
  const state: McpConnectorTestResult["state"] =
    rawState === "connected" ||
    rawState === "auth_required" ||
    rawState === "error"
      ? rawState
      : value.ok
        ? "connected"
        : "error";
  const rawTools = Array.isArray(value.tools) ? value.tools : [];
  const tools: string[] = [];
  for (const item of rawTools) {
    if (typeof item === "string" && item.trim()) {
      tools.push(item.trim());
    } else if (isRecord(item) && typeof item.name === "string" && item.name.trim()) {
      tools.push(item.name.trim());
    }
  }
  const latencyMs =
    typeof value.latency_ms === "number" && Number.isFinite(value.latency_ms)
      ? Math.max(0, Math.round(value.latency_ms))
      : 0;
  const toolCount =
    typeof value.tool_count === "number" && Number.isSafeInteger(value.tool_count)
      ? Math.max(0, value.tool_count)
      : tools.length;
  return {
    ok: value.ok,
    state,
    latencyMs,
    toolCount,
    tools,
    ...(typeof value.oauth === "boolean" ? { oauth: value.oauth } : {}),
    ...(nonempty(value.authorization)
      ? { authorization: value.authorization }
      : {}),
    ...(nonempty(value.error) ? { error: value.error } : {}),
  };
}

export function createInventoryCommands(
  client: { request(method: string, params: unknown): Promise<unknown> },
  sessionId: string,
  profileId: string,
  capabilities: UiProtocolCapabilities,
  /** Octos 3.0 names a connector by `id` and takes its transport whole. */
  slim = false,
) {
  function available(method: string) {
    if (!supportsMethod(capabilities, method))
      throw new Error(`${method} is not advertised by this server`);
    // Only the slim profile inventory is readable before session/open.
    if (slim && !sessionId && method === APPUI_INVENTORY_METHODS.MCP) return;
    if (!sessionId || !profileId)
      throw new Error("A confirmed session and profile are required");
  }
  function managementAvailable(method: string) {
    // Core #2912: the method advertisement is authoritative; the negotiated
    // feature is omitted from SessionOpened's supported_features response.
    if (!supportsMethod(capabilities, method))
      throw new Error(`${method} is not advertised by this server`);
    if (!sessionId || !profileId)
      throw new Error("A confirmed session and profile are required");
  }
  async function mcp(): Promise<RuntimeMcp> {
    available(APPUI_INVENTORY_METHODS.MCP);
    const value = await client.request(APPUI_INVENTORY_METHODS.MCP, {
      ...(sessionId && { session_id: sessionId }),
      ...(profileId && { profile_id: profileId }),
      include_disabled: true,
    });
    const result = parseRuntimeMcp(value, sessionId, profileId);
    if (!result) throw new Error("Invalid or wrong-scope MCP status");
    return result;
  }
  async function changeChatAccess(
    method: string,
    connectorId: string,
    change: Record<string, unknown>,
  ) {
    available(method);
    if (!supportsChatConnectorConsent(capabilities) || !nonempty(connectorId))
      throw new Error("Chat connector access is unavailable");
    const response = await client.request(method, {
      session_id: sessionId,
      connector_id: connectorId,
      ...change,
    });
    const access =
      isRecord(response) &&
      response.session_id === sessionId &&
      response.connector_id === connectorId
        ? parseChatAccess(response.chat_access)
        : undefined;
    if (!access)
      throw new Error("Invalid or wrong-scope Chat connector response");
    return access;
  }
  function target(connectorId: string) {
    return slim
      ? { id: connectorId }
      : { session_id: sessionId, connector_id: connectorId };
  }
  async function manage(
    method: string,
    params: Record<string, unknown>,
  ): Promise<McpConnectorMutation> {
    managementAvailable(method);
    // finish_mutation returns one mutated server (or null), not a full
    // mcp/status/list payload; read the inventory with mcp() afterwards. They
    // stay apart because a failed read must not hide a save that went through.
    return parseMcpConnectorMutation(await client.request(method, params));
  }
  return {
    async tools(): Promise<RuntimeTools> {
      available(APPUI_INVENTORY_METHODS.TOOLS);
      const value = await client.request(APPUI_INVENTORY_METHODS.TOOLS, {
        session_id: sessionId,
        profile_id: profileId,
        include_denied: true,
      });
      const result = parseRuntimeTools(value, sessionId, profileId);
      if (!result) throw new Error("Invalid or wrong-scope tool status");
      return result;
    },
    mcp,
    setChatConnectorAccess(connectorId: string, enabled: boolean) {
      return changeChatAccess(MCP_CHAT_ACCESS, connectorId, { enabled });
    },
    forgetChatConnectorTool(connectorId: string, toolName: string) {
      return changeChatAccess(MCP_CHAT_FORGET, connectorId, {
        tool_name: toolName,
      });
    },
    async createHttpConnector(
      name: string,
      url: string,
      headers?: Record<string, string>,
    ): Promise<McpConnectorMutation> {
      if (!nonempty(name) || !nonempty(url))
        throw new Error("A connector name and URL are required");
      const cleanHeaders = sanitizeHeaders(headers);
      return manage(
        MCP_CONNECTOR_METHODS.CREATE,
        slim
          ? {
              profile_id: profileId,
              name,
              transport: {
                type: "http",
                url,
                ...(cleanHeaders ? { headers: cleanHeaders } : {}),
              },
            }
          : {
              session_id: sessionId,
              connector: {
                transport: "http",
                name,
                url,
                ...(cleanHeaders ? { headers: cleanHeaders } : {}),
              },
            },
      );
    },
    /** Stdio takes only an operator allowlist entry, never a command. */
    async createStdioConnector(
      name: string,
      allowlistEntryId: string,
    ): Promise<McpConnectorMutation> {
      if (!nonempty(name) || !nonempty(allowlistEntryId))
        throw new Error("A connector name and allowlist entry are required");
      return manage(MCP_CONNECTOR_METHODS.CREATE, {
        session_id: sessionId,
        connector: {
          transport: "stdio",
          name,
          allowlist_entry_id: allowlistEntryId,
        },
      });
    },
    async updateConnector(
      connectorId: string,
      patch: McpConnectorPatch,
    ): Promise<McpConnectorMutation> {
      const cleanHeaders = sanitizeHeaders(patch.headers);
      if (
        !nonempty(connectorId) ||
        !isRecord(patch) ||
        (patch.name !== undefined && !nonempty(patch.name)) ||
        (patch.url !== undefined && !nonempty(patch.url))
      )
        throw new Error("A valid connector id and patch are required");
      const name = patch.name === undefined ? {} : { name: patch.name };
      const hasTransportUpdate =
        patch.url !== undefined ||
        cleanHeaders !== undefined ||
        patch.clearHeaders === true;
      return manage(
        MCP_CONNECTOR_METHODS.UPDATE,
        slim
          ? {
              id: connectorId,
              ...name,
              ...(hasTransportUpdate && patch.url !== undefined
                ? {
                    transport: {
                      type: "http",
                      url: patch.url,
                      ...(cleanHeaders ? { headers: cleanHeaders } : {}),
                    },
                  }
                : {}),
              ...(patch.clearHeaders ? { clear_headers: true } : {}),
            }
          : {
              session_id: sessionId,
              connector_id: connectorId,
              patch: {
                ...name,
                ...(patch.url === undefined ? {} : { url: patch.url }),
                ...(cleanHeaders ? { headers: cleanHeaders } : {}),
                ...(patch.clearHeaders ? { clear_headers: true } : {}),
              },
            },
      );
    },
    async deleteConnector(connectorId: string): Promise<McpConnectorMutation> {
      if (!nonempty(connectorId)) throw new Error("A connector id is required");
      return manage(MCP_CONNECTOR_METHODS.DELETE, target(connectorId));
    },
    async setConnectorEnabled(
      connectorId: string,
      enabled: boolean,
    ): Promise<McpConnectorMutation> {
      if (!nonempty(connectorId) || typeof enabled !== "boolean")
        throw new Error("A connector id and enabled state are required");
      return manage(MCP_CONNECTOR_METHODS.SET_ENABLED, {
        ...target(connectorId),
        enabled,
      });
    },
    async reconnectConnector(
      connectorId: string,
    ): Promise<McpConnectorMutation> {
      if (!nonempty(connectorId)) throw new Error("A connector id is required");
      return manage(MCP_CONNECTOR_METHODS.RECONNECT, target(connectorId));
    },
    async testConnector(
      request: McpConnectorTestRequest,
    ): Promise<McpConnectorTestResult> {
      const id = nonempty(request.connectorId) ? request.connectorId : undefined;
      const url = nonempty(request.url) ? request.url : undefined;
      const cleanHeaders = sanitizeHeaders(request.headers);
      if (!id && !url)
        throw new Error("A connector id or HTTP URL is required to test");
      if (supportsMethod(capabilities, MCP_CONNECTOR_TEST_METHOD)) {
        managementAvailable(MCP_CONNECTOR_TEST_METHOD);
        const raw = await client.request(MCP_CONNECTOR_TEST_METHOD, {
          ...(id ? { id } : {}),
          ...(url
            ? {
                transport: {
                  type: "http",
                  url,
                  ...(cleanHeaders ? { headers: cleanHeaders } : {}),
                },
              }
            : {}),
          ...(request.clearHeaders ? { clear_headers: true } : {}),
        });
        const parsed = parseMcpConnectorTestResult(raw);
        if (!parsed) throw new Error("Invalid connector test result");
        return parsed;
      }
      if (!id)
        throw new Error(
          `${MCP_CONNECTOR_TEST_METHOD} is not advertised by this server`,
        );
      // Graceful fallback for older servers without mcp/connector/test: time a reconnect probe.
      const started = Date.now();
      await manage(MCP_CONNECTOR_METHODS.RECONNECT, target(id));
      const latencyMs = Math.max(0, Date.now() - started);
      const status = await mcp();
      const row = status.servers.find((s) => s.id === id);
      if (!row) {
        return {
          ok: false,
          state: "error",
          latencyMs,
          toolCount: 0,
          tools: [],
          error: "Connector not found after reconnect",
        };
      }
      const authRequired =
        row.authorization === "required" ||
        (row.oauth === true && row.status !== "connected");
      return {
        ok: row.status === "connected",
        state:
          row.status === "connected"
            ? "connected"
            : authRequired
              ? "auth_required"
              : "error",
        latencyMs,
        toolCount: row.toolCount,
        tools: row.tools,
        ...(row.oauth !== undefined ? { oauth: row.oauth } : {}),
        ...(row.authorization ? { authorization: row.authorization } : {}),
        ...(row.error ? { error: row.error } : {}),
      };
    },
    /** Without a return address the server falls back to a pasted callback. */
    async startOAuth(
      connectorId: string,
      redirectUri?: string,
      credentials?: { clientId?: string; clientSecret?: string },
    ): Promise<McpOAuthStart> {
      if (
        !nonempty(connectorId) ||
        (redirectUri !== undefined && !nonempty(redirectUri))
      )
        throw new Error("A connector id is required");
      managementAvailable(MCP_OAUTH_METHODS.START);
      const clientId = credentials?.clientId?.trim();
      const clientSecret = credentials?.clientSecret?.trim();
      const result = parseMcpOAuthStart(
        await client.request(MCP_OAUTH_METHODS.START, {
          session_id: sessionId,
          connector_id: connectorId,
          ...(redirectUri === undefined ? {} : { redirect_uri: redirectUri }),
          ...(clientId ? { client_id: clientId } : {}),
          ...(clientSecret ? { client_secret: clientSecret } : {}),
        }),
      );
      if (!result) throw new Error("Invalid OAuth start result");
      return result;
    },
    async completeOAuth(
      flowId: string,
      callbackUrl: string,
    ): Promise<McpConnectorMutation> {
      if (!nonempty(flowId) || !nonempty(callbackUrl))
        throw new Error("A sign-in and its return address are required");
      return manage(MCP_OAUTH_METHODS.COMPLETE, {
        session_id: sessionId,
        flow_id: flowId,
        callback_url: callbackUrl,
      });
    },
    async cancelOAuth(flowId: string): Promise<void> {
      if (!nonempty(flowId)) throw new Error("A sign-in is required");
      managementAvailable(MCP_OAUTH_METHODS.CANCEL);
      await client.request(MCP_OAUTH_METHODS.CANCEL, {
        session_id: sessionId,
        flow_id: flowId,
      });
    },
    async revokeOAuth(connectorId: string): Promise<McpConnectorMutation> {
      if (!nonempty(connectorId)) throw new Error("A connector id is required");
      return manage(MCP_OAUTH_METHODS.REVOKE, {
        session_id: sessionId,
        connector_id: connectorId,
      });
    },
    async pollDeviceOAuth(flowId: string): Promise<McpOAuthDevicePollResult> {
      if (!nonempty(flowId)) throw new Error("A sign-in is required");
      managementAvailable(MCP_OAUTH_EXTENDED_METHODS.DEVICE_POLL);
      const raw = await client.request(MCP_OAUTH_EXTENDED_METHODS.DEVICE_POLL, {
        session_id: sessionId,
        flow_id: flowId,
      });
      if (!isRecord(raw))
        return { completed: false, pending: true, pollIntervalSecs: 5 };
      const completed = raw.completed === true;
      const pending = raw.pending === true || !completed;
      return {
        completed,
        pending,
        ...(count(raw.poll_interval_secs)
          ? { pollIntervalSecs: raw.poll_interval_secs }
          : {}),
        ...(completed ? { mutation: parseMcpConnectorMutation(raw) } : {}),
      };
    },
    async listOAuthProviders(): Promise<McpOAuthProviderListResult> {
      managementAvailable(MCP_OAUTH_EXTENDED_METHODS.PROVIDER_LIST);
      const raw = await client.request(
        MCP_OAUTH_EXTENDED_METHODS.PROVIDER_LIST,
        {},
      );
      const providers: McpOAuthProviderSummary[] = [];
      if (isRecord(raw) && Array.isArray(raw.providers)) {
        for (const item of raw.providers) {
          if (!isRecord(item) || !nonempty(item.provider)) continue;
          providers.push({
            provider: item.provider,
            clientIdMasked: text(item.client_id_hint)
              ? item.client_id_hint
              : text(item.client_id_masked)
                ? item.client_id_masked
                : "",
            hasClientSecret:
              item.has_secret === true || item.has_client_secret === true,
          });
        }
      }
      return {
        providers,
        brokerEnabled: isRecord(raw) && raw.broker_enabled === true,
      };
    },
    async setOAuthProvider(params: {
      provider: string;
      clientId?: string;
      clientSecret?: string;
      credentialsJson?: string;
    }): Promise<McpOAuthProviderSummary[]> {
      if (!nonempty(params.provider))
        throw new Error("An OAuth provider is required");
      managementAvailable(MCP_OAUTH_EXTENDED_METHODS.PROVIDER_SET);
      const raw = await client.request(
        MCP_OAUTH_EXTENDED_METHODS.PROVIDER_SET,
        {
          provider: params.provider,
          ...(params.clientId?.trim()
            ? { client_id: params.clientId.trim() }
            : {}),
          ...(params.clientSecret?.trim()
            ? { client_secret: params.clientSecret.trim() }
            : {}),
          ...(params.credentialsJson?.trim()
            ? { credentials_json: params.credentialsJson.trim() }
            : {}),
        },
      );
      const providers: McpOAuthProviderSummary[] = [];
      if (isRecord(raw) && Array.isArray(raw.providers)) {
        for (const item of raw.providers) {
          if (!isRecord(item) || !nonempty(item.provider)) continue;
          providers.push({
            provider: item.provider,
            clientIdMasked: text(item.client_id_hint)
              ? item.client_id_hint
              : text(item.client_id_masked)
                ? item.client_id_masked
                : "",
            hasClientSecret:
              item.has_secret === true || item.has_client_secret === true,
          });
        }
      }
      return providers;
    },
    async deleteOAuthProvider(provider: string): Promise<boolean> {
      if (!nonempty(provider)) throw new Error("An OAuth provider is required");
      managementAvailable(MCP_OAUTH_EXTENDED_METHODS.PROVIDER_DELETE);
      const raw = await client.request(
        MCP_OAUTH_EXTENDED_METHODS.PROVIDER_DELETE,
        { provider },
      );
      return isRecord(raw) && raw.deleted === true;
    },
  };
}

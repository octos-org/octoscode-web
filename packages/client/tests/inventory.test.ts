import { expect, it, vi } from "vitest";
import {
  parseMcpConnectorMutation as mutation,
  parseMcpOAuthStart as parseStart,
  parseRuntimeMcp,
  createInventoryCommands,
  supportsMcpConnectorManagement as manageable,
} from "../src/inventory.ts";
import {
  MCP_OAUTH_METHODS as oauth,
  APPUI_INVENTORY_METHODS as status,
  MCP_CONNECTOR_MANAGE_V1,
  MCP_CONNECTOR_METHODS as manage,
} from "../src/inventory-methods.ts";
import { APPUI_SKILL_METHODS as skill } from "../src/skill-methods.ts";
import { createSkillCommands } from "../src/skills.ts";
import { makeCaps } from "./fixtures/caps.ts";
import {
  started,
  created,
  connector,
  id,
  completed,
  revoked,
} from "../../../test-fixtures/connectors.ts";

const session_id = "s1";
const profile_id = "p1";
const scope = { session_id, profile_id };
const target = { session_id, connector_id: id };
const summary = { connected: 0, connecting: 0, failed: 0, disabled: 0 };
const empty = { ...scope, servers: [], summary };
const methods = [...Object.values(manage), status.MCP];
const management = makeCaps({ methods, features: [MCP_CONNECTOR_MANAGE_V1] });
const signIn = makeCaps({
  methods: [...methods, ...Object.values(oauth)],
  features: [MCP_CONNECTOR_MANAGE_V1],
});
const url = "https://docs.example/mcp";
const unadvertised = "not advertised";

function inventory(caps = management) {
  const request = vi.fn();
  const commands = createInventoryCommands(
    { request },
    session_id,
    profile_id,
    caps,
  );
  return { request, commands };
}

it("only reads slim profile inventory before opening a session", async () => {
  const caps = makeCaps({
    methods: [status.MCP, skill.SLIM_LIST, skill.SLIM_REMOVE, manage.CREATE],
  });
  const request = vi
    .fn()
    .mockResolvedValueOnce({ connectors: [] })
    .mockResolvedValueOnce({ skills: [] });
  const open = (slim: boolean) =>
    createInventoryCommands({ request }, "", "", caps, slim);
  const api = open(true);
  const skills = createSkillCommands({ request }, "", caps);
  expect((await api.mcp()).servers).toEqual([]);
  expect(await skills.list()).toEqual([]);
  await expect(api.createHttpConnector("search", url)).rejects.toThrow(
    "confirmed session",
  );
  await expect(skills.remove("research")).rejects.toThrow("confirmed profile");
  await expect(open(false).mcp()).rejects.toThrow("confirmed session");
  expect(request.mock.calls).toEqual([
    [status.MCP, { include_disabled: true }],
    [skill.SLIM_LIST, {}],
  ]);
});

it("projects management status without connector configuration or secrets", () => {
  const safe = {
    id,
    status: "disabled",
    enabled: false,
    authorization: "required",
    tools: [],
  };
  const server = {
    ...safe,
    tool_count: 0,
    url: "https://private.example",
    config: { client_secret: "secret-token" },
    access_token: "secret-token",
  };
  const row = {
    ...scope,
    servers: [server],
    summary: { ...summary, disabled: 1 },
  };
  const result = parseRuntimeMcp(row, session_id, profile_id);
  expect(result?.servers).toEqual([{ ...safe, toolCount: 0 }]);
  expect(JSON.stringify(result)).not.toMatch(/private\.example|secret-token/);
});

it("rejects other profiles, malformed nullable fields and unsafe counts", () => {
  const parse = (value: unknown) =>
    parseRuntimeMcp(value, session_id, profile_id);
  const foreign = { id: "1", profile_id: "p2" };
  expect(parse({ connectors: [{ connector: foreign }] })).toBeNull();
  const server = { id, status: "failed", tool_count: 0, tools: [] };
  for (const fields of [
    { display_name: {} },
    { enabled: "false" },
    { authorization: {} },
    { chat_access: { enabled: true, always_allowed_tools: "all" } },
  ]) {
    expect(parse({ ...empty, servers: [{ ...server, ...fields }] })).toBeNull();
  }
  expect(
    parse({ ...empty, summary: { ...summary, connected: 2 ** 54 } }),
  ).toBeNull();
});

it("checks advertised status methods and validates the response scope", async () => {
  const request = vi.fn().mockResolvedValue({
    ...empty,
    profile_id: "wrong",
    policy_id: "profile",
    tools: [],
  });
  const read = (methods: string[]) =>
    createInventoryCommands(
      { request },
      session_id,
      profile_id,
      makeCaps({ methods }),
    );
  await expect(read([]).tools()).rejects.toThrow(unadvertised);
  expect(request).not.toHaveBeenCalled();
  const tools = read([status.TOOLS]);
  await expect(tools.tools()).rejects.toThrow("wrong-scope");
  await expect(tools.mcp()).rejects.toThrow(unadvertised);
  const mcp = read([status.MCP]);
  await expect(mcp.mcp()).rejects.toThrow("wrong-scope");
  request.mockResolvedValueOnce(empty);
  await expect(mcp.mcp()).resolves.toMatchObject({
    sessionId: session_id,
    profileId: profile_id,
  });
  const call = [status.MCP, { ...scope, include_disabled: true }];
  expect(request.mock.calls).toEqual([
    [status.TOOLS, { ...scope, include_denied: true }],
    call,
    call,
  ]);
});

it("rejects chat grants for a different session or connector", async () => {
  const { commands, request } = inventory(
    makeCaps({
      features: ["approval.typed.v1", "mcp.chat_consent.v1"],
      methods: [
        status.MCP,
        "mcp/chat/set_access",
        "mcp/chat/forget_tool",
        "approval/respond",
      ],
    }),
  );
  const connector_id = "sqlite";
  const response = {
    session_id,
    connector_id,
    chat_access: { enabled: true, always_allowed_tools: ["read_query"] },
  };
  const grant = () => commands.setChatConnectorAccess(connector_id, true);
  for (const foreign of [{ session_id: "other" }, { connector_id: "other" }]) {
    request.mockResolvedValueOnce({ ...response, ...foreign });
    await expect(grant()).rejects.toThrow("wrong-scope");
  }
  request.mockResolvedValueOnce(response);
  await expect(grant()).resolves.toEqual({
    enabled: true,
    alwaysAllowedTools: ["read_query"],
  });
  expect(request).toHaveBeenLastCalledWith("mcp/chat/set_access", {
    session_id,
    connector_id,
    enabled: true,
  });
});

it("sends exact connector mutations without listing, accepting only allowlisted stdio entries", async () => {
  const { request, commands } = inventory();
  request.mockImplementation(async (method) => ({
    status: method === manage.DELETE ? null : { id },
  }));
  const patch = { name: "Renamed" };
  await commands.createHttpConnector("Docs", url);
  await commands.updateConnector(id, patch);
  await commands.deleteConnector(id);
  await commands.setConnectorEnabled(id, false);
  await commands.reconnectConnector(id);
  await commands.createStdioConnector("Shared files", "local-fs");
  await expect(commands.createStdioConnector("Files", "")).rejects.toThrow(
    /allowlist entry/,
  );
  const create = (connector: object) => [
    manage.CREATE,
    { session_id, connector },
  ];
  expect(request.mock.calls).toEqual([
    create({ transport: "http", name: "Docs", url }),
    [manage.UPDATE, { ...target, patch }],
    [manage.DELETE, target],
    [manage.SET_ENABLED, { ...target, enabled: false }],
    [manage.RECONNECT, target],
    create({
      transport: "stdio",
      name: "Shared files",
      allowlist_entry_id: "local-fs",
    }),
  ]);
});

it("decodes Core's create result and reports runtime rebuild failures", async () => {
  const { commands, request } = inventory();
  request.mockResolvedValueOnce(created);
  const result = await commands.createHttpConnector(
    connector.name,
    connector.url,
  );
  const runtime = { restartRequired: true, effectiveFrom: "next_turn" };
  expect(result).toEqual({
    connector,
    runtime,
    created: true,
    deleted: false,
    listed: false,
  });
  const rebuild = {
    restart_required: false,
    effective_from: "next_turn",
    runtime_error: "rebuild failed",
  };
  expect(mutation({ status: { id }, runtime: rebuild, deleted: true })).toEqual(
    {
      runtime: { ...runtime, restartRequired: false, error: "rebuild failed" },
      created: false,
      deleted: true,
      listed: true,
    },
  );
  for (const raw of [
    null,
    { connector: { id: 1 } },
    { connector: { id: "a", name: "b" } },
    { runtime: { restart_required: "yes" } },
  ]) {
    expect(mutation(raw)).toEqual({
      created: false,
      deleted: false,
      listed: false,
    });
  }
});

it("requires the individual management methods even if Core omits the feature flag", async () => {
  const caps = makeCaps({ methods, features: [] });
  expect(manageable(caps)).toBe(true);
  expect(manageable(management)).toBe(true);
  const { commands, request } = inventory(caps);
  request.mockResolvedValueOnce({ status: { id } });
  await expect(
    commands.createHttpConnector("Docs", url),
  ).resolves.toMatchObject({ listed: true });
  expect(request).toHaveBeenCalledTimes(1);
  const missing = {
    ...management,
    supported_methods: methods.filter((m) => m !== manage.DELETE),
  };
  expect(manageable(missing)).toBe(false);
  const blocked = inventory(missing);
  await expect(blocked.commands.deleteConnector(id)).rejects.toThrow(
    unadvertised,
  );
  expect(blocked.request).not.toHaveBeenCalled();
  const unsupported = [{ method: manage.SET_ENABLED, reason: "disabled" }];
  const disabled = inventory({ ...management, unsupported });
  await expect(disabled.commands.setConnectorEnabled(id, true)).rejects.toThrow(
    unadvertised,
  );
  expect(disabled.request).not.toHaveBeenCalled();
});

it("only opens HTTPS or loopback authorization pages and keeps token storage private", () => {
  expect(parseStart(started)).toEqual({
    flowId: started.flow_id,
    authorizationUrl: started.authorization_url,
    redirectUri: started.redirect_uri,
    completion: "web_origin",
    expiresAt: started.expires_at,
  });
  const open = (authorization_url: string) =>
    parseStart({ ...started, authorization_url });
  for (const invalid of [
    "javascript:alert(1)",
    "data:text/html,hi",
    "http://provider.example/authorize",
    "https://user:pass@provider.example/authorize",
    "not a url",
  ])
    expect(open(invalid)).toBeNull();
  const local = "http://127.0.0.1:50080/__oauth__/authorize";
  expect(open(local)?.authorizationUrl).toBe(local);
});

it("binds sign-in, cancellation and revocation to their exact targets", async () => {
  const { commands, request } = inventory(signIn);
  request
    .mockResolvedValueOnce(started)
    .mockResolvedValueOnce(started)
    .mockResolvedValueOnce(completed)
    .mockResolvedValueOnce({ cancelled: true })
    .mockResolvedValueOnce(revoked);
  const { redirect_uri } = started;
  const callback_url = redirect_uri + "?code=c&state=s";
  await commands.startOAuth(id, redirect_uri);
  await commands.startOAuth(id);
  const saved = await commands.completeOAuth("flow-1", callback_url);
  await commands.cancelOAuth("flow-2");
  const removed = await commands.revokeOAuth(id);
  expect(request.mock.calls).toEqual([
    [oauth.START, { ...target, redirect_uri }],
    [oauth.START, target],
    [oauth.COMPLETE, { session_id, flow_id: "flow-1", callback_url }],
    [oauth.CANCEL, { session_id, flow_id: "flow-2" }],
    [oauth.REVOKE, target],
  ]);
  expect(saved).toMatchObject({
    completed: true,
    listed: true,
    connector: { id, oauth: true },
  });
  expect(removed.revoked).toBe(true);
});

it("rejects unsafe sign-in links and unadvertised sign-in commands", async () => {
  const bad = inventory(signIn);
  bad.request.mockResolvedValue({
    ...started,
    authorization_url: "javascript:alert(1)",
  });
  await expect(bad.commands.startOAuth(id)).rejects.toThrow(
    "Invalid OAuth start result",
  );
  const { commands, request } = inventory();
  await expect(commands.startOAuth(id)).rejects.toThrow(unadvertised);
  await expect(commands.revokeOAuth(id)).rejects.toThrow(unadvertised);
  expect(request).not.toHaveBeenCalled();
});

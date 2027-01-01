import { expect, it } from "vitest";
import {
  parseMcpConnectorMutation as mutation,
  parseMcpOAuthStart as parseStart,
  parseRuntimeMcp,
  supportsMcpConnectorManagement as manageable,
} from "../src/inventory.ts";
import {
  MCP_OAUTH_METHODS as oauth,
  APPUI_INVENTORY_METHODS as status,
  MCP_CONNECTOR_METHODS as manage,
} from "../src/inventory-methods.ts";
import { APPUI_SKILL_METHODS as skill } from "../src/skill-methods.ts";
import { makeCaps } from "./fixtures/caps.ts";
import {
  started,
  created,
  connector,
  id,
  completed,
  revoked,
} from "../../../test-fixtures/connectors.ts";

import * as server from "./fixtures/inventory.ts";
const {
  session_id,
  profile_id,
  scope,
  methods,
  signIn,
  inventory,
  management,
  empty,
  summary,
  failedServer,
} = server;
const parse = (value: unknown) =>
  parseRuntimeMcp(value, session_id, profile_id);
const target = { session_id, connector_id: id };
const url = "https://docs.example/mcp";
const unadvertised = "not advertised";

it("only reads slim profile inventory before opening a session", async () => {
  const { api, skills, request, open } = server.unopened();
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
  const result = parse(server.disabledRow);
  expect(result?.servers).toEqual([{ ...server.safe, toolCount: 0 }]);
  expect(JSON.stringify(result)).not.toMatch(/private\.example|secret-token/);
});

it("rejects other profiles, malformed nullable fields and unsafe counts", () => {
  const foreign = { id: "1", profile_id: "p2" };
  expect(parse({ connectors: [{ connector: foreign }] })).toBeNull();
  for (const fields of [
    { display_name: {} },
    { enabled: "false" },
    { authorization: {} },
    { chat_access: { enabled: true, always_allowed_tools: "all" } },
  ]) {
    expect(
      parse({ ...empty, servers: [{ ...failedServer, ...fields }] }),
    ).toBeNull();
  }
  expect(
    parse({ ...empty, summary: { ...summary, connected: 2 ** 54 } }),
  ).toBeNull();
});

it("checks advertised status methods and validates the response scope", async () => {
  const { request, read } = server.scopedInventory();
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
  const { commands, request, owner, response, access } = server.chatConsent();
  const grant = () => commands.setChatConnectorAccess(owner.connector_id, true);
  for (const foreign of [{ session_id: "other" }, { connector_id: "other" }]) {
    request.mockResolvedValueOnce({ ...response, ...foreign });
    await expect(grant()).rejects.toThrow("wrong-scope");
  }
  request.mockResolvedValueOnce(response);
  await expect(grant()).resolves.toEqual({
    enabled: true,
    alwaysAllowedTools: ["read_query"],
  });
  expect(request).toHaveBeenLastCalledWith(access, { ...owner, enabled: true });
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
  const absent = { created: false, deleted: false, listed: false };
  expect(result).toEqual({ ...absent, connector, runtime, created: true });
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
    expect(mutation(raw)).toEqual(absent);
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
  for (const row of [started, started, completed, { cancelled: true }, revoked])
    request.mockResolvedValueOnce(row);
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

it("probes draft HTTP connectors and saved connectors via mcp/connector/test", async () => {
  const withTest = makeCaps({
    methods: [...methods, "mcp/connector/test"],
  });
  const { commands, request } = inventory(withTest);
  request
    .mockResolvedValueOnce({
      ok: true,
      state: "connected",
      latency_ms: 142,
      tool_count: 2,
      tools: [{ name: "search" }, { name: "read" }],
    })
    .mockResolvedValueOnce({
      ok: false,
      state: "auth_required",
      latency_ms: 88,
      tool_count: 0,
      tools: [],
      oauth: true,
      authorization: "required",
      error: "Auth required: MCP server returned HTTP 401 Unauthorized",
    });

  const ok = await commands.testConnector({
    url,
    headers: { Authorization: "Bearer tok" },
  });
  expect(ok).toEqual({
    ok: true,
    state: "connected",
    latencyMs: 142,
    toolCount: 2,
    tools: ["search", "read"],
  });

  const auth = await commands.testConnector({ connectorId: id });
  expect(auth).toMatchObject({
    ok: false,
    state: "auth_required",
    latencyMs: 88,
    oauth: true,
    authorization: "required",
  });

  expect(request.mock.calls).toEqual([
    [
      "mcp/connector/test",
      {
        transport: {
          type: "http",
          url,
          headers: { Authorization: "Bearer tok" },
        },
      },
    ],
    ["mcp/connector/test", { id }],
  ]);
});

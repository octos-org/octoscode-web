import { describe, expect, it, vi } from "vitest";
import {
  parseMcpConnectorMutation,
  parseMcpOAuthStart,
  parseRuntimeMcp,
  createInventoryCommands,
  supportsMcpConnectorManagement,
} from "../src/inventory.ts";
import {
  MCP_OAUTH_METHODS,
  APPUI_INVENTORY_METHODS,
  MCP_CONNECTOR_MANAGE_V1,
  MCP_CONNECTOR_METHODS,
} from "../src/inventory-methods.ts";
import type { UiProtocolCapabilities } from "../src/types.ts";
import { APPUI_SKILL_METHODS } from "../src/skill-methods.ts";
import { createSkillCommands } from "../src/skills.ts";
import { makeCaps } from "./fixtures/caps.ts";

const scope = { session_id: "s1", profile_id: "p1" };

const summary = { connected: 0, connecting: 0, failed: 0, disabled: 0 };
const capabilities = makeCaps();
const managementCapabilities = makeCaps({
  features: [MCP_CONNECTOR_MANAGE_V1],
  methods: [
    ...Object.values(MCP_CONNECTOR_METHODS),
    APPUI_INVENTORY_METHODS.MCP,
  ],
});
function inventory(
  request: Parameters<typeof createInventoryCommands>[0]["request"],
  caps = managementCapabilities,
) {
  const { session_id, profile_id } = scope;
  return createInventoryCommands({ request }, session_id, profile_id, caps);
}
const connectorTarget = { session_id: scope.session_id, connector_id: "mcp-1" };
const mcpStatus = { ...scope, servers: [], summary };
describe("runtime inventory contracts", () => {
  it("keeps the signed-in slim profile inventory read-only before a session opens", async () => {
    const caps = makeCaps({
      methods: [
        APPUI_INVENTORY_METHODS.MCP,
        APPUI_SKILL_METHODS.SLIM_LIST,
        APPUI_SKILL_METHODS.SLIM_REMOVE,
        MCP_CONNECTOR_METHODS.CREATE,
      ],
    });
    const request = vi
      .fn()
      .mockResolvedValueOnce({ connectors: [] })
      .mockResolvedValueOnce({ skills: [] });
    const commands = createInventoryCommands({ request }, "", "", caps, true);
    const skills = createSkillCommands({ request }, "", caps);
    expect((await commands.mcp()).servers).toEqual([]);
    expect(await skills.list()).toEqual([]);
    await expect(
      commands.createHttpConnector("search", "https://example.org"),
    ).rejects.toThrow("confirmed session");
    await expect(skills.remove("research")).rejects.toThrow(
      "confirmed profile",
    );
    await expect(
      createInventoryCommands({ request }, "", "", caps).mcp(),
    ).rejects.toThrow("confirmed session");
    expect(request.mock.calls).toEqual([
      [APPUI_INVENTORY_METHODS.MCP, { include_disabled: true }],
      [APPUI_SKILL_METHODS.SLIM_LIST, {}],
    ]);
  });
  it("rejects an advertised slim connector listed for a different profile", () => {
    expect(
      parseRuntimeMcp(
        { connectors: [{ connector: { id: "1", profile_id: "p2" } }] },
        "s1",
        "p1",
      ),
    ).toBeNull();
  });
  it("projects MCP management fields without connector configuration", () => {
    const result = parseRuntimeMcp(
      {
        ...scope,
        servers: [
          {
            id: "mcp-1",
            status: "disabled",
            enabled: false,
            authorization: "required",
            tool_count: 0,
            tools: [],
            url: "https://private.example",
            config: { client_secret: "secret-token" },
            access_token: "secret-token",
          },
        ],
        summary: { ...summary, disabled: 1 },
      },
      "s1",
      "p1",
    );
    expect(result?.servers).toEqual([
      {
        id: "mcp-1",
        status: "disabled",
        enabled: false,
        authorization: "required",
        toolCount: 0,
        tools: [],
      },
    ]);
    expect(JSON.stringify(result)).not.toContain("private.example");
    expect(JSON.stringify(result)).not.toContain("secret-token");
  });
  it("rejects malformed nullable fields and unsafe counts", () => {
    for (const invalid of [
      { display_name: {} },
      { enabled: "false", authorization: {} },
      { chat_access: { enabled: true, always_allowed_tools: "all" } },
    ]) {
      const row = {
        id: "x",
        status: "failed",
        tool_count: 0,
        tools: [],
        ...invalid,
      };
      expect(
        parseRuntimeMcp({ ...scope, servers: [row], summary }, "s1", "p1"),
      ).toBeNull();
    }
    expect(
      parseRuntimeMcp(
        { ...scope, servers: [], summary: { ...summary, connected: 2 ** 54 } },
        "s1",
        "p1",
      ),
    ).toBeNull();
  });
  it("gates each status method before sending and validates returned scope", async () => {
    const request = vi.fn(async () => ({
      ...mcpStatus,
      profile_id: "wrong",
      policy_id: "profile",
      tools: [],
    }));
    await expect(inventory(request, capabilities).tools()).rejects.toThrow(
      "not advertised",
    );
    expect(request).not.toHaveBeenCalled();
    const commands = inventory(request, {
      ...capabilities,
      supported_methods: ["tool/status/list"],
    });
    await expect(commands.tools()).rejects.toThrow("wrong-scope");
    expect(request).toHaveBeenCalledWith("tool/status/list", {
      session_id: "s1",
      profile_id: "p1",
      include_denied: true,
    });
    await expect(commands.mcp()).rejects.toThrow("not advertised");
    expect(request).toHaveBeenCalledTimes(1);

    const connectors = inventory(request);
    await expect(connectors.mcp()).rejects.toThrow("wrong-scope");
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("accepts a Chat grant only for the requested session and connector", async () => {
    const chat_access = { enabled: true, always_allowed_tools: ["read_query"] };
    const response = { session_id: "s1", connector_id: "sqlite", chat_access };
    const request = vi
      .fn()
      .mockResolvedValueOnce({ ...response, session_id: "other" })
      .mockResolvedValue(response);
    const caps = makeCaps({
      features: ["approval.typed.v1", "mcp.chat_consent.v1"],
      methods: [
        "mcp/status/list",
        "mcp/chat/set_access",
        "mcp/chat/forget_tool",
        "approval/respond",
      ],
    });
    const commands = inventory(request, caps);
    await expect(
      commands.setChatConnectorAccess("sqlite", true),
    ).rejects.toThrow("wrong-scope");
    await expect(
      commands.setChatConnectorAccess("sqlite", true),
    ).resolves.toEqual({ enabled: true, alwaysAllowedTools: ["read_query"] });
    expect(request).toHaveBeenLastCalledWith("mcp/chat/set_access", {
      session_id: "s1",
      connector_id: "sqlite",
      enabled: true,
    });
  });
  it("sends exact connector management payloads without reading status", async () => {
    const request = vi.fn(async (method: string) => ({
      status: method === MCP_CONNECTOR_METHODS.DELETE ? null : { id: "mcp-1" },
    }));
    const commands = inventory(request);
    await commands.createHttpConnector("Docs", "https://docs.example/mcp");
    await commands.updateConnector("mcp-1", { name: "Renamed" });
    await commands.deleteConnector("mcp-1");
    await commands.setConnectorEnabled("mcp-1", false);
    await commands.reconnectConnector("mcp-1");
    const connector = {
      transport: "http",
      name: "Docs",
      url: "https://docs.example/mcp",
    };
    expect(request.mock.calls).toEqual([
      [
        MCP_CONNECTOR_METHODS.CREATE,
        { session_id: scope.session_id, connector },
      ],
      [
        MCP_CONNECTOR_METHODS.UPDATE,
        { ...connectorTarget, patch: { name: "Renamed" } },
      ],
      [MCP_CONNECTOR_METHODS.DELETE, connectorTarget],
      [
        MCP_CONNECTOR_METHODS.SET_ENABLED,
        { ...connectorTarget, enabled: false },
      ],
      [MCP_CONNECTOR_METHODS.RECONNECT, connectorTarget],
    ]);
  });
  it("reads what the server saved from Core's real create result", async () => {
    // Captured from a startup-pinned profile on Core 4748d11b.
    const connector = {
      id: "mcp-c1023b4b",
      name: "Fixture",
      transport: "http",
      enabled: true,
      url: "https://fixture.invalid/mcp",
      oauth: false,
    };
    const request = vi.fn(async () => ({
      status: null,
      runtime: {
        runtime_disposition: "restart_required",
        restart_required: true,
        config_revision: "2026-11-04T10:05:54.140841525+00:00",
        effective_from: "next_turn",
      },
      connector: {
        ...connector,
        allowlist_entry_id: null,
        scopes: [],
        concurrency_class: null,
      },
      created: true,
    }));
    const commands = inventory(request);
    await expect(
      commands.createHttpConnector(connector.name, connector.url),
    ).resolves.toEqual({
      connector,
      runtime: { restartRequired: true, effectiveFrom: "next_turn" },
      created: true,
      deleted: false,
      listed: false,
    });
  });
  it("a mutation result it can't read yields no connector, not an error", () => {
    const unread = { created: false, deleted: false, listed: false };
    for (const raw of [
      null,
      { connector: { id: 1 } },
      { connector: { id: "a", name: "b" } },
      { runtime: { restart_required: "yes" } },
    ])
      expect(parseMcpConnectorMutation(raw)).toEqual(unread);
  });
  it("marks a connector the server already lists, and carries a rebuild failure", () => {
    expect(
      parseMcpConnectorMutation({
        status: { id: "a" },
        runtime: {
          restart_required: false,
          effective_from: "next_turn",
          runtime_error: "rebuild failed",
        },
        deleted: true,
      }),
    ).toEqual({
      runtime: {
        restartRequired: false,
        effectiveFrom: "next_turn",
        error: "rebuild failed",
      },
      created: false,
      deleted: true,
      listed: true,
    });
  });
  it("creates a stdio connector from an allowlist entry, never a command", async () => {
    const request = vi.fn(async (method: string) =>
      method === APPUI_INVENTORY_METHODS.MCP ? mcpStatus : { status: null },
    );
    const commands = inventory(request);
    await commands.createStdioConnector("Shared files", "local-fs");
    expect(request).toHaveBeenNthCalledWith(1, MCP_CONNECTOR_METHODS.CREATE, {
      session_id: "s1",
      connector: {
        transport: "stdio",
        name: "Shared files",
        allowlist_entry_id: "local-fs",
      },
    });
    await expect(commands.createStdioConnector("Files", "")).rejects.toThrow(
      /allowlist entry/,
    );
  });
  it("uses method capabilities when Core #2912 omits the feature", async () => {
    const request = vi.fn(async (method: string) =>
      method === APPUI_INVENTORY_METHODS.MCP
        ? mcpStatus
        : { status: { id: "mcp-1" } },
    );
    const withoutFeature = {
      ...managementCapabilities,
      supported_features: [],
    };
    expect(supportsMcpConnectorManagement(withoutFeature)).toBe(true);
    const noFeature = inventory(request, withoutFeature);
    await expect(
      noFeature.createHttpConnector("Docs", "https://docs.example/mcp"),
    ).resolves.toMatchObject({ listed: true });
    expect(request).toHaveBeenCalledTimes(1);
    request.mockClear();

    const withoutDelete = {
      ...managementCapabilities,
      supported_methods: managementCapabilities.supported_methods.filter(
        (method) => method !== MCP_CONNECTOR_METHODS.DELETE,
      ),
    };
    const noDelete = inventory(request, withoutDelete);
    await expect(noDelete.deleteConnector("mcp-1")).rejects.toThrow(
      "not advertised",
    );
    expect(request).not.toHaveBeenCalled();
    expect(supportsMcpConnectorManagement(managementCapabilities)).toBe(true);
    expect(supportsMcpConnectorManagement(withoutDelete)).toBe(false);

    const disabledSetEnabled = inventory(request, {
      ...managementCapabilities,
      unsupported: [
        { method: MCP_CONNECTOR_METHODS.SET_ENABLED, reason: "disabled" },
      ],
    });
    await expect(
      disabledSetEnabled.setConnectorEnabled("mcp-1", true),
    ).rejects.toThrow("not advertised");
    expect(request).not.toHaveBeenCalled();

    const readOnly = inventory(request, {
      ...capabilities,
      supported_methods: [APPUI_INVENTORY_METHODS.MCP],
    });
    await expect(readOnly.mcp()).resolves.toMatchObject({
      sessionId: "s1",
      profileId: "p1",
    });
    expect(request).toHaveBeenCalledWith(APPUI_INVENTORY_METHODS.MCP, {
      session_id: "s1",
      profile_id: "p1",
      include_disabled: true,
    });
  });
  describe("connector sign-in", () => {
    const oauthCapabilities: UiProtocolCapabilities = {
      ...managementCapabilities,
      supported_methods: [
        ...(managementCapabilities.supported_methods ?? []),
        ...Object.values(MCP_OAUTH_METHODS),
      ],
    };
    // Captured from Core 4748d11b with a local OAuth server.
    const started = {
      flow_id: "c2a39f29-c3e7-4457-81ad-87778309ac24",
      authorization_url:
        "https://mcp.example.test/authorize?response_type=code&client_id=c&state=s&code_challenge=x&code_challenge_method=S256&redirect_uri=http%3A%2F%2F127.0.0.1%3A4449%2Foauth%2Fmcp%2Fcallback",
      redirect_uri: "http://127.0.0.1:4449/oauth/mcp/callback",
      completion: "web_origin",
      expires_at: "2026-11-04T13:09:19.275947497+00:00",
      token_storage: "keyring",
    };

    it("reads a started sign-in and keeps the token storage out", () => {
      expect(parseMcpOAuthStart(started)).toEqual({
        flowId: started.flow_id,
        authorizationUrl: started.authorization_url,
        redirectUri: started.redirect_uri,
        completion: "web_origin",
        expiresAt: started.expires_at,
      });
    });

    it("opens only a web page", () => {
      for (const authorization_url of [
        "javascript:alert(1)",
        "data:text/html,hi",
        "http://provider.example/authorize",
        "https://user:pass@provider.example/authorize",
        "not a url",
      ])
        expect(parseMcpOAuthStart({ ...started, authorization_url })).toBe(
          null,
        );
      expect(
        parseMcpOAuthStart({
          ...started,
          authorization_url: "http://127.0.0.1:50080/__oauth__/authorize",
        })?.authorizationUrl,
      ).toBe("http://127.0.0.1:50080/__oauth__/authorize");
    });

    it("sends the exact sign-in payloads", async () => {
      const request = vi.fn(async (method: string) =>
        method === MCP_OAUTH_METHODS.START
          ? started
          : method === MCP_OAUTH_METHODS.CANCEL
            ? { cancelled: true }
            : {
                status: { id: "mcp-1" },
                runtime: {
                  runtime_disposition: "reloaded",
                  restart_required: false,
                  effective_from: "next_turn",
                },
                connector: {
                  id: "mcp-1",
                  name: "Docs",
                  transport: "http",
                  enabled: true,
                  oauth: true,
                },
                completed: method === MCP_OAUTH_METHODS.COMPLETE,
                revoked: method === MCP_OAUTH_METHODS.REVOKE,
                token_storage: "keyring",
              },
      );
      const commands = inventory(request, oauthCapabilities);
      await commands.startOAuth("mcp-1", started.redirect_uri);
      await commands.startOAuth("mcp-1");
      const completed = await commands.completeOAuth(
        "flow-1",
        `${started.redirect_uri}?code=c&state=s`,
      );
      await commands.cancelOAuth("flow-2");
      const revoked = await commands.revokeOAuth("mcp-1");
      expect(request.mock.calls).toEqual([
        [
          MCP_OAUTH_METHODS.START,
          {
            ...connectorTarget,
            redirect_uri: started.redirect_uri,
          },
        ],
        [MCP_OAUTH_METHODS.START, connectorTarget],
        [
          MCP_OAUTH_METHODS.COMPLETE,
          {
            session_id: "s1",
            flow_id: "flow-1",
            callback_url: `${started.redirect_uri}?code=c&state=s`,
          },
        ],
        [MCP_OAUTH_METHODS.CANCEL, { session_id: "s1", flow_id: "flow-2" }],
        [MCP_OAUTH_METHODS.REVOKE, connectorTarget],
      ]);
      expect(completed).toMatchObject({
        completed: true,
        listed: true,
        connector: { id: "mcp-1", oauth: true },
      });
      expect(revoked).toMatchObject({ revoked: true });
    });

    it("refuses a start result it can't open, and methods it wasn't offered", async () => {
      const bad = inventory(
        async () => ({ ...started, authorization_url: "javascript:alert(1)" }),
        oauthCapabilities,
      );
      await expect(bad.startOAuth("mcp-1")).rejects.toThrow(
        "Invalid OAuth start result",
      );
      const none = inventory(async () => started);
      await expect(none.startOAuth("mcp-1")).rejects.toThrow("not advertised");
      await expect(none.revokeOAuth("mcp-1")).rejects.toThrow("not advertised");
    });
  });
});

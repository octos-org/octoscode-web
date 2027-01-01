import { describe, expect, it, vi } from "vitest";
import { createInventoryCommands, parseRuntimeMcp } from "./inventory.ts";
import {
  APPUI_INVENTORY_METHODS,
  MCP_CONNECTOR_METHODS,
  MCP_OAUTH_METHODS,
} from "./inventory-methods.ts";
import { makeCaps } from "./caps.test-fixture.ts";

const slimCaps = makeCaps({
  methods: [
    APPUI_INVENTORY_METHODS.MCP,
    ...Object.values(MCP_CONNECTOR_METHODS),
    ...Object.values(MCP_OAUTH_METHODS),
  ],
});

describe("slim MCP HTTP headers & OAuth projection", () => {
  it("projects oauth, authorization, and url from slim mcp/status/list", () => {
    const parsed = parseRuntimeMcp(
      {
        connectors: [
          {
            connector: {
              id: "mcp_gh",
              profile_id: "local",
              name: "github-mcp",
              transport: {
                type: "http",
                url: "https://api.githubcopilot.com/mcp/",
                headers: {},
              },
              enabled: true,
            },
            state: "error",
            tools: [],
            oauth: true,
            authorization: "required",
            error: "Auth required: MCP server returned HTTP 401 Unauthorized",
          },
        ],
      },
      "ses_1",
      "local",
    );

    expect(parsed?.servers).toHaveLength(1);
    expect(parsed?.servers[0]).toMatchObject({
      id: "mcp_gh",
      displayName: "github-mcp",
      transport: "http",
      url: "https://api.githubcopilot.com/mcp/",
      oauth: true,
      authorization: "required",
      status: "failed",
    });
  });

  it("sends encrypted-on-server headers on create and clear_headers on update", async () => {
    const request = vi.fn(async () => ({
      connector: {
        id: "mcp_gh",
        name: "github-mcp",
        transport: { type: "http", url: "https://api.githubcopilot.com/mcp/" },
        enabled: true,
      },
    }));

    const api = createInventoryCommands(
      { request },
      "ses_1",
      "local",
      slimCaps,
      true,
    );

    await api.createHttpConnector(
      "github-mcp",
      "https://api.githubcopilot.com/mcp/",
      { Authorization: "Bearer ghp_example" },
    );
    await api.updateConnector("mcp_gh", {
      url: "https://api.githubcopilot.com/mcp/",
      clearHeaders: true,
    });

    expect(request.mock.calls).toEqual([
      [
        MCP_CONNECTOR_METHODS.CREATE,
        {
          profile_id: "local",
          name: "github-mcp",
          transport: {
            type: "http",
            url: "https://api.githubcopilot.com/mcp/",
            headers: { Authorization: "Bearer ghp_example" },
          },
        },
      ],
      [
        MCP_CONNECTOR_METHODS.UPDATE,
        {
          id: "mcp_gh",
          transport: {
            type: "http",
            url: "https://api.githubcopilot.com/mcp/",
          },
          clear_headers: true,
        },
      ],
    ]);
  });
});

import { id } from "../../../../test-fixtures/connectors.ts";
import { APPUI_SKILL_METHODS as skill } from "../../src/skill-methods.ts";
import { createSkillCommands } from "../../src/skills.ts";
import { vi } from "vitest";
import { createInventoryCommands } from "../../src/inventory.ts";
import {
  MCP_OAUTH_METHODS as oauth,
  APPUI_INVENTORY_METHODS as status,
  MCP_CONNECTOR_MANAGE_V1,
  MCP_CONNECTOR_METHODS as manage,
} from "../../src/inventory-methods.ts";
import { makeCaps } from "./caps.ts";

/** Shared Core inventory connection. Each call owns a fresh transport recorder. */
export const session_id = "s1";
export const profile_id = "p1";
export const methods = [...Object.values(manage), status.MCP];
const features = [MCP_CONNECTOR_MANAGE_V1];
export const management = makeCaps({ methods, features });
export const signIn = makeCaps({
  methods: [...methods, ...Object.values(oauth)],
  features,
});

export function inventory(caps = management, profile = profile_id) {
  const request = vi.fn();
  const commands = createInventoryCommands(
    { request },
    session_id,
    profile,
    caps,
  );
  return { commands, request };
}

export const scope = { session_id, profile_id };
export const failedServer = { id, status: "failed", tool_count: 0, tools: [] };

export const summary = { connected: 0, connecting: 0, failed: 0, disabled: 0 };
export const empty = { ...scope, servers: [], summary };

export const safe = {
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
export const disabledRow = {
  ...scope,
  servers: [server],
  summary: { ...summary, disabled: 1 },
};

export function unopened() {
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

  return { api, skills, request, open };
}
export function scopedInventory() {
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

  return { request, read };
}
export function chatConsent() {
  const features = ["approval.typed.v1", "mcp.chat_consent.v1"];
  const access = "mcp/chat/set_access";
  const methods = [
    status.MCP,
    access,
    "mcp/chat/forget_tool",
    "approval/respond",
  ];
  const { commands, request } = inventory(makeCaps({ features, methods }));
  const connector_id = "sqlite";
  const owner = { session_id, connector_id };
  const response = {
    ...owner,
    chat_access: { enabled: true, always_allowed_tools: ["read_query"] },
  };

  return { commands, request, owner, response, access };
}

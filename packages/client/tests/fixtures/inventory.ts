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

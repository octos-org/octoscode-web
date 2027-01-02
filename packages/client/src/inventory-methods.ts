// Narrow AppUI status extensions, audited against Core rc11.
export const APPUI_INVENTORY_METHODS = {
  TOOLS: "tool/status/list",
  MCP: "mcp/status/list",
} as const;

export const MCP_CONNECTOR_METHODS = {
  CREATE: "mcp/connector/create",
  UPDATE: "mcp/connector/update",
  DELETE: "mcp/connector/delete",
  SET_ENABLED: "mcp/connector/set_enabled",
  RECONNECT: "mcp/connector/reconnect",
} as const;

export const MCP_CONNECTOR_TEST_METHOD = "mcp/connector/test";

export const MCP_CHAT_CONSENT_FEATURE = "mcp.chat_consent.v1";
export const MCP_CHAT_ACCESS = "mcp/chat/set_access";
export const MCP_CHAT_FORGET = "mcp/chat/forget_tool";

export const MCP_OAUTH_METHODS = {
  START: "mcp/oauth/start",
  COMPLETE: "mcp/oauth/complete",
  CANCEL: "mcp/oauth/cancel",
  REVOKE: "mcp/oauth/revoke",
} as const;

export const MCP_OAUTH_EXTENDED_METHODS = {
  DEVICE_POLL: "mcp/oauth/device/poll",
  PROVIDER_LIST: "mcp/oauth/provider/list",
  PROVIDER_SET: "mcp/oauth/provider/set",
  PROVIDER_DELETE: "mcp/oauth/provider/delete",
} as const;

/** Request during negotiation; Core #2912 omits this from SessionOpened's response. */
export const MCP_CONNECTOR_MANAGE_V1 = "mcp.connector.manage.v1";

import { isRecord } from "./rpc.ts";
import { supportsFeature, supportsMethod } from "./interaction.ts";
import type { UiProtocolCapabilities } from "./types.ts";

export const CONNECTOR_FORM_FEATURE = "mcp.elicitation.form_text.v1";
export const CONNECTOR_FORM_RESPOND = "mcp/elicitation/respond";

export function supportsConnectorForm(
  capabilities: UiProtocolCapabilities | undefined,
) {
  return (
    supportsFeature(capabilities, CONNECTOR_FORM_FEATURE) &&
    supportsMethod(capabilities, CONNECTOR_FORM_RESPOND)
  );
}

export interface ConnectorRequestScope {
  profile_id: string;
  session_id: string;
  turn_id: string;
  request_id: string;
}

export type ConnectorResponse = ConnectorRequestScope &
  (
    { action: "accept"; content: Record<string, string> } | { action: "cancel" }
  );

const nonempty = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

export function parseConnectorField(params: Record<string, unknown>) {
  const field = params.field;
  if (
    Object.keys(params).some(
      (key) =>
        ![
          "profile_id",
          "session_id",
          "turn_id",
          "request_id",
          "connector_id",
          "connector_name",
          "message",
          "field",
        ].includes(key),
    ) ||
    !nonempty(params.connector_id) ||
    !nonempty(params.connector_name) ||
    !nonempty(params.message) ||
    !isRecord(field) ||
    Object.keys(field).some(
      (key) => !["name", "title", "type", "required"].includes(key),
    ) ||
    field.type !== "string" ||
    field.required !== true ||
    !nonempty(field.name) ||
    (field.title !== undefined && !nonempty(field.title))
  )
    return null;
  return {
    connector: params.connector_name,
    message: params.message,
    name: field.name,
    title: field.title ?? field.name,
  };
}

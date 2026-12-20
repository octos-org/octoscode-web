import {
  CORE_UI_CONTRACT_SOURCE,
  CORE_UI_PROTOCOL,
} from "./generated/core-contract.ts";
import type { UiProtocolCapabilities } from "./types.ts";

/** Octos 3.0 slim wire protocol identifier and schema bounds. */
export const UI_PROTOCOL_V2 = {
  protocol: "octos-ui/v2",
  min_schema_version: 2,
  schema_version: 2,
  capabilities_schema_version: 2,
  jsonrpc: "2.0",
} as const;

export const SUPPORTED_UI_PROTOCOLS = [
  UI_PROTOCOL_V2,
  { ...CORE_UI_PROTOCOL, min_schema_version: 1 },
] as const;

export const SUPPORTED_OCTOS_CONTRACT = {
  ...CORE_UI_CONTRACT_SOURCE,
  protocol: CORE_UI_PROTOCOL.protocol,
} as const;

/** Returns a user-safe reason when a server capability envelope is incompatible. */
export function coreProtocolCompatibilityError(
  capabilities: UiProtocolCapabilities | undefined,
): string | null {
  if (!capabilities) return "session/open did not include capabilities";
  const { version, capabilities_schema_version: capabilitiesSchemaVersion } =
    capabilities;
  const supported = SUPPORTED_UI_PROTOCOLS.find(
    (entry) => entry.protocol === version.protocol,
  );
  if (!supported) {
    const expected = SUPPORTED_UI_PROTOCOLS.map((entry) =>
      describeWireValue(entry.protocol),
    ).join(" or ");
    return `protocol ${describeWireValue(version.protocol)} is not ${expected}`;
  }
  if (version.jsonrpc !== supported.jsonrpc) {
    return `JSON-RPC ${describeWireValue(version.jsonrpc)} is not ${describeWireValue(supported.jsonrpc)}`;
  }
  if (
    version.schema_version < supported.min_schema_version ||
    version.schema_version > supported.schema_version
  ) {
    return `protocol schema ${version.schema_version} is outside ${supported.min_schema_version}..${supported.schema_version}`;
  }
  if (
    capabilitiesSchemaVersion < 1 ||
    capabilitiesSchemaVersion > supported.capabilities_schema_version
  ) {
    return `capabilities schema ${capabilitiesSchemaVersion} is outside 1..${supported.capabilities_schema_version}`;
  }
  return null;
}

function describeWireValue(value: string): string {
  const encoded = JSON.stringify(value);
  return encoded.length <= 96 ? encoded : `${encoded.slice(0, 95)}…`;
}

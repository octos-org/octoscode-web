import { useEffect, useState } from "react";
import type { OctosUiClient } from "@octos-org/octoscode-client";
import {
  CORE_UI_METHODS,
  supportsMethod,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";

/** Reads the Core's version once per connection, only where it is offered. */
export function useServerVersion(
  client: OctosUiClient | null,
  capabilities: UiProtocolCapabilities | undefined,
  authorityKey: string,
): string | null | undefined {
  const offered = supportsMethod(
    capabilities,
    CORE_UI_METHODS.SYSTEM_STATUS_GET,
  );
  const [read, setRead] = useState<{
    key: string;
    version: string | null;
  } | null>(null);
  useEffect(() => {
    if (!client || !offered) return;
    let current = true;
    client.readServerVersion().then(
      (version) => current && setRead({ key: authorityKey, version }),
      () => current && setRead({ key: authorityKey, version: null }),
    );
    return () => {
      current = false;
    };
  }, [client, offered, authorityKey]);
  if (!client || !capabilities) return undefined;
  if (!offered) return null;
  return read?.key === authorityKey ? read.version : undefined;
}

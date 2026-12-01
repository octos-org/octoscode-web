import { useEffect, useState } from "react";
import type { OctosUiClient } from "@octos-org/octoscode-client/protocol";
import type {
  AdminAccess,
  AdminCommands,
} from "@octos-org/octoscode-client/admin";

export type AdminState =
  | { readonly status: "none" | "pending" }
  | {
      readonly status: "admin";
      readonly commands: AdminCommands;
      readonly access: AdminAccess;
    };

/**
 * Whether this connection may use the Administration settings. Core answers
 * (auth/me `portal.can_access_admin_portal`); anything else, including a
 * failed probe, keeps the section out of the navigation. Core still refuses
 * every admin route to a non-administrator on its own.
 */
export function useAdminState(
  client: OctosUiClient | null,
  authorityKey: string | null,
): AdminState {
  const [state, setState] = useState<{
    key: string | null;
    value: AdminState;
  }>({ key: null, value: { status: "none" } });
  useEffect(() => {
    if (!client || !authorityKey) return;
    const request = new AbortController();
    void (async () => {
      const commands = await client.adminCommands();
      const access = await commands.access(request.signal);
      if (!request.signal.aborted)
        setState({
          key: authorityKey,
          value: access.admin
            ? { status: "admin", commands, access }
            : { status: "none" },
        });
    })().catch(() => {
      if (!request.signal.aborted)
        setState({ key: authorityKey, value: { status: "none" } });
    });
    return () => request.abort();
  }, [client, authorityKey]);
  return client && authorityKey && state.key === authorityKey
    ? state.value
    : { status: "pending" };
}

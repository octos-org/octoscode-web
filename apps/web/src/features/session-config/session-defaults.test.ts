import { expect, it, vi } from "vitest";
import { UI_PROTOCOL_V2 } from "@octos-org/octoscode-client/protocol";
import { MemoryStorage } from "../../test-fixtures/memory-storage.ts";
import * as defaults from "./session-defaults.ts";
import * as permission from "./permission-default-gate.ts";

const full = "danger_full_access";

it("sends matching mode and network defaults and requires the server to confirm both", async () => {
  const network = defaults.defaultNetworkForPermissionMode;
  expect(network("read_only")).toBe("deny");
  expect(network("workspace_write")).toBe("deny");
  expect(network(full)).toBe("allow");

  const session_id = "s1";
  const current = { mode: full, network: "allow" } as const;
  const setPermissionProfile = vi.fn(async () => ({
    session_id,
    current,
    applied: true,
  }));
  const client = { setPermissionProfile };
  await permission.confirmPermissionDefault(client, session_id, {
    mode: full,
    network: network(full),
  });
  expect(setPermissionProfile).toHaveBeenCalledWith({
    session_id,
    update: current,
  });
  for (const mode of [full, "workspace_write"] as const) {
    const update = { mode, network: "deny" } as const;
    await expect(
      permission.confirmPermissionDefault(client, session_id, update),
    ).rejects.toThrow("did not apply");
  }
});

it("never broadens saved or pending offline choices on reload", () => {
  const storage = new MemoryStorage();
  const offline: defaults.SessionDefaults = {
    permissionMode: full,
    network: "deny",
    sandbox: { enabled: false, networkAccess: false, readAllowPaths: [] },
  };
  const endpoint = "http://127.0.0.1:4173";
  const other = "http://127.0.0.1:50080";
  storage.setItem(
    "octoscode-web.session-defaults.v1:" + endpoint,
    JSON.stringify({ ...offline, version: 1 }),
  );
  expect(defaults.loadSessionDefaults(storage, endpoint)).toEqual(offline);
  defaults.saveSessionDefaults(offline, storage, other);
  expect(defaults.loadSessionDefaults(storage, other)).toEqual(offline);
  const pending = {
    "web-1": { mode: full, network: "deny", phase: "failed" },
    "web-2": { mode: "read_only", network: "deny", phase: "failed" },
  } as const;
  permission.savePermissionDefaultGates(storage, pending);
  expect(permission.loadPermissionDefaultGates(storage)).toEqual(pending);
});

it("accepts bare v2 launches but requires the matching profile prefix on v1", () => {
  const id = "web-123";
  const v2 = {
    session_id: id,
    active_profile_id: "local",
    capabilities: { version: UI_PROTOCOL_V2 },
  };
  expect(permission.launchMatch(v2, id)).toBe("exact");

  // A missing prefix or a different profile still fails closed on legacy v1.
  const legacy = (session_id: string) =>
    permission.launchMatch({ session_id, active_profile_id: "coding" }, id);
  expect(legacy(id)).toBe("other-profile");
  expect(legacy("coding:api:" + id)).toBe("exact");
  expect(legacy("other:api:" + id)).toBe("other-profile");
});

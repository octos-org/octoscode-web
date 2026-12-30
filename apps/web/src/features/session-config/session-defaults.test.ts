import { describe, expect, it, vi } from "vitest";
import { UI_PROTOCOL_V2 } from "@octos-org/octospace-client/protocol";
import {
  defaultNetworkForPermissionMode,
  loadSessionDefaults,
  saveSessionDefaults,
  type SessionDefaults,
} from "./session-defaults.ts";
import {
  confirmPermissionDefault,
  launchMatch,
  loadPermissionDefaultGates,
  savePermissionDefaultGates,
} from "./permission-default-gate.ts";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe("session defaults permission/network pairing", () => {
  it("pairs danger_full_access with network allow so slim servers accept full", async () => {
    expect(defaultNetworkForPermissionMode("read_only")).toBe("deny");
    expect(defaultNetworkForPermissionMode("workspace_write")).toBe("deny");
    expect(defaultNetworkForPermissionMode("danger_full_access")).toBe("allow");

    const setPermissionProfile = vi.fn(async () => ({
      session_id: "s1",
      current: {
        mode: "danger_full_access" as const,
        network: "allow" as const,
      },
      applied: true,
    }));
    await confirmPermissionDefault({ setPermissionProfile }, "s1", {
      mode: "danger_full_access",
      network: defaultNetworkForPermissionMode("danger_full_access"),
    });
    expect(setPermissionProfile).toHaveBeenCalledWith({
      session_id: "s1",
      update: { mode: "danger_full_access", network: "allow" },
    });
  });

  it("requires the server to confirm the requested network and permission together", async () => {
    const setPermissionProfile = async () => ({
      session_id: "s1",
      applied: true,
      current: {
        mode: "danger_full_access" as const,
        network: "allow" as const,
      },
    });
    for (const mode of ["danger_full_access", "workspace_write"] as const) {
      await expect(
        confirmPermissionDefault({ setPermissionProfile }, "s1", {
          mode,
          network: "deny",
        }),
      ).rejects.toThrow("did not apply");
    }
  });

  it("keeps saved offline defaults offline until a new preset is chosen", () => {
    const storage = memoryStorage();
    storage.setItem(
      "octoscode-web.session-defaults.v1:http://127.0.0.1:4173",
      JSON.stringify({
        version: 1,
        permissionMode: "danger_full_access",
        network: "deny",
        sandbox: { enabled: false, networkAccess: false, readAllowPaths: [] },
      }),
    );

    const loaded = loadSessionDefaults(storage, "http://127.0.0.1:4173");
    expect(loaded).toEqual({
      permissionMode: "danger_full_access",
      network: "deny",
      sandbox: { enabled: false, networkAccess: false, readAllowPaths: [] },
    });

    const stale: SessionDefaults = {
      permissionMode: "danger_full_access",
      network: "deny",
      sandbox: { enabled: false, networkAccess: false, readAllowPaths: [] },
    };
    saveSessionDefaults(stale, storage, "http://127.0.0.1:50080");
    expect(
      loadSessionDefaults(storage, "http://127.0.0.1:50080")?.network,
    ).toBe("deny");
  });

  it("does not broaden a pending offline selection on reload", () => {
    const storage = memoryStorage();
    savePermissionDefaultGates(storage, {
      "web-1": {
        mode: "danger_full_access",
        network: "deny",
        phase: "failed",
      },
      "web-2": {
        mode: "read_only",
        network: "deny",
        phase: "failed",
      },
    });

    const loaded = loadPermissionDefaultGates(storage);
    expect(loaded["web-1"]).toEqual({
      mode: "danger_full_access",
      network: "deny",
      phase: "failed",
    });
    expect(loaded["web-2"]).toEqual({
      mode: "read_only",
      network: "deny",
      phase: "failed",
    });
  });

  it("treats bare launchId as exact on slim v2 servers while keeping v1 profile-prefix checks", () => {
    const v2Caps = {
      version: UI_PROTOCOL_V2,
    };
    expect(
      launchMatch(
        {
          session_id: "web-123",
          active_profile_id: "local",
          capabilities: v2Caps,
        },
        "web-123",
      ),
    ).toBe("exact");

    // Legacy v1 without profile prefix still fails closed as other-profile.
    expect(
      launchMatch(
        {
          session_id: "web-123",
          active_profile_id: "coding",
        },
        "web-123",
      ),
    ).toBe("other-profile");

    // Legacy v1 with matching profile prefix is exact; mismatched prefix is other-profile.
    expect(
      launchMatch(
        {
          session_id: "coding:api:web-123",
          active_profile_id: "coding",
        },
        "web-123",
      ),
    ).toBe("exact");
    expect(
      launchMatch(
        {
          session_id: "other:api:web-123",
          active_profile_id: "coding",
        },
        "web-123",
      ),
    ).toBe("other-profile");
  });
});

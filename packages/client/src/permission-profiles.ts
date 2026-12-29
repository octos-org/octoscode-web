import type {
  PermissionProfileSelection,
  PermissionProfileUpdate,
} from "./types.ts";

// The slim protocol sends one profile ID for the entire permission grant.
const profiles = {
  read_only: { mode: "read_only", network: "deny" },
  sandbox: { mode: "workspace_write", network: "deny" },
  full: { mode: "danger_full_access", network: "allow" },
} as const;

export function slimPermissionToSelection(
  id: unknown,
): PermissionProfileSelection | null {
  switch (id) {
    case "read_only":
    case "read-only":
      return { ...profiles.read_only };
    case "sandbox":
    case "workspace_write":
      return { ...profiles.sandbox };
    case "full":
    case "full_access":
    case "danger_full_access":
      return { ...profiles.full };
    default:
      return null;
  }
}

export function slimPermissionProfileId(
  update: PermissionProfileUpdate,
): string {
  for (const [id, profile] of Object.entries(profiles)) {
    if (
      update.mode === profile.mode &&
      (update.network === undefined || update.network === profile.network) &&
      update.approval_policy === undefined
    ) {
      return id;
    }
  }
  throw new Error("The server does not support this permission combination.");
}

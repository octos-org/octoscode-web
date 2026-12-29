import type {
  PermissionNetworkPolicy,
  PermissionProfileListResult,
  PermissionProfileMode,
  PermissionProfileSelection,
} from "@octos-org/octoscode-client";
import type {
  ControlState,
  SessionPermissionOption,
} from "../product-controls/types.ts";

export function permissionControlState(input: {
  available: boolean;
  loading: boolean;
  error: string | null;
  result: PermissionProfileListResult | null;
}): ControlState {
  if (!input.available) return { status: "unavailable" };
  if (input.loading && !input.result) return { status: "loading" };
  if (input.error) return { status: "error", message: input.error };
  return { status: "ready" };
}

export function permissionOptionId(
  mode: PermissionProfileMode,
  network: PermissionNetworkPolicy,
): string {
  return `${mode}:${network}`;
}

const MODES: readonly PermissionProfileMode[] = [
  "read_only",
  "workspace_write",
  "danger_full_access",
];

export function permissionOptions(
  result: PermissionProfileListResult | null,
  defaultSelection?: PermissionProfileSelection | undefined,
): SessionPermissionOption[] {
  if (!result) return [];
  // Each profile is one grant. Combining the network policy from one
  // profile with the file permissions of another can widen access.
  const profiles = new Map<string, PermissionProfileSelection>();
  for (const profile of [...result.profiles, result.current]) {
    profiles.set(permissionOptionId(profile.mode, profile.network), profile);
  }
  const selections = [...profiles.values()];
  selections.sort((left, right) => {
    const leftDefault = sameSelection(left, defaultSelection) ? 1 : 0;
    const rightDefault = sameSelection(right, defaultSelection) ? 1 : 0;
    return rightDefault - leftDefault;
  });
  return selections.map((selection) => ({
    id: permissionOptionId(selection.mode, selection.network),
    mode: selection.mode,
    network: selection.network,
    modeLabel: permissionModeLabel(selection.mode),
    networkLabel: permissionNetworkLabel(selection.network),
    description: permissionDescription(selection.mode, selection.network),
    isDefault: sameSelection(selection, defaultSelection),
    risk: selection.mode === "danger_full_access" ? "dangerous" : "standard",
  }));
}

function sameSelection(
  selection: PermissionProfileSelection,
  other: PermissionProfileSelection | undefined,
): boolean {
  return selection.mode === other?.mode && selection.network === other.network;
}

/** A server permission mode as a word, or the raw value if it is unknown. */
export function permissionModeName(mode: string): string {
  return (MODES as readonly string[]).includes(mode)
    ? permissionModeLabel(mode as PermissionProfileMode)
    : mode;
}

function permissionModeLabel(mode: PermissionProfileMode): string {
  switch (mode) {
    case "read_only":
      return "Read only";
    case "workspace_write":
      return "Write";
    case "danger_full_access":
      return "Full access";
  }
}

function permissionNetworkLabel(network: PermissionNetworkPolicy): string {
  return network === "allow" ? "Network allowed" : "Network blocked";
}

function permissionDescription(
  mode: PermissionProfileMode,
  network: PermissionNetworkPolicy,
): string {
  const networkCopy =
    network === "allow" ? "Network allowed." : "No network access.";
  switch (mode) {
    case "read_only":
      return `Read files without editing. ${networkCopy}`;
    case "workspace_write":
      return network === "deny"
        ? "Edit workspace files. Shell network access is blocked."
        : "Edit workspace files. Network allowed.";
    case "danger_full_access":
      return `Edit any file without sandbox limits. ${networkCopy}`;
  }
}

const MODE_RANK: Record<PermissionProfileMode, number> = {
  read_only: 0,
  workspace_write: 1,
  danger_full_access: 2,
};

/**
 * True when `next` grants more than `current`: a wider file mode, or network
 * where there was none. Full access always counts, and so does anything when
 * the current grant is unknown. The phone never offers an escalation.
 */
export function isPermissionEscalation(
  next: PermissionProfileSelection,
  current: PermissionProfileSelection | null | undefined,
): boolean {
  if (next.mode === "danger_full_access") return true;
  if (!current) return true;
  return (
    MODE_RANK[next.mode] > MODE_RANK[current.mode] ||
    (next.network === "allow" && current.network !== "allow")
  );
}

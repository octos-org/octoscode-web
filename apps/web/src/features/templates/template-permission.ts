import type {
  OctosUiClient,
  PermissionProfileMode,
  PermissionProfileSelection,
} from "@octos-org/octospace-client/protocol";
import type { TaskTemplateAccess } from "./task-templates.ts";

/**
 * Decide whether applying or sending a template should auto-switch the session
 * to read-only. Never override an explicit user permission choice (manual
 * selection in this session, overriding after template apply, or an explicit
 * `danger_full_access` session/default).
 */
export function shouldEnforceTemplateReadOnly(options: {
  templateAccess: TaskTemplateAccess | undefined;
  currentMode: PermissionProfileMode | undefined;
  pendingDefaultMode?: PermissionProfileMode | undefined;
  permissionOverridden: boolean;
  userManuallySelectedPermission: boolean;
}): boolean {
  if (options.templateAccess !== "read") return false;
  if (options.permissionOverridden || options.userManuallySelectedPermission) {
    return false;
  }
  if (
    options.currentMode === "danger_full_access" ||
    options.pendingDefaultMode === "danger_full_access"
  ) {
    return false;
  }
  return options.currentMode !== "read_only";
}

/** Apply and verify one complete template permission selection. */
export async function applyTemplatePermission(
  client: OctosUiClient,
  sessionId: string,
  selection: PermissionProfileSelection,
): Promise<void> {
  const result = await client.setPermissionProfile({
    session_id: sessionId,
    update: selection,
  });
  if (
    !result.applied ||
    result.session_id !== sessionId ||
    result.current.mode !== selection.mode ||
    result.current.network !== selection.network
  ) {
    throw new Error("The server did not confirm the template permission");
  }
}

/** Apply and verify the permission promised by a read-only task template. */
export async function applyTemplateReadOnly(
  client: OctosUiClient,
  sessionId: string,
): Promise<void> {
  const result = await client.setPermissionProfile({
    session_id: sessionId,
    update: { mode: "read_only" },
  });
  if (
    !result.applied ||
    result.session_id !== sessionId ||
    result.current.mode !== "read_only"
  ) {
    throw new Error("The server did not confirm read-only permission");
  }
}

import { describe, expect, it } from "vitest";
import { shouldEnforceTemplateReadOnly } from "./template-permission.ts";

describe("shouldEnforceTemplateReadOnly", () => {
  it("enforces read-only on an untouched default workspace_write session", () => {
    expect(
      shouldEnforceTemplateReadOnly({
        templateAccess: "read",
        currentMode: "workspace_write",
        permissionOverridden: false,
        userManuallySelectedPermission: false,
      }),
    ).toBe(true);
  });

  it("never forces read-only back after the user switches to Full access or Write", () => {
    expect(
      shouldEnforceTemplateReadOnly({
        templateAccess: "read",
        currentMode: "danger_full_access",
        permissionOverridden: true,
        userManuallySelectedPermission: true,
      }),
    ).toBe(false);

    expect(
      shouldEnforceTemplateReadOnly({
        templateAccess: "read",
        currentMode: "workspace_write",
        permissionOverridden: true,
        userManuallySelectedPermission: true,
      }),
    ).toBe(false);
  });

  it("never downgrades a session already in danger_full_access or pending full default", () => {
    expect(
      shouldEnforceTemplateReadOnly({
        templateAccess: "read",
        currentMode: "danger_full_access",
        permissionOverridden: false,
        userManuallySelectedPermission: false,
      }),
    ).toBe(false);

    expect(
      shouldEnforceTemplateReadOnly({
        templateAccess: "read",
        currentMode: "workspace_write",
        pendingDefaultMode: "danger_full_access",
        permissionOverridden: false,
        userManuallySelectedPermission: false,
      }),
    ).toBe(false);
  });

  it("returns false for write/draft templates or sessions already in read_only", () => {
    expect(
      shouldEnforceTemplateReadOnly({
        templateAccess: "write",
        currentMode: "workspace_write",
        permissionOverridden: false,
        userManuallySelectedPermission: false,
      }),
    ).toBe(false);

    expect(
      shouldEnforceTemplateReadOnly({
        templateAccess: "read",
        currentMode: "read_only",
        permissionOverridden: false,
        userManuallySelectedPermission: false,
      }),
    ).toBe(false);
  });
});

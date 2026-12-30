import { expect, it } from "vitest";
import { shouldEnforceTemplateReadOnly } from "./template-permission.ts";

const untouched = {
  templateAccess: "read",
  currentMode: "workspace_write",
  permissionOverridden: false,
  userManuallySelectedPermission: false,
} as const;
const manual = {
  permissionOverridden: true,
  userManuallySelectedPermission: true,
};
const full = "danger_full_access";

it("enforces read-only on an untouched workspace default", () => {
  expect(shouldEnforceTemplateReadOnly(untouched)).toBe(true);
});

it.each([
  manual,
  { ...manual, currentMode: full },
  { permissionOverridden: true },
  { userManuallySelectedPermission: true },
  { currentMode: full },
  { pendingDefaultMode: full },
  { templateAccess: "write" },
  { currentMode: "read_only" },
] as const)(
  "respects an existing permission or template choice %j",
  (choice) => {
    expect(shouldEnforceTemplateReadOnly({ ...untouched, ...choice })).toBe(
      false,
    );
  },
);

import { weekly } from "../../test-fixtures/preferences.ts";
import * as grants from "../../../../../test-fixtures/permissions.ts";
import { expect, it } from "vitest";
import { shouldEnforceTemplateReadOnly } from "./template-permission.ts";

const untouched = {
  templateAccess: weekly.access,
  currentMode: grants.write.mode,
  permissionOverridden: false,
  userManuallySelectedPermission: false,
} as const;
const manual = {
  permissionOverridden: true,
  userManuallySelectedPermission: true,
};
const full = grants.full.mode;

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
  { currentMode: grants.readOnly.mode },
] as const)(
  "respects an existing permission or template choice %j",
  (choice) => {
    expect(shouldEnforceTemplateReadOnly({ ...untouched, ...choice })).toBe(
      false,
    );
  },
);

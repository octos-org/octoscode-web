import {
  full as access,
  write,
  readOnly,
} from "../../../../../test-fixtures/permissions.ts";
import { expect, it } from "vitest";
import { shouldEnforceTemplateReadOnly } from "./template-permission.ts";

const untouched = {
  templateAccess: "read",
  currentMode: write.mode,
  permissionOverridden: false,
  userManuallySelectedPermission: false,
} as const;
const manual = {
  permissionOverridden: true,
  userManuallySelectedPermission: true,
};
const full = access.mode;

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
  { currentMode: readOnly.mode },
] as const)(
  "respects an existing permission or template choice %j",
  (choice) => {
    expect(shouldEnforceTemplateReadOnly({ ...untouched, ...choice })).toBe(
      false,
    );
  },
);

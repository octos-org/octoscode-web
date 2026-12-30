import { expect, it } from "vitest";
import { permissionOptions } from "./permission-projection.ts";
import * as grants from "../../../../../test-fixtures/permissions.ts";

it("preserves advertised pairs, prioritizing only the chosen pair", () => {
  const session_id = "notebook";
  const options = permissionOptions(
    { session_id, current: grants.write, profiles: grants.profiles },
    grants.write,
  );
  expect(options).toMatchObject([
    { ...grants.write, isDefault: true },
    { ...grants.readOnly, isDefault: false },
    { ...grants.full, isDefault: false },
  ]);
  const both = permissionOptions({
    session_id,
    current: grants.onlineWrite,
    profiles: [grants.onlineWrite, grants.write],
  });
  expect(both).toMatchObject([grants.onlineWrite, grants.write]);
});

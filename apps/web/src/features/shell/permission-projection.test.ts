import { expect, it } from "vitest";
import { permissionOptions } from "./permission-projection.ts";
import {
  readOnly,
  full,
  write,
  profiles,
  onlineWrite,
} from "../../../../../test-fixtures/permissions.ts";

it("preserves advertised pairs, prioritizing only the chosen pair", () => {
  const session_id = "notebook";
  const options = permissionOptions(
    { session_id, current: write, profiles },
    write,
  );
  expect(options).toMatchObject([
    { ...write, isDefault: true },
    { ...readOnly, isDefault: false },
    { ...full, isDefault: false },
  ]);
  const both = permissionOptions({
    session_id,
    current: onlineWrite,
    profiles: [onlineWrite, write],
  });
  expect(both).toMatchObject([onlineWrite, write]);
});

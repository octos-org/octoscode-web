import { expect, it } from "vitest";
import { permissionOptions } from "./permission-projection.ts";

it("keeps the advertised network policy paired with each permission mode", () => {
  const current = { mode: "workspace_write", network: "deny" } as const;
  const options = permissionOptions(
    {
      session_id: "notebook",
      current,
      profiles: [
        { mode: "read_only", network: "deny" },
        current,
        { mode: "danger_full_access", network: "allow" },
      ],
    },
    current,
  );

  expect(options.map(({ mode, network }) => [mode, network])).toEqual([
    ["workspace_write", "deny"],
    ["read_only", "deny"],
    ["danger_full_access", "allow"],
  ]);
});

it("offers both network policies when both are advertised for Write", () => {
  const current = { mode: "workspace_write", network: "allow" } as const;
  const options = permissionOptions({
    session_id: "notebook",
    current,
    profiles: [current, { mode: "workspace_write", network: "deny" }],
  });
  expect(options.map((option) => option.network)).toEqual(["allow", "deny"]);
});

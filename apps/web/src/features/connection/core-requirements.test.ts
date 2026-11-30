import { expect, it } from "vitest";
import { compareVersions, coreUpgrade } from "./core-requirements.tsx";

it("orders Octos releases, their previews and build suffixes", () => {
  expect(compareVersions("2.0.3", "2.0.4-rc.1")).toBe(-1);
  expect(compareVersions("2.1.0-rc.1", "2.1.0")).toBe(-1);
  expect(compareVersions("2.1.0-rc.10", "2.1.0-rc.9")).toBe(1);
  expect(compareVersions("2.1.0+48a1a68dc", "2.1.0")).toBe(0);
});

it("calls a missing entry an upgrade only on an older or unnamed server", () => {
  expect(coreUpgrade(false, "2.1.0", "2.0.3")).toEqual({
    since: "2.1.0",
    server: "2.0.3",
  });
  expect(coreUpgrade(false, "2.1.0", null)).toEqual({
    since: "2.1.0",
    server: null,
  });
  // A server new enough that still leaves it out has another reason.
  expect(coreUpgrade(false, "2.0.4-rc.1", "2.1.0")).toBeNull();
  expect(coreUpgrade(true, "2.1.0", "2.0.3")).toBeNull();
});

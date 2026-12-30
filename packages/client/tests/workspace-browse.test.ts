import { expect, it } from "vitest";
import * as api from "../src/index.ts";
import { folder, listing } from "../../../test-fixtures/workspace.ts";
import { OctosUiProtocolError } from "../src/client.ts";

import { makeCaps } from "./fixtures/caps.ts";

/** WEB-WORKSPACE-BROWSER-CONTRACT-5000 — the client half of the contract. */

it("decodes the workspace_list example and enforces the page limit", () => {
  expect(api.parseWorkspaceListResult(listing)).toEqual(listing);
  const length = api.WORKSPACE_BROWSE_MAX_ENTRIES;
  const entries = Array.from({ length }, (_, i) => folder("folder-" + i));
  const page = { ...listing, entries, truncated: true };
  expect(api.parseWorkspaceListResult(page)).toEqual(page);
  const overflow = { ...page, entries: [...entries, folder("over")] };
  expect(api.parseWorkspaceListResult(overflow)).toBeNull();
});

it.each([
  ...api.WORKSPACE_LIST_REFUSAL_KINDS,
  ...api.WORKSPACE_CREATE_REFUSAL_KINDS,
])("decodes typed workspace refusal %s", (kind) => {
  const error = new OctosUiProtocolError(-32_010, "server prose", { kind });
  expect(api.workspaceBrowseRefusal(error)).toEqual({ kind });
});

it("allows browsing only when the feature is advertised", () => {
  const { WORKSPACE_LIST, WORKSPACE_CREATE } =
    api.APPUI_WORKSPACE_BROWSE_METHODS;
  const methods = [WORKSPACE_LIST, WORKSPACE_CREATE];
  const features = [api.APPUI_ONBOARDING_FEATURES.WORKSPACE_BROWSE_V1];
  expect(api.supportsWorkspaceBrowse(makeCaps({ methods, features }))).toBe(
    true,
  );
  expect(api.supportsWorkspaceBrowse(undefined)).toBe(false);

  // An advertised method is never the gate.
  for (const features of [undefined, [], ["onboarding.workspace_probe.v1"]]) {
    const caps = makeCaps(features ? { methods, features } : { methods });
    expect(api.supportsWorkspaceBrowse(caps)).toBe(false);
  }
});

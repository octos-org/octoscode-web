import { expect, it } from "vitest";
import {
  APPUI_ONBOARDING_FEATURES,
  APPUI_WORKSPACE_BROWSE_METHODS,
  parseWorkspaceListResult,
  supportsWorkspaceBrowse,
  workspaceBrowseRefusal,
  WORKSPACE_BROWSE_MAX_ENTRIES,
  WORKSPACE_CREATE_REFUSAL_KINDS,
  WORKSPACE_LIST_REFUSAL_KINDS,
} from "../src/index.ts";
import { OctosUiProtocolError } from "../src/client.ts";

import { makeCaps } from "./fixtures/caps.ts";

/** WEB-WORKSPACE-BROWSER-CONTRACT-5000 — the client half of the contract. */

const canonical_path = "/Users/me/projects";
const folder = (name: string, writable = true) => ({
  name,
  path: canonical_path + "/" + name,
  writable,
});
const listing = {
  canonical_path,
  parent_path: "/Users/me",
  writable: true,
  entries: [folder("octoscode-web"), folder("notes", false)],
  truncated: false,
  hidden_skipped: 3,
};

it("decodes the workspace_list example and enforces the page limit", () => {
  expect(parseWorkspaceListResult(listing)).toEqual(listing);
  const length = WORKSPACE_BROWSE_MAX_ENTRIES;
  const entries = Array.from({ length }, (_, i) => folder("folder-" + i));
  const page = { ...listing, entries, truncated: true };
  expect(parseWorkspaceListResult(page)).toEqual(page);
  const overflow = { ...page, entries: [...entries, folder("over")] };
  expect(parseWorkspaceListResult(overflow)).toBeNull();
});

it.each([...WORKSPACE_LIST_REFUSAL_KINDS, ...WORKSPACE_CREATE_REFUSAL_KINDS])(
  "decodes typed workspace refusal %s",
  (kind) => {
    const error = new OctosUiProtocolError(-32_010, "server prose", { kind });
    expect(workspaceBrowseRefusal(error)).toEqual({ kind });
  },
);

it("allows browsing only when the feature is advertised", () => {
  const { WORKSPACE_LIST, WORKSPACE_CREATE } = APPUI_WORKSPACE_BROWSE_METHODS;
  const methods = [WORKSPACE_LIST, WORKSPACE_CREATE];
  const features = [APPUI_ONBOARDING_FEATURES.WORKSPACE_BROWSE_V1];
  expect(supportsWorkspaceBrowse(makeCaps({ methods, features }))).toBe(true);
  expect(supportsWorkspaceBrowse(undefined)).toBe(false);
  expect(supportsWorkspaceBrowse(makeCaps({ methods }))).toBe(false);
  // An advertised method is never the gate.
  for (const features of [[], ["onboarding.workspace_probe.v1"]])
    expect(supportsWorkspaceBrowse(makeCaps({ methods, features }))).toBe(
      false,
    );
});

import {
  workspace_root as cwd,
  profile_id,
  recent,
} from "../../../../../test-fixtures/workspace.ts";
import { appuiCaps } from "../../test-fixtures/caps.ts";
import { describe, expect, it, vi } from "vitest";
import {
  CORE_UI_FEATURES,
  CORE_UI_METHODS,
  OctosUiProtocolError,
  type OctosUiClient,
} from "@octos-org/octospace-client/protocol";
import { findExistingWorkspaceSession } from "./workspace-recovery.ts";

const SCOPED_CAPS = appuiCaps({
  methods: [CORE_UI_METHODS.SESSION_LIST],
  features: [CORE_UI_FEATURES.SESSION_WORKSPACE_CWD_V1],
});

const workspace = [SCOPED_CAPS, cwd, profile_id] as const;

describe("findExistingWorkspaceSession", () => {
  it("picks the newest attested canonical session for the profile and ignores foreign or retired rows", async () => {
    const listSessions = vi.fn(async () => recent);
    const found = await findExistingWorkspaceSession(
      { listSessions },
      ...workspace,
      (id) => id === "coding:api:web-retired",
    );

    expect(listSessions).toHaveBeenCalledWith({
      cwd,
      profile_id,
    });
    expect(found).toEqual({
      sessionId: "coding:api:web-newest",
      workspaceRoot: cwd,
      profileId: "coding",
    });
  });

  it("ignores unscoped or mismatched-profile listings and rethrows auth refusals", async () => {
    const sessions = [{ id: "coding:api:web-a", message_count: 1 }];
    const listSessions = vi
      .fn<OctosUiClient["listSessions"]>()
      .mockResolvedValueOnce({ sessions })
      .mockResolvedValueOnce({
        workspace_root: cwd,
        profile_id: "other",
        sessions,
      })
      .mockRejectedValueOnce(
        new OctosUiProtocolError(-32003, "denied", {
          kind: "auth_scope_violation",
        }),
      );
    const recover = () =>
      findExistingWorkspaceSession({ listSessions }, ...workspace);
    await expect(recover()).resolves.toBeNull();
    await expect(recover()).resolves.toBeNull();
    await expect(recover()).rejects.toThrow("denied");
  });
});

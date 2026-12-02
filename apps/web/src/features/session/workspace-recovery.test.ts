import { describe, expect, it, vi } from "vitest";
import {
  CORE_UI_FEATURES,
  CORE_UI_METHODS,
  OctosUiProtocolError,
  type UiProtocolCapabilities,
  type OctosUiClient,
} from "@octos-org/octoscode-client/protocol";
import { findExistingWorkspaceSession } from "./workspace-recovery.ts";

const SCOPED_CAPS = {
  supported_methods: [CORE_UI_METHODS.SESSION_LIST],
  supported_features: [CORE_UI_FEATURES.SESSION_WORKSPACE_CWD_V1],
} as unknown as UiProtocolCapabilities;

const workspace = [SCOPED_CAPS, "/srv/proj", "coding"] as const;

describe("findExistingWorkspaceSession", () => {
  it("picks the newest attested canonical session for the profile and ignores foreign or retired rows", async () => {
    const row = (id: string, hour: string) => ({
      id,
      message_count: 1,
      updated_at: `2026-11-28T${hour}:00:00Z`,
    });
    const listSessions = vi.fn(async () => ({
      workspace_root: "/srv/proj",
      profile_id: "coding",
      sessions: [
        row("other:api:web-foreign", "05"),
        row("coding:api:web-retired", "04"),
        row("coding:api:web-older", "02"),
        row("coding:api:web-newest", "03"),
      ],
    }));

    const found = await findExistingWorkspaceSession(
      { listSessions },
      ...workspace,
      (id) => id === "coding:api:web-retired",
    );

    expect(listSessions).toHaveBeenCalledWith({
      cwd: "/srv/proj",
      profile_id: "coding",
    });
    expect(found).toEqual({
      sessionId: "coding:api:web-newest",
      workspaceRoot: "/srv/proj",
      profileId: "coding",
    });
  });

  it("ignores unscoped or mismatched-profile listings and rethrows auth refusals", async () => {
    const sessions = [{ id: "coding:api:web-a", message_count: 1 }];
    const listSessions = vi
      .fn<OctosUiClient["listSessions"]>()
      .mockResolvedValueOnce({ sessions })
      .mockResolvedValueOnce({
        workspace_root: "/srv/proj",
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

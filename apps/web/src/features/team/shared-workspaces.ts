import { useEffect, useState } from "react";
import type {
  SharedWorkspace,
  TeamCommands,
} from "@octos-org/octoscode-client/team";

export interface SharedWorkspaceSelection {
  workspaceId?: string;
  report?: string;
}

export function sharedWorkspaceLink(): SharedWorkspaceSelection | null {
  const params = new URLSearchParams(window.location.search);
  const workspaceId = params.get("teamWorkspace");
  if (!workspaceId) return null;
  const report = params.get("report");
  return { workspaceId, ...(report ? { report } : {}) };
}

export type WorkspaceList =
  | { status: "loading" | "error" }
  | { status: "ready"; workspaces: SharedWorkspace[] };

const loading: WorkspaceList = { status: "loading" };

export function useSharedWorkspaces(
  commands: TeamCommands | null,
  revision: number,
): WorkspaceList {
  const [state, setState] = useState<{
    commands: TeamCommands;
    revision: number;
    result: WorkspaceList;
  }>();
  useEffect(() => {
    if (!commands) return;
    let active = true;
    void commands.listWorkspaces().then(
      (workspaces) => {
        if (active)
          setState({
            commands,
            revision,
            result: { status: "ready", workspaces },
          });
      },
      () => {
        if (active)
          setState({ commands, revision, result: { status: "error" } });
      },
    );
    return () => {
      active = false;
    };
  }, [commands, revision]);
  return state?.commands === commands && state.revision === revision
    ? state.result
    : loading;
}

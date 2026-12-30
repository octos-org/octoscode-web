/** A workspace shared across Core listings, Workspace history and file previews. */
export const root = "/work/notebook";
export const report = "research/asml-supply-chain/report.md";
export const site = "site/index.html";
export const link = { name: "link", path: "link", kind: "symlink" };
export const notebook = {
  sessionId: "research",
  profileId: "local",
  workspaceRoot: root,
  workspaceLabel: "notebook",
  title: null,
  workMode: "code" as const,
  updatedAt: Date.parse("2026-12-29T05:51:12.466Z"),
};

export function session(
  workspace_root: string,
  time: number,
  message_count = 2,
) {
  return {
    workspace_root,
    profile_id: notebook.profileId,
    message_count,
    updated_at: new Date(time).toISOString(),
  };
}

export function entry(path: string, kind: "dir" | "file" = "file") {
  return { path, name: path.split("/").at(-1)!, kind };
}

export const mainFile = {
  filename: "main.rs",
  path: "src/main.rs",
  kind: "file",
  size_bytes: 120,
  modified_at: "2026-11-06T00:00:00Z",
};

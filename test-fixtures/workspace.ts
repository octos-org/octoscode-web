/** A workspace shared across Core listings, Workspace history and file previews. */
export const root = "/work/notebook";
export const report = "research/asml-supply-chain/report.md";
export const site = "site/index.html";
// The Library lists published outputs, never internal work from the same turn.
export const upload = "up/abc123/report.pdf";
export const draft = ".octos/tmp/neways_section.md";
export const patch = ".octos/tmp/patch_report.py";
export const memory = ".octos/MEMORY.md";

export const scratchFiles = [
  draft,
  patch,
  memory,
  ".octos/tmp/report.md",
  root + "/.octos/research-wf/dr-1/state.json",
  "./tmp/draft.md",
  ".tmp/scratch.txt",
  "pkg/__pycache__/a.pyc",
  "/tmp/scratch.py",
  "/private/tmp/scratch.py",
];
export const helpers = [
  "art.py",
  "lib2.py",
  "deck2.py",
  "src/main.rs",
  "scripts/build.sh",
];
export const publications = [
  "deck.pptx",
  "research/report.md",
  site,
  "summary.pdf",
  "charts/revenue.png",
  "data/model.xlsx",
  "audio/episode.mp3",
  "video/clip.mp4",
];

export const turnFiles = [...helpers, ...scratchFiles, ...publications];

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

/** The Core folder browser and session recovery refer to the same canonical path. */
const canonical_path = "/Users/me/projects";
export const folder = (name: string, writable = true) => ({
  name,
  path: canonical_path + "/" + name,
  writable,
});
export const listing = {
  canonical_path,
  parent_path: "/Users/me",
  writable: true,
  entries: [folder("octoscode-web"), folder("notes", false)],
  truncated: false,
  hidden_skipped: 3,
};

export const workspace_root = listing.entries[0]!.path;
export const profile_id = "coding";
const row = (id: string, hour: string) => ({
  id,
  message_count: 1,
  updated_at: `2026-11-28T${hour}:00:00Z`,
});
export const recent = {
  workspace_root,
  profile_id,
  sessions: [
    row("other:api:web-foreign", "05"),
    row("coding:api:web-retired", "04"),
    row("coding:api:web-older", "02"),
    row("coding:api:web-newest", "03"),
  ],
};

export const reportChunk = {
  session_id: "s1",
  path: report,
  size_bytes: 3,
  offset: 0,
  eof: true,
  mime_type: "text/markdown",
  encoding: "base64",
  content_base64: "YWJj",
};

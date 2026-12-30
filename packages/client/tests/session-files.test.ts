import {
  entry as item,
  link,
  mainFile as ENTRY,
} from "../../../test-fixtures/workspace.ts";
import { expect, it, vi } from "vitest";
import { listWorkspaceTree } from "../src/session-files.ts";

const src = { filename: "src", path: "src", kind: "dir" };
const session_id = "s1";
it("pages by keyset cursor and returns folder and file metadata", async () => {
  const rpc = vi
    .fn()
    .mockResolvedValueOnce({ files: [src, ENTRY], next_cursor: ENTRY.path })
    .mockResolvedValueOnce({ files: [ENTRY] });
  const list = "session/files.list";
  const params = { session_id, depth: 1 };
  const first = await listWorkspaceTree(rpc, session_id, { prefix: "" });
  expect(rpc).toHaveBeenCalledWith(list, { ...params, prefix: "" });
  expect(first).toEqual({
    entries: [
      item("src", "dir"),
      {
        ...item("src/main.rs"),
        sizeBytes: 120,
        modifiedAt: Date.parse(ENTRY.modified_at),
      },
    ],
    nextCursor: "src/main.rs",
  });
  const options = { prefix: "src", limit: 200, cursor: "src/lib.rs" };
  const last = await listWorkspaceTree(rpc, session_id, options);
  expect(rpc).toHaveBeenCalledWith(list, { ...params, ...options });
  expect(last.nextCursor).toBeNull();
});

it("distinguishes symlinks, empty files and missing timestamps on slim servers", async () => {
  const empty = item("empty");
  const entries = [link, { ...empty, size_bytes: 0 }];
  const result = await listWorkspaceTree(
    async () => ({ entries }),
    session_id,
    { path: "" },
  );
  expect(result.entries).toEqual([
    { ...link, kind: "file", symlink: true },
    { ...empty, sizeBytes: 0 },
  ]);
});

it("rejects malformed entries and workspace escapes", async () => {
  const entry = { filename: "x", path: "src/x" };
  const outside = ["../outside", "C:\\abs", "a\\b"];
  for (const file of [
    ...outside.map((path) => ({ ...entry, path, kind: "file" })),
    { ...entry, filename: "", kind: "file" },
    { ...entry, kind: "symlink" },
    entry,
  ]) {
    const rpc = async () => ({ files: [file] });
    await expect(listWorkspaceTree(rpc, session_id)).rejects.toThrow(
      /session\/files\.list/,
    );
  }
});

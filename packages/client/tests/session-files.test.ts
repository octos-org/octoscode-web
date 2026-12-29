import { describe, expect, it, vi } from "vitest";
import { listWorkspaceTree } from "../src/session-files.ts";

const ENTRY = {
  filename: "main.rs",
  path: "src/main.rs",
  kind: "file",
  size_bytes: 120,
  modified_at: "2026-11-06T00:00:00Z",
};

describe("listWorkspaceTree", () => {
  it("sends the tree params and returns one folder's page", async () => {
    const rpc = vi.fn(async () => ({
      files: [{ filename: "src", path: "src", kind: "dir" }, ENTRY],
      next_cursor: "src/main.rs",
    }));
    const result = await listWorkspaceTree(rpc, "s1", { prefix: "" });
    expect(rpc).toHaveBeenCalledWith("session/files.list", {
      session_id: "s1",
      prefix: "",
      depth: 1,
    });
    expect(result).toEqual({
      entries: [
        { name: "src", path: "src", kind: "dir" },
        {
          name: "main.rs",
          path: "src/main.rs",
          kind: "file",
          sizeBytes: ENTRY.size_bytes,
          modifiedAt: Date.parse(ENTRY.modified_at),
        },
      ],
      nextCursor: "src/main.rs",
    });
  });

  it("keeps slim symlinks distinguishable from regular files and missing timestamps unknown", async () => {
    const result = await listWorkspaceTree(
      async () => ({
        entries: [
          { name: "link", path: "link", kind: "symlink" },
          { name: "empty", path: "empty", kind: "file", size_bytes: 0 },
        ],
      }),
      "s1",
      { path: "" },
    );
    expect(result.entries).toEqual([
      { name: "link", path: "link", kind: "file", symlink: true },
      { name: "empty", path: "empty", kind: "file", sizeBytes: 0 },
    ]);
  });

  it("rejects malformed entries and workspace escapes instead of showing them", async () => {
    for (const files of [
      [{ filename: "x", path: "../outside", kind: "file" }],
      [{ filename: "x", path: "C:\\abs", kind: "file" }],
      [{ filename: "x", path: "a\\b", kind: "file" }],
      [{ filename: "", path: "src/x", kind: "file" }],
      [{ filename: "x", path: "src/x", kind: "symlink" }],
      [{ filename: "x", path: "src/x" }],
    ]) {
      await expect(
        listWorkspaceTree(async () => ({ files }), "s1"),
      ).rejects.toThrow(/session\/files\.list/);
    }
  });

  it("passes the keyset cursor through and reports the end of the list", async () => {
    const rpc = vi.fn(async () => ({ files: [ENTRY] }));
    const result = await listWorkspaceTree(rpc, "s1", {
      prefix: "src",
      limit: 200,
      cursor: "src/lib.rs",
    });
    expect(rpc).toHaveBeenCalledWith("session/files.list", {
      session_id: "s1",
      prefix: "src",
      depth: 1,
      limit: 200,
      cursor: "src/lib.rs",
    });
    expect(result.nextCursor).toBeNull();
  });
});

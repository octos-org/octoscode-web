import { describe, expect, it } from "vitest";
import * as org from "./session-organization.ts";

describe("session organization preferences (N91)", () => {
  it("isolates by server+user+workspace, validates N94 schema, and clears on Forget", () => {
    const map = new Map<string, string>();
    const storage = {
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    };
    const host = "http://127.0.0.1:50080";
    const a1 = org.sessionOrganizationScope(host, "alice", "/w/a");
    const a2 = org.sessionOrganizationScope(host, "alice", "/w/b");
    const bob = org.sessionOrganizationScope(host, "bob", "/w/a");
    const key = org.sessionEntryKey("_main", "s1");

    let cur = org.toggleSessionPin(
      org.loadSessionOrganization(a1, storage),
      key,
    );
    cur = org.addSessionTag(cur, key, "  Release  ");
    cur = org.addSessionTag(cur, key, "urgent");
    cur = org.renameSessionTag(cur, key, "release", "Ship");
    cur = org.removeSessionTag(cur, key, "urgent");
    expect(org.saveSessionOrganization(a1, cur, storage)).toBe(true);
    expect(org.saveSessionOrganization(bob, cur, storage)).toBe(true);

    expect(org.loadSessionOrganization(a1, storage)).toMatchObject({
      schema: org.SESSION_ORGANIZATION_SCHEMA,
      version: 1,
      pinned: [key],
      tags: { [key]: ["Ship"] },
    });
    expect(org.loadSessionOrganization(a2, storage).pinned).toEqual([]);
    const alicePrefix = org.sessionOrganizationUserPrefix(host, "alice");
    expect(
      org.exportSessionOrganizationForUser(alicePrefix, storage),
    ).toHaveLength(1);
    expect(
      org.parseSessionOrganization(JSON.stringify({ ...cur, token: "secret" })),
    ).toBeNull();

    const pruned = org.pruneSessionOrganizationEntry(cur, key);
    expect(pruned.pinned).toEqual([]);
    expect(pruned.tags).toEqual({});

    org.clearSessionOrganization(alicePrefix, storage);
    expect(org.loadSessionOrganization(a1, storage).pinned).toEqual([]);
    expect(org.loadSessionOrganization(bob, storage).pinned).toEqual([key]);
  });
});

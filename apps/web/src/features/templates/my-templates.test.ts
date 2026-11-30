import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearMyTemplates,
  deleteMyTemplate,
  myTemplateUserPrefix,
  loadMyTemplates,
  MY_TEMPLATE_LIMIT,
  myTemplateScope,
  renameMyTemplate,
  saveMyTemplate,
  type MyTemplate,
} from "./my-templates.ts";

const scopeA = myTemplateScope("http://127.0.0.1:50080", "alice", "/srv/a");
const scopeB = myTemplateScope("http://127.0.0.1:50080", "bob", "/srv/a");
const scopeA2 = myTemplateScope("http://127.0.0.1:50080", "alice", "/srv/b");
const row = (name: string): MyTemplate => ({
  id: crypto.randomUUID(),
  name,
  prompt: "Do the thing",
  materials: "",
  access: "read",
  network: "none",
  mode: "code",
  createdAt: Date.now(),
});

describe("my-templates storage (N78)", () => {
  const storage = new Map<string, string>();
  beforeEach(() => {
    storage.clear();
    vi.stubGlobal("window", {
      localStorage: {
        get length() {
          return storage.size;
        },
        key: (index: number) => [...storage.keys()][index] ?? null,
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => void storage.delete(key),
      },
    });
  });

  it("saves, renames and deletes within the server+user scope", () => {
    const mine = row("Weekly notes");
    expect(saveMyTemplate(scopeA, mine)).toBe(true);
    expect(loadMyTemplates(scopeA)).toEqual([mine]);
    // Another account on the same server sees nothing.
    expect(loadMyTemplates(scopeB)).toEqual([]);
    // The same account's other workspace sees nothing either (T-0882
    // rework), and its own rows come back untouched after a switch.
    expect(loadMyTemplates(scopeA2)).toEqual([]);
    expect(loadMyTemplates(scopeA2)).not.toEqual(loadMyTemplates(scopeA));
    expect(myTemplateScope("http://127.0.0.1:50080", "alice", "/srv/a/")).toBe(
      scopeA,
    );
    expect(renameMyTemplate(scopeA, mine.id, "Weekly recap")).toBe(true);
    expect(loadMyTemplates(scopeA)[0]!.name).toBe("Weekly recap");
    expect(deleteMyTemplate(scopeA, mine.id)).toBe(true);
    expect(loadMyTemplates(scopeA)).toEqual([]);
  });

  it("caps at the limit and clears on Forget", () => {
    for (let i = 0; i < MY_TEMPLATE_LIMIT + 3; i += 1) {
      saveMyTemplate(scopeA, row(`t${i}`));
    }
    expect(loadMyTemplates(scopeA).length).toBe(MY_TEMPLATE_LIMIT);
    saveMyTemplate(scopeA2, row("other workspace"));
    clearMyTemplates(myTemplateUserPrefix("http://127.0.0.1:50080", "alice"));
    expect(loadMyTemplates(scopeA)).toEqual([]);
    expect(loadMyTemplates(scopeA2)).toEqual([]);
  });
});

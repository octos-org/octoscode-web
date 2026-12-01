import { MemoryStorage } from "../../test-fixtures/memory-storage.ts";
import { describe, expect, it } from "vitest";
import { DisplayPreferencesStore } from "./model.ts";
import * as B from "./preferences-bundle.ts";
import { myTemplateScope, type MyTemplate } from "../templates/my-templates.ts";

class QuotaLimitedStorage extends MemoryStorage {
  override setItem(key: string, value: string) {
    if (key.includes("dsw-theme")) throw new Error("quota");
    super.setItem(key, value);
  }
}

const d = new DisplayPreferencesStore().getSavedDisplay();
const tpl: MyTemplate = JSON.parse(
  '{"id":"t1","name":"Weekly","prompt":"Sum","materials":"","access":"read","network":"none","mode":"code","createdAt":1}',
);
const acct = { endpoint: "http://127.0.0.1:50080", principal: "secret-alice" };
const sc = { favorites: [], recent: [] };
const ws = myTemplateScope(acct.endpoint, acct.principal, "/srv/a");

describe("preferences bundle (N94)", () => {
  it("exports safely, rejects bad/secret files, previews, and rolls back", () => {
    const s = new MemoryStorage();
    s.setItem(ws, JSON.stringify([{ ...tpl, prompt: "Local" }]));
    const cur = B.exportPreferencesBundle(
      { appearance: "light", display: d, templateShortcuts: sc, account: acct },
      s,
    );
    const raw = JSON.stringify(cur);
    expect([cur.schema, cur.version, cur.scope.workspaceCount]).toEqual([
      B.PREFERENCES_BUNDLE_SCHEMA,
      1,
      1,
    ]);
    expect(
      !raw.includes("secret-alice") && B.parsePreferencesBundle(raw).ok,
    ).toBe(true);
    for (const k of ["token", "messages", "extra"])
      expect(
        B.parsePreferencesBundle(JSON.stringify({ ...cur, [k]: "x" })).ok,
      ).toBe(false);
    expect(B.parsePreferencesBundle('{"__proto__":{"a":1}}').ok).toBe(false);
    expect(
      B.parsePreferencesBundle("x".repeat(B.PREFERENCES_IMPORT_MAX_BYTES + 1))
        .ok,
    ).toBe(false);
    const inc = {
      ...cur,
      appearance: "dark" as const,
      myTemplates: { "/srv/a": [tpl] },
    };
    expect(
      B.buildPreferencesImportPreview(cur, inc, "merge", acct).counts,
    ).toMatchObject({ overwrite: 1, conflict: 1 });
    const plan = B.buildPreferencesImportPreview(cur, inc, "replace", acct);
    let app = cur.appearance;
    const h = {
      currentAppearance: app,
      currentDisplay: d,
      currentTemplateShortcuts: sc,
      account: acct,
      applyAppearance: (n: typeof app) => void (app = n),
      applyDisplay: () => true,
    };
    const fail = new QuotaLimitedStorage();
    fail.setItem(ws, s.getItem(ws)!);
    expect(
      !B.applyPreferencesImport(plan, h, fail).ok &&
        fail.getItem(ws)?.includes("Local"),
    ).toBe(true);
    const ok = B.applyPreferencesImport(plan, h, s);
    expect(ok.ok && app === "dark").toBe(true);
    if (ok.ok) B.rollbackPreferencesImport(ok.rollback, h, s);
    expect(app === "light" && s.getItem(ws)?.includes("Local")).toBe(true);
  });
});

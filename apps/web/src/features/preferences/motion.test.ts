import { MemoryStorage } from "../../test-fixtures/memory-storage.ts";
import { describe, expect, it } from "vitest";
import {
  bindPreferencesDocument,
  DISPLAY_PREFERENCES_KEY,
  DisplayPreferencesStore,
  parseDisplayPreferences,
} from "./model.ts";
import { prefersReducedMotion } from "./motion.ts";

describe("reduced-motion preferences", () => {
  it("persists motion override without credentials and syncs system media", () => {
    const storage = new MemoryStorage();
    const store = new DisplayPreferencesStore(storage, "en");
    expect(store.getSnapshot().motion).toBe("system");

    store.setMotion("reduce");
    expect(store.save()).toBe(true);
    expect(JSON.parse(storage.getItem(DISPLAY_PREFERENCES_KEY)!).motion).toBe(
      "reduce",
    );
    expect(
      new DisplayPreferencesStore(storage, "en").getSnapshot().motion,
    ).toBe("reduce");
    const polluted = {
      version: 1,
      theme: "terminal",
      language: "en",
      vimMode: false,
      motion: "reduce",
      token: "secret",
    };
    expect(parseDisplayPreferences(JSON.stringify(polluted))).toBeNull();

    store.setMotion("system");
    expect(store.save()).toBe(true);
    expect(
      "motion" in JSON.parse(storage.getItem(DISPLAY_PREFERENCES_KEY)!),
    ).toBe(false);

    const attrs = new Map<string, string>();
    const root = {
      getAttribute: (n: string) => attrs.get(n) ?? null,
      setAttribute: (n: string, v: string) => void attrs.set(n, v),
      removeAttribute: (n: string) => void attrs.delete(n),
    };
    let matches = true;
    const listeners = new Set<() => void>();
    const target = {
      matchMedia: () => ({
        get matches() {
          return matches;
        },
        addEventListener: (_: "change", fn: () => void) =>
          void listeners.add(fn),
        removeEventListener: (_: "change", fn: () => void) =>
          void listeners.delete(fn),
      }),
    };
    const unbind = bindPreferencesDocument(store, root, target);
    expect(prefersReducedMotion(root, target)).toBe(true);

    matches = false;
    listeners.forEach((fn) => fn());
    expect(prefersReducedMotion(root, target)).toBe(false);

    store.setMotion("reduce");
    expect(root.getAttribute("data-reduced-motion")).toBe("true");
    store.setMotion("system");
    expect(root.getAttribute("data-reduced-motion")).toBeNull();

    unbind();
    expect(listeners.size).toBe(0);
  });
});

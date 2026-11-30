import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createUiText } from "../preferences/ui-text.tsx";
import { findSettings } from "../product-controls/settings-directory.ts";
import { WhatsNewDialog } from "./WhatsNewDialog.tsx";
import { WHATS_NEW_GROUPS } from "./whats-new-content.ts";
import {
  recordWhatsNewShown,
  WHATS_NEW_RELEASE,
  whatsNewHintDue,
} from "./whats-new-seen.ts";

describe("What's new (N74)", () => {
  it("points out new notes once, to a browser that used the app before", () => {
    expect(whatsNewHintDue(null, false)).toBe(false); // first visit
    expect(whatsNewHintDue(null, true)).toBe(true); // upgraded from v0.22
    expect(whatsNewHintDue("0.9", false)).toBe(true); // older notes seen
    expect(whatsNewHintDue(WHATS_NEW_RELEASE, true)).toBe(false); // seen
    const stored = new Map<string, string>();
    recordWhatsNewShown({
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => void stored.set(key, value),
      key: () => null,
      length: 0,
    });
    expect([...stored]).toEqual([
      ["octoscode-web.whats-new.v1", WHATS_NEW_RELEASE],
    ]);
  });

  it("has both languages, and every setting it opens exists", () => {
    const all = { notifications: true } as never;
    const items = WHATS_NEW_GROUPS.flatMap((group) => group.items);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    for (const item of items) {
      expect(item.title.en && item.title.zh && item.body.zh).toBeTruthy();
      const target = item.target;
      if (typeof target === "object" && target.setting !== target.section)
        expect(
          findSettings("", [target.section], all, createUiText()).map(
            (setting) => setting.id,
          ),
        ).toContain(target.setting);
    }
  });

  it("hides what this page lacks and explains what this server lacks", () => {
    const html = renderToStaticMarkup(
      <WhatsNewDialog
        availability={(target) =>
          target === "chat"
            ? "hidden"
            : target === "export"
              ? { reason: "This server does not offer this." }
              : "ready"
        }
        onGo={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).not.toContain("Switch between Code and Chat");
    expect(html).toContain("Export a conversation");
    expect(html).toContain("This server does not offer this.");
    expect(html).not.toContain('aria-label="Go there: Export a conversation"');
    expect(html).toContain('aria-label="Go there: Help on every screen"');
  });
});

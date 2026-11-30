import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { MarkdownBody } from "./MarkdownBody.tsx";
import {
  extractMarkdownHeadings,
  shouldShowReplyToc,
} from "./markdown-headings.ts";
import {
  stepUserMessageTarget,
  userMessageNavState,
} from "../timeline/user-message-nav.ts";

test("reply TOC extracts real headings, skips code/quotes, dedupes ids, and matches rendered DOM", () => {
  const md = `## Overview
\`\`\`bash
# Not a heading inside fence
\`\`\`
    # Not a heading indented
> # Not a heading quoted
### \`Details\`
### Details
Summary
---`;

  const headings = extractMarkdownHeadings(md, "r1");
  expect(headings.map((h) => [h.text, h.level, h.depth, h.id])).toEqual([
    ["Overview", 2, 0, "md-h-r1-overview"],
    ["Details", 3, 1, "md-h-r1-details"],
    ["Details", 3, 1, "md-h-r1-details-2"],
    ["Summary", 2, 0, "md-h-r1-summary"],
  ]);
  expect(shouldShowReplyToc(md, headings)).toBe(true);
  expect(shouldShowReplyToc("## One\nhi", headings.slice(0, 1))).toBe(false);

  const html = renderToStaticMarkup(<MarkdownBody text={md} tocScopeId="r1" />);
  expect(html).toContain('data-reply-toc=""');
  for (const h of headings) {
    expect(html).toContain(`id="${h.id}"`);
    expect(html).toContain(`data-toc-jump="${h.id}"`);
  }
  expect(html).not.toContain("Not a heading inside fence</button>");
});

test("user-message navigation enforces boundaries and resets cleanly across branch switch", () => {
  const targets = [
    { id: "u1", itemIndex: 0, preview: "First" },
    { id: "u2", itemIndex: 2, preview: "Second" },
    { id: "u3", itemIndex: 4, preview: "Third" },
  ];
  expect(userMessageNavState(targets, null)).toMatchObject({
    activeIndex: 2,
    canPrevious: true,
    canNext: false,
  });
  expect(stepUserMessageTarget(targets, 0, "previous")).toBeNull();
  expect(stepUserMessageTarget(targets, 2, "next")).toBeNull();
  expect(stepUserMessageTarget(targets, 2, "previous")?.id).toBe("u2");
  expect(userMessageNavState(targets.slice(0, 2), "u3").activeIndex).toBe(1);
});

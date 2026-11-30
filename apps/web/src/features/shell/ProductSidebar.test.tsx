/**
 * N70: the one-list view (and Chat's list) builds a page of rows, not every
 * listed session, yet never drops the open one. Rendered with react-dom/server
 * (apps/web has no jsdom); paging clicks run in the browser measurements.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ProductSidebar } from "./ProductSidebar.tsx";

const sessions = Array.from({ length: 120 }, (_, index) => ({
  id: `s${index}`,
  title: `Session ${index}`,
}));

function flatList(selectedSessionId: string) {
  const html = renderToStaticMarkup(
    <ProductSidebar
      collapsed={false}
      viewMode="flat"
      workspaces={[{ id: "/w", label: "w", path: "/w", sessions }]}
      selectedSessionId={selectedSessionId}
      onCollapsedChange={() => undefined}
      onNewSession={() => undefined}
      onAddWorkspace={() => undefined}
      onWorkspaceExpandedChange={() => undefined}
      onSessionSelect={() => undefined}
      onSettings={() => undefined}
    />,
  );
  return {
    rows: html.match(/id="tree-session-/g)?.length ?? 0,
    more: /Show \d+ more/.exec(html)?.[0],
  };
}

it("builds one page of a long list and offers the rest", () => {
  expect(flatList("s0")).toEqual({ rows: 50, more: "Show 50 more" });
});

it("keeps the open session in the list beyond the first page", () => {
  expect(flatList("s99")).toEqual({ rows: 100, more: "Show 20 more" });
});

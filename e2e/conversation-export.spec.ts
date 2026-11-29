import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FIXTURE_ORIGIN, openSessionId, startSession } from "./fixture-session";
import { observeFrames } from "./turn-observers";

// N35 (T-0809, T-0817): an export is read from the server's history. It keeps
// the exchange the user saw and the files delivered, leaves hidden and
// internal content out, changes nothing, and never makes a prompt that got no
// reply look answered.
test("an export keeps what was said, lists delivered files and leaves a failed prompt unanswered", async ({
  page,
}) => {
  const frames = observeFrames(page);
  await startSession(page, `/srv/work/export-${Date.now()}`);
  const sessionId = await openSessionId(page);
  const rows: [string, string, object?][] = [
    ["system", "SYSTEM_NOTICE"],
    ["user", "Save the report"],
    ["tool", "RAW_TOOL_ERROR"],
    ["user", "Then just summarize it"],
    ["assistant", "Here is the summary.", { reasoning_content: "HIDDEN" }],
    ["assistant", "", { media: ["/srv/work/out/report.md"] }],
  ];
  const messages = rows.map(([role, content, extra], seq) => ({
    ...{ role, content, seq, persisted_at: "2026-11-29T10:00:00Z", media: [] },
    ...extra,
  }));
  await page.request.post(`${FIXTURE_ORIGIN}/__test__/hydrate/override`, {
    data: {
      session_id: sessionId,
      cursor: { stream: sessionId, seq: 0 },
      messages,
    },
  });
  const before = frames.sent.length;
  await page.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Export conversation…" }).click();
  const dialog = page.getByRole("dialog", { name: "Export conversation" });
  // The failed turn's prompt stands alone, not merged into the next one.
  await expect(dialog.locator("article h2")).toHaveText([
    "User",
    "User",
    "Assistant",
    "Delivered files",
  ]);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download Markdown" }).click();
  const markdown = readFileSync((await (await download).path())!, "utf8");
  expect(markdown).toContain(
    "## User\n\nSave the report\n\n## User\n\nThen just summarize it\n\n## Assistant\n\nHere is the summary.",
  );
  expect(markdown).toContain("- report.md");
  for (const hidden of [
    "SYSTEM_NOTICE",
    "RAW_TOOL_ERROR",
    "HIDDEN",
    "/srv/work",
    sessionId,
  ])
    expect(markdown).not.toContain(hidden);
  // Read-only: no turn, permission change or file write went out.
  expect(
    frames.sent
      .slice(before)
      .map((frame) => frame.method ?? "")
      .filter((method) => /^turn\/|\/set$|write|delete/.test(method)),
  ).toEqual([]);
});

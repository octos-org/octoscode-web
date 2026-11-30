import { expect, test } from "@playwright/test";
import {
  connectAndStartWorkspace,
  FIXTURE_ORIGIN,
  openSessionId,
} from "./fixture-session";

test("collapsible reply TOC jumps with focus and prev/next my-message crosses incremental window on desktop and 390px", async ({
  page,
  request,
}) => {
  await connectAndStartWorkspace(page, `/workspace/n88-nav-${Date.now()}`);
  const sessionId = await openSessionId(page);
  const longReply =
    "## Overview\n\nIntro.\n\n```sh\n# Code comment not in TOC\n```\n\n### Details\n\nOne.\n\n### Details\n\nTwo.";

  const res = await request.post(
    `${FIXTURE_ORIGIN}/__test__/deliver-file?session_id=${encodeURIComponent(sessionId)}&name=note.md&caption=${encodeURIComponent(longReply)}`,
  );
  expect(res.ok()).toBe(true);

  const toc = page.locator("[data-reply-toc]");
  await expect(toc).toBeVisible();
  await expect(toc).not.toHaveAttribute("open", "");
  await toc.locator("summary").click();
  await expect(toc.getByRole("button", { name: /Code comment/ })).toHaveCount(
    0,
  );
  await toc.getByRole("button", { name: "Details" }).nth(1).click();
  const secondDetails = page.getByRole("heading", { name: "Details" }).nth(1);
  await expect(secondDetails).toBeFocused();
  await toc.locator("summary").click();
  await expect(secondDetails).toBeVisible();

  await page.routeWebSocket("**/api/ui-protocol/ws**", (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((msg) => server.send(msg));
    server.onMessage((msg) => {
      const frame = JSON.parse(String(msg));
      if (frame.result?.cursor && frame.result?.session_id === sessionId) {
        const ts = "2026-11-30T10:00:00Z";
        delete frame.result.replayed_projection_envelopes;
        delete frame.result.projection_thread_sequences;
        frame.result.messages = Array.from({ length: 48 }, (_, seq) => ({
          seq: seq + 1,
          role: seq % 2 === 0 ? "user" : "assistant",
          content:
            seq % 2 === 0
              ? `My question #${seq / 2 + 1}`
              : `Answer #${(seq + 1) / 2}`,
          turn_id: `t-${Math.floor(seq / 2) + 1}`,
          persisted_at: ts,
        }));
        socket.send(JSON.stringify(frame));
        return;
      }
      socket.send(msg);
    });
  });

  await page.reload();
  const nav = page.locator("[data-user-message-nav]");
  const prevBtn = nav.getByRole("button", { name: "Previous my message" });
  const nextBtn = nav.getByRole("button", { name: "Next my message" });
  const q1 = page
    .getByRole("log", { name: "Conversation timeline" })
    .getByText("My question #1", { exact: true });
  await expect(nav).toContainText("24/24");
  await expect(nextBtn).toBeDisabled();
  await expect(q1).toHaveCount(0);

  for (let step = 0; step < 23; step += 1) await prevBtn.click();
  await expect(nav).toContainText("1/24");
  await expect(prevBtn).toBeDisabled();
  await expect(nextBtn).toBeFocused();
  await expect(q1).toBeInViewport();

  await nextBtn.click();
  await expect(nav).toContainText("2/24");
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBe(0);
});

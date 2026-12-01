import { expect, test } from "@playwright/test";
import { basename } from "node:path";
import {
  newSessionIn,
  productNavigation,
  sendPrompt,
  stopButton,
} from "../e2e/sessions";
import { startSession } from "../e2e/fixture-session";

test("reloading preserves two identical failed execs and the passing unittest", async ({
  page,
  baseURL,
}) => {
  const cwd = process.env.OCTOSCODE_LIVE_WORKSPACE!;
  await startSession(page, cwd, process.env.OCTOSCODE_LIVE_TOKEN!, baseURL!);
  if (await page.locator("[data-user-message]").count())
    await newSessionIn(productNavigation(page), basename(cwd));
  await sendPrompt(
    page,
    "HYDRATE_TOOL_PROBE. Use exec_command three times in this turn. Run the following command twice: python3 -c \"import sys; print('Error: probe_fail_733'); sys.exit(1)\". Then run python3 -m unittest -v. Finally reply HYDRATE_TOOL_DONE.",
  );
  const reply = page
    .locator(".entry-assistant")
    .filter({ hasText: "HYDRATE_TOOL_DONE" });
  await expect(reply).toBeVisible({ timeout: 90_000 });
  await expect(stopButton(page)).toHaveCount(0);
  const group = page.locator("details[data-step-group]");
  const readTools = async () => {
    if ((await group.getAttribute("open")) === null)
      await group.locator("summary").first().click();
    await expect(group.locator("summary").first()).toContainText("Ran 3 steps");
    const cards = page.locator(
      "[data-timeline-entry]:has(> div > .muted > code)",
    );
    return cards.evaluateAll((rows) =>
      rows.map((row) => ({
        id: row.getAttribute("data-timeline-entry"),
        tool: row.querySelector("code")?.textContent,
        status: row
          .querySelector("span[data-status]:not([aria-hidden])")
          ?.getAttribute("data-status"),
        output: row.querySelector("pre")?.textContent,
      })),
    );
  };
  const before = await readTools();
  expect(before.map(({ status }) => status)).toEqual([
    "error",
    "error",
    "complete",
  ]);
  expect(before.map(({ tool }) => tool)).toEqual(Array(3).fill("exec_command"));
  expect(before[0]?.output).toContain("Error: probe_fail_733");
  expect(before[1]?.output).toBe(before[0]?.output);
  expect(before[2]?.output).toContain("OK");
  await page.reload();
  await expect(reply).toBeVisible();
  expect(await readTools()).toEqual(before);
});

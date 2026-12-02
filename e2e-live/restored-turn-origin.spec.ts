import type { SessionOpenResult } from "../packages/client/src/types.ts";
import { OctosUiClient } from "../packages/client/src/client.ts";
import { token, timeline, openWorkspace, required } from "./support/workspace";
import { composer, stopButton } from "../e2e/sessions";
import { observeFrames } from "../e2e/turn-observers";
import { expect, test, type Page } from "@playwright/test";

// Run against a real Core containing #2882 and a slow streaming provider
// (the durability harness recognizes this prompt). No mocked OUP responses.
const prompt = (marker: string) =>
  `Durability probe. Keep counting slowly from 1 to 300, then reply with the exact marker ${marker} and nothing else. Use no tools.`;

async function startOwnTurn(page: Page, marker: string) {
  await openWorkspace(page);
  const input = composer(page);
  await expect(input).toBeEnabled({ timeout: 60_000 });
  await input.fill(prompt(marker));
  await page.getByRole("button", { name: "Send prompt" }).click();
  await expect(stopButton(page)).toBeEnabled({ timeout: 60_000 });
}

async function reloadPrompt(page: Page, marker: string) {
  await page.reload();
  await expect(timeline(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".entry-user", { hasText: marker })).toBeVisible({
    timeout: 30_000,
  });
}

const strip = (page: Page) =>
  page.getByRole("button", { name: "Session settings" });

test("reload recognizes this tab's running turn without sending it again", async ({
  page,
}) => {
  const observed = observeFrames(page);
  const marker = `OWN_RELOAD_${Date.now()}`;
  await startOwnTurn(page, marker);
  await reloadPrompt(page, marker);
  await expect(stopButton(page)).toBeEnabled({ timeout: 30_000 });
  await expect(strip(page)).not.toContainText("Another client");
  await expect(strip(page)).toHaveAttribute("data-state", "responding");
  await expect(strip(page)).toContainText(/Responding|Writing…|Thinking…/);
  await expect(composer(page)).toBeEnabled();
  await composer(page).fill("Continue counting slowly.");
  await expect(
    page.getByRole("button", { name: "Steer prompt", exact: true }),
  ).toBeEnabled();
  await composer(page).fill("");
  expect(observed.calls("turn/start")).toHaveLength(1);
  await stopButton(page).click();
  await expect(stopButton(page)).toHaveCount(0, { timeout: 30_000 });
  expect(observed.calls("turn/start")).toHaveLength(1);
});

test("a prompt stopped before its first reload survives canonical recovery", async ({
  page,
}) => {
  const marker = `DURABILITY_PROBE_STOPPED_${Date.now()}`;
  await startOwnTurn(page, marker);
  await stopButton(page).click();
  await expect(stopButton(page)).toHaveCount(0, { timeout: 60_000 });
  await reloadPrompt(page, marker);
});

test("a turn from a second connection stays observable and interruptible after reload", async ({
  page,
}) => {
  const observed = observeFrames(page);
  await openWorkspace(page);
  await expect(composer(page)).toBeEnabled({ timeout: 60_000 });
  const other = new OctosUiClient({
    endpoint: required("OCTOSCODE_LIVE_PROXY_TARGET"),
    token,
    features: ["session.workspace_cwd.v1", "state.session_hydrate.v1"],
  });
  try {
    await other.connect();
    const request = observed.calls("session/open").at(-1)!;
    const { opened } = observed.replyTo(request)!.result as SessionOpenResult;
    expect(opened.session_id).toBeTruthy();
    await other.openSession({
      session_id: opened.session_id,
      profile_id: opened.active_profile_id,
      cwd: opened.workspace_root,
    });
    await other.startTurn({
      session_id: opened.session_id,
      turn_id: crypto.randomUUID(),
      input: [{ kind: "text", text: prompt(`OTHER_${Date.now()}`) }],
    });
    await expect(strip(page)).toContainText("This session is running", {
      timeout: 30_000,
    });
    await page.reload();
    await expect(strip(page)).toContainText("This session is running", {
      timeout: 30_000,
    });
    await expect(stopButton(page)).toBeEnabled();
    await stopButton(page).click();
    await expect(stopButton(page)).toHaveCount(0, { timeout: 30_000 });
    expect(observed.calls("turn/start")).toHaveLength(0);
  } finally {
    other.disconnect();
  }
});

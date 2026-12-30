import { openSettings } from "../e2e/sessions";
import { cwd, endpoint, openWorkspace } from "./support/workspace";
import { messageBox, connectionForm } from "../e2e/fixture-session";
import { expect, test, type Page } from "@playwright/test";

// The live gate must not assume a specific provider model. Supply the exact
// runtime model id Core is configured to serve; the gate verifies the Session
// runtime label matches it before any turn starts.
const expectedModel =
  process.env.OCTOSCODE_LIVE_EXPECTED_MODEL ?? "glm-5.3-flash";
const expectedModelLabel = modelLabel(expectedModel);
const MARKER = "GLM_E2E_OK";

// Since the composer controls collapsed into the session status strip, the
// permission selector and runtime model readback live in the Session settings
// pane. Opens the pane and returns it with the permission trigger visible.
const limit = { timeout: 30_000 };
function sessionSettings(page: Page) {
  return page.getByRole("button", { name: /Session settings/ });
}
// The strip's FIRST segment is the server-reported runtime model (App feeds it
// from supervision runtimeStatus), so anchor there: a matching Profile default
// rendered anywhere else must never satisfy the gate. The visible context span
// carries "model · permission"; the button's full text also repeats the hidden
// describedby spans, so match the span, not the button.
function expectStripRuntimeModel(page: Page, modelId: string) {
  const escaped = modelId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return expect(
    page
      .getByTestId("session-status-strip")
      .locator('[class*="session-status-strip-context"]'),
  ).toHaveText(new RegExp(`^${escaped} · `), limit);
}

function modelLabel(modelId: string): string {
  return modelId
    .replace(/([a-z])([0-9])/gi, "$1 $2")
    .replace(/[-_.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

test("runs a coding turn with the expected runtime model and restores it after refresh", async ({
  page,
}) => {
  const composer = await openLiveWorkspace(page);
  await composer.fill(
    `Create MODEL_E2E.md in this workspace with exactly one line: ${expectedModelLabel} web end-to-end verified. Read the file back with a tool. Do not modify anything else. After verification, reply with the exact marker ${MARKER}.`,
  );
  await page.getByRole("button", { name: "Send prompt" }).click();

  const result = page.locator(".entry-assistant").filter({ hasText: MARKER });
  for (let attempt = 0; attempt < 180; attempt += 1) {
    if ((await result.count()) > 0 && (await result.last().isVisible())) break;

    const approval = page.getByRole("dialog").filter({
      hasText: "Approval required",
    });
    if ((await approval.count()) > 0 && (await approval.first().isVisible())) {
      await approval
        .first()
        .getByRole("button", { name: /This session/ })
        .click();
    }

    const question = page.getByRole("dialog").filter({
      hasText: "Octos needs input",
    });
    if ((await question.count()) > 0 && (await question.first().isVisible())) {
      throw new Error("The bounded live task unexpectedly requested input");
    }
    await page.waitForTimeout(2_000);
  }
  await expect(result.last()).toBeVisible();
  // A marker may arrive before the terminal event. Wait for the foreground
  // lifecycle to settle before refreshing an owner connection.
  await expect(
    page.getByRole("button", { name: "Stop", exact: true }),
  ).toHaveCount(0, limit);
  await expect(page.locator('.timeline details[data-live="true"]')).toHaveCount(
    0,
  );

  await page.reload();

  await expect(page.locator(".workspace-title small")).toHaveText(cwd, limit);
  await expect(result.last()).toBeVisible();
  await expectStripRuntimeModel(page, expectedModel);

  const settings = await openSettings(page, "General");
  await settings.getByRole("button", { name: "Disconnect" }).click();
  const form = connectionForm(page);
  await expect(form.heading).toBeVisible();
  await expect(form.address).toHaveValue(endpoint);
  expect((await form.token.inputValue()).length).toBeGreaterThan(0);
  await expect(form.connect).toBeVisible();
});

async function openLiveWorkspace(page: Page) {
  await openWorkspace(page);

  const onboarding = page.getByRole("dialog", {
    name: "Create your local coding profile",
  });
  const strip = sessionSettings(page);
  await expect(strip.or(onboarding).first()).toBeVisible(limit);
  if (await onboarding.isVisible()) {
    throw new Error(
      "The live server requires Profile onboarding; configure it before the GLM gate.",
    );
  }
  await expect(
    page.getByRole("heading", { name: "Activate this coding workspace?" }),
  ).toHaveCount(0);

  await expect(page.locator(".workspace-title small")).toHaveText(cwd, limit);

  const launchError = page.getByRole("alert").first();
  await expect(strip.or(launchError).first()).toBeVisible(limit);
  if (await launchError.isVisible()) {
    throw new Error(
      `The live Session could not open: ${await launchError.innerText()}`,
    );
  }

  await expect(strip).toBeVisible(limit);
  await strip.click();
  const dialog = page.getByRole("dialog", { name: "Session settings" });
  await expect(dialog).toBeVisible(limit);
  const permission = dialog.getByRole("button", { name: /^Permission:/ });
  await expect(permission).toBeVisible(limit);
  await permission.click();
  const permissionMenu = page.getByRole("menu", { name: "Permission" });
  const workspaceWrite = permissionMenu
    .getByRole("menuitemradio", { name: /^Write ·/ })
    .first();
  await expect(workspaceWrite).toBeVisible();
  if ((await workspaceWrite.getAttribute("aria-checked")) !== "true") {
    await workspaceWrite.click();
  } else {
    await page.keyboard.press("Escape");
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  const statusStrip = page.getByTestId("session-status-strip");
  await expectStripRuntimeModel(page, expectedModel);
  await expect(statusStrip).toContainText("Workspace write");

  const composer = messageBox(page);
  await expect(composer).toBeEnabled({ timeout: 30_000 });
  return composer;
}

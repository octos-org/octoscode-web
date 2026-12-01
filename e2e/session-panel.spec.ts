import { expect, test, type Page } from "@playwright/test";
import { sessionPanelToggle, startSession } from "./fixture-session";
import { sendError, sendResult } from "./wire";

const panel = (page: Page) =>
  page.getByRole("complementary", { name: "Session panel" });

test("Files browses the real workspace tree and previews any file in it", async ({
  page,
}) => {
  // T-0417: the server lists the workspace (dirs AND files); the panel
  // browses folders, pages, and opens a plain workspace file for preview.
  await startSession(page, `/workspace/file-tree-${Date.now()}`);
  await sessionPanelToggle(page).click();
  await panel(page).getByRole("tab", { name: "Files" }).click();
  const files = panel(page).getByRole("tabpanel");
  const draft = page.getByRole("textbox", { name: "Message Octos" });
  const fileButton = (name: string) =>
    files.getByRole("button", { name, exact: true });
  await expect(fileButton("README.md")).toBeVisible();
  await expect(fileButton("src")).toHaveAttribute("aria-expanded", "false");

  // Nested browse down to a leaf file, then preview it.
  await fileButton("src").click();
  await fileButton("nested").click();
  await fileButton("deep.txt").click();
  await expect(panel(page).getByLabel("Selected file")).toContainText(
    "src/nested/deep.txt",
  );
  const content = "deep tree content";
  await panel(page).getByRole("searchbox").fill(content);
  await expect(panel(page).locator('li[value="1"] mark')).toHaveText(content);

  // Keyset pagination: docs lists two entries, "Show more" the third.
  await panel(page).getByRole("tab", { name: "Files" }).click();
  await fileButton("docs").click();
  await expect(fileButton("guide.md")).toBeVisible();
  await expect(fileButton("spec.md")).toHaveCount(0);
  await fileButton("Show more").click();
  await expect(fileButton("spec.md")).toBeVisible();

  // The selection and expanded folders survive a reload from server facts.
  await page.reload();
  await expect(draft).toBeEnabled({ timeout: 30_000 });
  await panel(page).getByRole("tab", { name: "Files" }).click();
  await expect(fileButton("deep.txt")).toBeVisible();
  await expect(fileButton("deep.txt")).toHaveAttribute("aria-current", "true");
  await draft.fill("Compare @spec");
  await expect(
    page.getByRole("option", { name: "docs/spec.md" }),
  ).toBeVisible();
  await draft.press("Enter");
  await expect(draft).toHaveValue('Compare @"docs/spec.md" ');
  await draft.press("Enter");
  await expect(page.locator(".entry-user pre span")).toHaveText("docs/spec.md");
});

test("desktop Session panel closes on Escape and close button and returns focus to its toggle", async ({
  page,
}) => {
  await startSession(page, `/workspace/panel-focus-${Date.now()}`);
  const toggle = sessionPanelToggle(page);
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(panel(page)).toBeVisible();
  // Opening moves keyboard focus into the panel (T-0868): without it the
  // panel is last in the page's tab order, sixteen Tab presses away.
  await expect(
    panel(page).getByRole("tab", { name: "Overview" }),
  ).toBeFocused();

  await panel(page).getByRole("tab", { name: "Overview" }).focus();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeHidden();
  await expect(toggle).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(panel(page)).toBeVisible();
  await panel(page)
    .getByRole("button", { name: "Close session panel" })
    .focus();
  await page.keyboard.press("Enter");
  await expect(panel(page)).toBeHidden();
  await expect(toggle).toBeFocused();
});

test("editing workspace instructions keeps the draft when the saved file changes", async ({
  page,
}) => {
  let source = {
    scope: "workspace",
    revision: "first",
    content: "Use Markdown.",
    writable: true,
  };
  await page.routeWebSocket("**/api/ui-protocol/ws**", (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      const frame = JSON.parse(String(message));
      const caps = frame.result?.opened?.capabilities;
      if (caps)
        caps.supported_methods.push(
          "session/instructions/read",
          "session/instructions/update",
        );
      socket.send(JSON.stringify(frame));
    });
    socket.onMessage((message) => {
      const { id, method, params } = JSON.parse(String(message));
      if (method === "session/instructions/read")
        sendResult(socket, id, { sources: [source] });
      else if (method === "session/instructions/update") {
        if (params.expected_revision !== source.revision)
          sendError(socket, id, { code: -32001, message: "Revision changed" });
        else {
          source = { ...source, revision: "saved", content: params.content };
          sendResult(socket, id, { source });
        }
      } else server.send(message);
    });
  });
  await startSession(page, "/workspace/instructions");
  await sessionPanelToggle(page).click();
  await panel(page).getByRole("tab", { name: "Instructions" }).click();
  await panel(page).getByRole("button", { name: "Edit instructions" }).click();
  const draft = panel(page).getByRole("textbox", { name: "Your draft" });
  await draft.fill("Use CSV.");
  source = { ...source, revision: "second", content: "Use plain text." };
  const save = panel(page).getByRole("button", { name: "Save", exact: true });
  await save.click();
  await panel(page).getByRole("button", { name: "Read saved version" }).click();
  await expect(draft).toHaveValue("Use CSV.");
  await expect(
    panel(page).getByText("Use plain text.", { exact: true }),
  ).toBeVisible();
  await panel(page)
    .getByRole("button", { name: "Keep editing from this revision" })
    .click();
  await save.click();
  await expect(
    panel(page).getByText("Use CSV.", { exact: true }),
  ).toBeVisible();
  expect(source.content).toBe("Use CSV.");
});

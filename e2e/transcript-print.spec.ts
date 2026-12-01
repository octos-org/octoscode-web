import { expect, test } from "@playwright/test";
import { connectAndStartWorkspace, messageBox } from "./fixture-session";
import { sendPrompt } from "./sessions";

test("printing the conversation leaves the original tab and draft ready", async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    window.print = () =>
      console.info("Printing transcript", document.body.textContent);
  });
  await connectAndStartWorkspace(page, "/workspace/print");
  await sendPrompt(page, "Show the Markdown transcript surface");
  await page.getByText("Durable coding transcript", { exact: true }).waitFor();
  await messageBox(page).fill("Unsent draft");
  await page.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByRole("menuitem", { name: /Export conversation/ }).click();
  const printed = context.waitForEvent("console", (m) =>
    m.text().startsWith("Printing transcript"),
  );
  await page.getByRole("button", { name: "Print / Save PDF" }).click();
  const text = (await printed).text();
  expect(text).toContain("Show the Markdown transcript surface");
  expect(text).not.toContain("Unsent draft");
  await expect(messageBox(page)).toHaveValue("Unsent draft");
  expect(context.pages()).toHaveLength(1);
});

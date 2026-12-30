import { expect, test } from "@playwright/test";
import { messageBox, startSession, submitWithEnter } from "./fixture-session";
import { connectorQuestion } from "./core-variants";

test("returns the label to the requesting connector", async ({ page }) => {
  const { scope, replies } = await connectorQuestion(page);
  await startSession(page, "/workspace/connector-form");
  const draft = messageBox(page);
  await submitWithEnter(draft, "Request question fixture");
  const field = page.getByRole("textbox", { name: "label", exact: true });
  await expect(field).toBeFocused();
  await submitWithEnter(field, "blue");
  await expect(draft).toBeFocused();
  expect(scope.session_id).toBeTruthy();
  expect(scope.turn_id).toBeTruthy();
  expect(replies).toEqual([
    { ...scope, action: "accept", content: { label: "blue" } },
  ]);
});

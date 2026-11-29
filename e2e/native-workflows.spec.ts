import { expect, test, type Page } from "@playwright/test";
import { holdTerminals } from "./fixture-controls";
import { connectAndStartWorkspace } from "./fixture-session";
import { composer } from "./sessions";
import { observeFrames } from "./turn-observers";

type Probe = ReturnType<typeof observeFrames>;
async function connect(page: Page, probe: Probe, name: string, native = true) {
  const cwd = `/srv/work/${native ? "native-workflows-" : "native-disabled-"}${name}`;
  await connectAndStartWorkspace(page, cwd);
  await expect
    .poll(() => probe.calls("session/open").length)
    .toBeGreaterThan(0);
  const sessionId = probe.calls("session/open").at(-1)!.params!.session_id;
  if (typeof sessionId !== "string")
    throw new Error("Expected a full Session ID");
  return sessionId;
}
async function submit(page: Page, text: string) {
  await composer(page).fill(text);
  // Escape dismisses an open palette, but otherwise interrupts active work.
  // Ordinary prompt submission must not change the owning turn's lifecycle.
  if (await page.getByRole("listbox", { name: "Commands" }).isVisible()) {
    await composer(page).press("Escape");
  }
  await page
    .getByRole("button", { name: /^(Send|Queue|Steer) prompt$/ })
    .click();
}

test("native commands fail closed when the original fixture does not advertise them", async ({
  page,
}) => {
  const probe = observeFrames(page);
  await connect(page, probe, "capabilities", false);
  // This fixture advertises turn inspection but withholds the other native methods.
  await submit(page, "/turn state 00000000-0000-4000-8000-000000000001");
  const advertised = page.getByRole("dialog", { name: "Turn state" });
  await expect(advertised).toBeVisible();
  await advertised.getByRole("button", { name: "Close inspector" }).click();
  await expect(advertised).toHaveCount(0);
  const unavailable = [
    ["/btw explain", "session/btw"],
    ["/threads", "thread/graph/get"],
    ["/goal", "session/goal/get"],
    ["/agents", "agent/list"],
    ["/loop", "loop/create"],
    ["/permissions", "approval/scopes/list"],
  ] as const;
  for (const [command] of unavailable) {
    await submit(page, command);
    await expect(
      page.getByText(`${command.split(" ")[0]} is unavailable`, {
        exact: true,
      }),
    ).toBeVisible();
  }
  for (const [, method] of unavailable)
    expect(probe.calls(method)).toHaveLength(0);
  expect(probe.calls("turn/start")).toHaveLength(0);
  expect(probe.calls("turn/state/get").length).toBeGreaterThanOrEqual(1);
});

test("Enter steers a compatible running turn by default, while the Queue control defers it", async ({
  page,
  request,
}) => {
  const probe = observeFrames(page);
  const sessionId = await connect(page, probe, "steering-default");
  const promptQueue = page.getByRole("region", { name: "Queued prompts" });
  await holdTerminals(request);
  await submit(page, "Default-steering active owner");
  await expect.poll(() => probe.calls("turn/start").length).toBe(1);
  const first = probe.calls("turn/start")[0]!;
  await probe.settled(first);

  // No /steer on: plain Enter must still steer the running turn.
  await submit(page, "Default-steered follow-up");
  await expect.poll(() => probe.calls("turn/steer").length).toBe(1);
  await probe.settled(probe.calls("turn/steer")[0]!);
  expect(probe.calls("turn/steer")[0]!.params).toEqual({
    session_id: sessionId,
    expected_turn_id: first.params!.turn_id,
    input: [{ kind: "text", text: "Default-steered follow-up" }],
  });
  expect(probe.calls("turn/interrupt")).toHaveLength(0);

  // The Queue control defers compatible input that Enter would steer: the
  // text rides the existing FIFO as a pending turn, never a second steer.
  await composer(page).fill("Explicitly queued after the active turn");
  await page.getByRole("button", { name: "Queue", exact: true }).click();
  await expect(
    page.getByText("Explicitly queued after the active turn"),
  ).toBeVisible();
  expect(probe.calls("turn/steer")).toHaveLength(1);
  expect(probe.calls("turn/interrupt")).toHaveLength(0);

  // Tab still queues deliberately: the steer path must not swallow it. Empty
  // the FIFO first (Enter only steers while nothing is queued), then wait for
  // the queued row before counting, so the count cannot pass before Tab has
  // done anything.
  await promptQueue
    .getByRole("button", { name: "Remove queued prompt 1" })
    .click();
  await expect(promptQueue).toHaveCount(0);
  await composer(page).fill("Queued with Tab after the active turn");
  await composer(page).press("Tab");
  await expect(promptQueue).toContainText(
    "Queued with Tab after the active turn",
  );
  expect(probe.calls("turn/steer")).toHaveLength(1);
  expect(probe.calls("turn/interrupt")).toHaveLength(0);
});

test("a paused loop keeps its last trigger and has no upcoming run", async ({
  page,
}) => {
  await connect(page, observeFrames(page), "paused-loop");
  await submit(page, "/loop");
  const loops = page.getByRole("region", { name: "Recurring loops" });
  await loops.getByLabel("New loop prompt").fill("Check the weekly draft");
  await loops.getByRole("button", { name: "Create loop" }).click();
  const row = loops
    .getByRole("listitem")
    .filter({ hasText: "Check the weekly draft" });
  const fire = row.getByRole("button", { name: /^Fire loop/ });
  await fire.click();
  await row.getByRole("button", { name: /^Pause loop/ }).click();
  await expect(row.getByText("Not scheduled")).toBeVisible();
  await expect(fire).toHaveCount(0);
  const lastTrigger = row
    .getByText("Last triggered")
    .locator("..")
    .getByRole("definition");
  await expect(lastTrigger).toHaveText(/\d/);
  await row.getByRole("button", { name: /^Resume loop/ }).click();
  await expect(fire).toBeEnabled();
  await expect(row.getByText("Not scheduled")).toHaveCount(0);
});

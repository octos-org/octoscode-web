import { fixtureCommand } from "./fixture-controls";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { connectAndStartWorkspace } from "./fixture-session.ts";
import {
  composer,
  newSessionIn,
  productNavigation,
  selectSession,
  selectedSessionId,
  sendPrompt,
} from "./sessions";
import { observeFrames, type WireFrame } from "./turn-observers";

const APPROVAL_TITLE = "Run product checks?";
const QUESTION_TITLE = "Choose verification depth";

const promptQueue = (page: Page) =>
  page.getByRole("region", { name: "Queued prompts" });

type Frames = ReturnType<typeof observeFrames>;

/** Every approval/respond and user_question/respond frame sent, in order. */
const responds = (frames: Frames): WireFrame[] =>
  frames.sent.filter(
    (frame) =>
      frame.method === "approval/respond" ||
      frame.method === "user_question/respond",
  );

async function injectScopeProbe(
  request: APIRequestContext,
  page: Page,
  sessionId: string,
  event: string,
) {
  const query = new URLSearchParams({ session_id: sessionId, event });
  await fixtureCommand(request, `scope/inject?${query}`);
  // prettier-ignore
  await expect(page.getByText(`Scope ownership barrier: ${event}`, { exact: true }),).toBeVisible();
}

interface PendingQuestion {
  sessionId: string;
  questionId: string;
  turnId: string;
}

function requiredId(value: unknown): string {
  if (typeof value !== "string" || !value)
    throw new Error("Missing interaction identity");
  return value;
}

async function nextPendingQuestion(
  frames: Frames,
  seen: Set<string>,
): Promise<PendingQuestion> {
  const fresh = (): WireFrame[] =>
    frames
      .events("user_question/requested")
      .filter(
        (frame) =>
          typeof frame.params?.question_id === "string" &&
          !seen.has(frame.params.question_id),
      );
  await expect.poll(() => fresh().length).toBeGreaterThan(0);
  const frame = fresh()[0]!;
  const sessionId = requiredId(frame.params?.session_id);
  const questionId = requiredId(frame.params?.question_id);
  const turnId = requiredId(frame.params?.turn_id);
  const owningStarts = frames
    .calls("turn/start")
    .filter(
      (start) =>
        start.params?.session_id === sessionId &&
        start.params.turn_id === turnId,
    );
  expect(owningStarts).toHaveLength(1);
  seen.add(questionId);
  return { sessionId, questionId, turnId };
}

test("rejects same-base foreign-topic approval and terminal traffic without settling or poisoning the ordinary owner", async ({
  page,
  request,
}) => {
  const probe = observeFrames(page);
  await connectAndStartWorkspace(page, "/srv/work/topic-scope-approval");
  await expect(composer(page)).toBeEnabled();
  await sendPrompt(page, "Topic scope approval fixture");
  await expect.poll(() => probe.calls("turn/start").length).toBe(1);
  const owner = probe.calls("turn/start")[0]!.params;
  const sessionId = requiredId(owner?.session_id);
  const turnId = requiredId(owner?.turn_id);
  expect(sessionId).not.toContain("#");
  await sendPrompt(page, "Continue after the genuine owner interaction");
  await expect(promptQueue(page).locator("strong")).toHaveText("1 queued");
  const hydrationCount = probe.calls("session/hydrate").length;
  // prettier-ignore
  const ownerDialog = page.getByRole("dialog", { name: APPROVAL_TITLE });
  // prettier-ignore
  const foreignDialog = page.getByRole("dialog", { name: "Foreign-topic approval must stay hidden" });

  await injectScopeProbe(request, page, sessionId, "foreign-request");
  await expect(foreignDialog).toHaveCount(0);
  await expect(ownerDialog).toHaveCount(0);
  expect(responds(probe)).toHaveLength(0);
  expect(probe.calls("turn/start")).toHaveLength(1);

  await injectScopeProbe(request, page, sessionId, "owner-request");
  await expect(ownerDialog).toBeVisible();
  await injectScopeProbe(request, page, sessionId, "foreign-resolution");
  await expect(ownerDialog).toBeVisible();
  await injectScopeProbe(request, page, sessionId, "foreign-cursor");
  expect(probe.calls("session/hydrate")).toHaveLength(hydrationCount);
  // prettier-ignore
  await expect(page.getByText("FOREIGN_TOPIC_OUTPUT_MUST_NOT_APPEAR", { exact: true })).toHaveCount(0);
  await expect(ownerDialog).toBeVisible();
  await injectScopeProbe(request, page, sessionId, "foreign-terminal");
  await expect(ownerDialog).toBeVisible();
  // The interaction replaces the composer/queue preview while it is open;
  // wire admission and the later valid-owner drain prove queue ownership.
  expect(probe.calls("turn/start")).toHaveLength(1);
  expect(probe.calls("session/hydrate")).toHaveLength(hydrationCount);
  expect(responds(probe)).toHaveLength(0);

  await ownerDialog.getByRole("button", { name: /Allow once/ }).click();
  await expect(ownerDialog).toHaveCount(0);
  await expect.poll(() => probe.calls("turn/start").length).toBe(2);
  const answered = responds(probe);
  expect(answered).toHaveLength(1);
  expect(answered[0]!.method).toBe("approval/respond");
  expect(answered[0]!.params).toMatchObject({
    session_id: sessionId,
    approval_id: `approval-${turnId}`,
  });
  expect(answered[0]!.params).not.toHaveProperty("topic");
  expect(probe.calls("turn/start")[1]!.params!.session_id).toBe(sessionId);
  expect(probe.calls("turn/start")[1]!.params!.turn_id).not.toBe(turnId);
  await expect(
    page.locator(".entry-assistant").filter({
      hasText: "Completed with pnpm check and all tests passing.",
    }),
  ).toHaveCount(1);
  await expect(promptQueue(page)).toHaveCount(0);
  await expect(foreignDialog).toHaveCount(0);
  expect(probe.calls("session/hydrate")).toHaveLength(hydrationCount);
  const foreignRequests = probe
    .events("approval/requested")
    .filter((frame) => frame.params?.topic === "foreign-routing-topic");
  expect(foreignRequests).toHaveLength(1);
  expect(foreignRequests[0]!.params).toMatchObject({
    session_id: sessionId,
    turn_id: turnId,
    approval_id: `approval-${turnId}`,
  });
});

// Capture each pending question before answering B, A and C, so a session
// switch alone cannot satisfy the wire, ACK or terminal assertions.
test("keeps three concurrent parked questions bound to their Sessions and resolves them out of order", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const workspaceName = "three-questions-ownership";
  const cwd = `/srv/work/${workspaceName}`;
  const frames = observeFrames(page);

  await connectAndStartWorkspace(page, cwd);
  const sidebar = productNavigation(page);
  const sessions = sidebar.locator('[role="treeitem"][data-session-id]');
  await expect(sessions).toHaveCount(1);
  const questionDialog = page.getByRole("dialog", { name: QUESTION_TITLE });
  const seen = new Set<string>();

  async function askQuestion() {
    await sendPrompt(page, "Request question fixture");
    await expect(questionDialog).toBeVisible();
    return nextPendingQuestion(frames, seen);
  }

  const aTitle = await selectedSessionId(sidebar);
  const a = await askQuestion();

  const bTitle = await newSessionIn(sidebar, workspaceName);
  await expect(sessions).toHaveCount(2);
  const b = await askQuestion();

  const cTitle = await newSessionIn(sidebar, workspaceName);
  await expect(sessions).toHaveCount(3);
  const c = await askQuestion();

  // Three distinct Sessions, three distinct native question/turn ids, all
  // parked before any answer.
  expect(new Set([aTitle, bTitle, cTitle]).size).toBe(3);
  expect(new Set([a.sessionId, b.sessionId, c.sessionId]).size).toBe(3);
  expect(new Set([a.questionId, b.questionId, c.questionId]).size).toBe(3);
  expect(new Set([a.turnId, b.turnId, c.turnId]).size).toBe(3);
  expect(responds(frames)).toHaveLength(0);

  // Switching alone must not answer, cancel, interrupt, or emit a response.
  for (const title of [aTitle, bTitle, cTitle, aTitle]) {
    await selectSession(sidebar, title);
    await expect(questionDialog).toHaveCount(1);
  }
  expect(responds(frames)).toHaveLength(0);
  expect(frames.calls("turn/interrupt")).toHaveLength(0);

  // prettier-ignore
  const answerQuestion = async (title: string, expected: PendingQuestion,): Promise<void> => {
    await selectSession(sidebar, title);
    await expect(questionDialog).toBeVisible({ timeout: 10_000 });
    await questionDialog.getByLabel(/Full/).check();
    await questionDialog.getByRole("button", { name: "Continue" }).click();
    await expect(questionDialog).toHaveCount(0);
    // Exactly one outgoing respond for THIS question, naming ITS Session.
    const respondsTo = () =>
      frames
        .calls("user_question/respond")
        .filter((frame) => frame.params?.question_id === expected.questionId);
    await expect.poll(() => respondsTo().length).toBe(1);
    const request = respondsTo()[0]!;
    expect(request.params!.session_id).toBe(expected.sessionId);
    // The answer carries the option the user picked.
    expect(request.params!.answers).toEqual([{ selected_labels: ["Full"] }]);
    // The JSON-RPC response to THAT request id must echo the same question.
    await frames.settled(request);
    expect(frames.replyTo(request)!.result).toMatchObject({
      accepted: true,
      question_id: expected.questionId,
    });
  };

  // Out of order: B, then A, then C.
  await answerQuestion(bTitle, b);
  // B's resolution must not touch A or C: both still park their question.
  await selectSession(sidebar, aTitle);
  await expect(questionDialog).toHaveCount(1);
  await selectSession(sidebar, cTitle);
  await expect(questionDialog).toHaveCount(1);
  await answerQuestion(aTitle, a);
  await answerQuestion(cTitle, c);

  // Answers went out in the exact out-of-order sequence B, A, C, and every
  // one of the three requests got its own correlated ACK (no shared id).
  await expect
    .poll(() =>
      frames
        .calls("user_question/respond")
        .map((frame) => frame.params?.question_id),
    )
    .toEqual([b.questionId, a.questionId, c.questionId]);
  const acked = frames
    .calls("user_question/respond")
    .filter((frame) => frames.replyTo(frame)?.result);
  expect(new Set(acked.map((frame) => frame.id)).size).toBe(3);

  // Include every terminal for these turns so a duplicate or non-completed
  // terminal changes the result, regardless of cross-session delivery order.
  const expectedTurns = [a, b, c].map((q) => `${q.sessionId}|${q.turnId}`);
  const capturedTerminals = () =>
    frames
      .events("projection/envelope")
      .flatMap(({ params }) => {
        const key = `${params?.session_id}|${params?.turn_id}`;
        if (
          params?.payload?.type !== "turn_terminal" ||
          !expectedTurns.includes(key)
        )
          return [];
        return [`${key}|${params.payload.data?.outcome}`];
      })
      .sort();
  await expect
    .poll(capturedTerminals)
    .toEqual(expectedTurns.map((key) => `${key}|completed`).sort());
});

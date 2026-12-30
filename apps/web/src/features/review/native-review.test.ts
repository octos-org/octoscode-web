import { expect, it } from "vitest";
import { CORE_UI_METHODS, isRecord } from "@octos-org/octoscode-client";
import { connectedRecords } from "../../test-fixtures/connected-client.ts";
import { turnNotification } from "../../test-fixtures/turn-notification.ts";
import { flush } from "../session/session-record-test-fixture.ts";
import { createNativeReviewBinding } from "./native-review.ts";

it("keeps an ordinary prompt queued behind native review in its own session", async () => {
  const { manager, open, notifications, start, request } =
    connectedRecords(true);
  request.mockImplementation(async (method, params) => {
    if (method !== CORE_UI_METHODS.REVIEW_START || !isRecord(params))
      throw new Error("Unexpected review RPC");
    return {
      accepted: true,
      session_id: params.session_id,
      turn_id: params.turn_id,
      workflow: "code_review",
      backend: "native",
      agent_count: 3,
    };
  });
  const record = await open("coding:local:A");
  const other = await open("coding:local:B");
  manager.select(other.scope);
  const turnId = createNativeReviewBinding({ manager, record }).start("");
  record.controller.enqueueTurn({ turnId: "next", text: "follow up" });
  await flush();
  expect(start).not.toHaveBeenCalled();
  const session_id = record.scope.sessionId;
  const finished = turnNotification(
    CORE_UI_METHODS.TURN_COMPLETED,
    session_id,
    turnId,
  );
  for (const listen of notifications) listen(finished);
  await flush();
  expect(start).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ session_id, turn_id: "next" }),
  );
  expect(manager.selected()).toBe(other);
  expect(record.controller.snapshot().active?.turnId).toBe("next");
});

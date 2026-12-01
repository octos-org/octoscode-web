import { expect, test } from "@playwright/test";
import { messageBox, startSession } from "./fixture-session";
import { advertiseOperations, interceptRequests, sendResult } from "./wire";

test("returns the label to the requesting connector", async ({ page }) => {
  const respond = "mcp/elicitation/respond";
  const replies: unknown[] = [];
  let scope = {};
  const receipt = { request_id: "paper-1", status: "submitted" };
  const feature = "mcp.elicitation.form_text.v1";
  await interceptRequests(
    page,
    (request, socket) => {
      if (request.method !== respond) return;
      replies.push(request.params);
      sendResult(socket, request.id, receipt);
      return true;
    },
    (frame) => {
      advertiseOperations(frame.result, [respond], [feature]);
      if (frame.method !== "user_question/requested") return;
      scope = {
        profile_id: "_main",
        session_id: frame.params.session_id,
        turn_id: frame.params.turn_id,
        request_id: receipt.request_id,
      };
      frame.method = "mcp/elicitation/requested";
      frame.params = {
        ...scope,
        connector_id: "paper_board",
        connector_name: "Paper Board",
        message: "Choose a label",
        field: {
          name: "label",
          title: "Sample label",
          type: "string",
          required: true,
        },
      };
    },
  );
  await startSession(page, "/workspace/connector-form");
  const draft = messageBox(page);
  await draft.fill("Request question fixture");
  await draft.press("Enter");
  const field = page.getByRole("textbox", { name: "Sample label" });
  await expect(field).toBeFocused();
  await field.fill("blue");
  await field.press("Enter");
  await expect(draft).toBeFocused();
  expect(replies).toEqual([
    { ...scope, action: "accept", content: { label: "blue" } },
  ]);
});

import { describe, expect, it } from "vitest";
import { CORE_UI_METHODS } from "@octos-org/octoscode-client";
import {
  approvalRequested,
  enqueue,
  delta,
  flush,
  harness,
  hydrate,
  open,
  rows,
  expectStarts,
  starts,
  startsFor,
  terminal,
} from "./session-record-test-fixture.ts";

const decision = (approval_id: string) => ({
  session_id: "A",
  approval_id,
  decision: "approve",
  approval_scope: "turn",
});

/**
 * Three retained records on ONE pooled client: a real approval blocks A while
 * B/C drain; selection, foreign decisions and genuinely stale frames stay
 * isolated. Queue/ledger/controller/folding logic is the REAL manager stack.
 */
describe("SessionRecordManager three-record concurrency", () => {
  it("A blocked on a REAL approval while B/C drain exactly once; second starts gated on OBSERVED entry; selection switches never reset; foreign interrupt/decision and genuinely-stale cursor events stay isolated", async ({
    onTestFinished,
  }) => {
    const h = harness();
    onTestFinished(() => h.manager.suspendRecords());
    const a = await open(h, "A");
    const b = await open(h, "B");
    const c = await open(h, "C");
    for (const record of [a, b, c]) {
      const id = record.scope.sessionId;
      enqueue(record, id + "1", id + "2");
    }
    expectStarts(h.client, "A/A1", "B/B1", "C/C1");
    // A's active turn hits a REAL approval; only A's ledger is waiting.
    h.client.emit(approvalRequested("A", "A1", "ap-A1"));
    expect(a.interactions.getSnapshot().approval?.body).toBe("body-ap-A1");
    expect(b.interactions.getSnapshot().approval).toBeNull();
    expect(c.interactions.getSnapshot().approval).toBeNull();
    // Repeated selection switches while A is blocked.
    for (const record of [b, c, a, c, b, a, b]) {
      h.manager.select(record.scope);
    }
    expect(b.selected).toBe(true);
    expect(a.selected).toBe(false);
    // B: finish B1; the B2 start OBSERVER is registered BEFORE the event
    // that advances the queue (B1's terminal).
    h.client.emit(delta("B", "B1", 1, "b1"));
    await h.client.finishAndWaitForStart("B", "B1", 2);
    expect(starts(h.client)).toContainEqual(["B", "B2"]);
    // FOREIGN-to-A interrupt: interrupting B's active turn records ONE
    // interrupt referencing B/B2 and never touches A's queue.
    await b.controller.interrupt();
    expect(h.client.interrupts).toEqual([["B", "B2"]]);
    expect(startsFor(h.client, "A")).toEqual(["A1"]);
    h.client.emit(terminal("B", "B2", 3));
    // C likewise: observer before C1's terminal, then C2's own terminal.
    h.client.emit(delta("C", "C1", 1, "c1"));
    await h.client.finishAndWaitForStart("C", "C1", 2);
    expect(starts(h.client)).toContainEqual(["C", "C2"]);
    h.client.emit(terminal("C", "C2", 3));
    await flush();
    expectStarts(h.client, "A/A1", "B/B1", "C/C1", "B/B2", "C/C2");
    // A's second turn NEVER started while blocked.
    expect(startsFor(h.client, "A")).toEqual(["A1"]);
    // FOREIGN resolution: B-scoped decision for A's approval id must NOT
    // clear A's pending interaction.
    h.client.emit({
      jsonrpc: "2.0",
      method: CORE_UI_METHODS.APPROVAL_DECIDED,
      params: {
        session_id: "B",
        approval_id: "ap-A1",
        decision: "approve",
      },
    });
    await flush();
    expect(a.interactions.getSnapshot().approval?.body).toBe("body-ap-A1");
    // GENUINELY stale: fold a live delta (seq 10 → cursor 11), then
    // re-emit seq 10 — its cursor (11) is not past the stored one, so it
    // must be dropped (no duplicate row).
    for (const text of ["a1", "dup"]) {
      h.client.emit(delta("A", "A1", 10, text));
      await flush();
      expect(rows(a)).toEqual([
        ["user:A1", "A1"],
        ["assistant:A1:default", "a1"],
      ]);
    }
    // Resolve A's OWN approval; A1 completes; A2 starts exactly once
    // (observer before A1's terminal).
    await a.interactions.respondApproval("approve", "turn");
    expect(h.client.responses).toEqual([decision("ap-A1")]);
    await h.client.finishAndWaitForStart("A", "A1", 11);
    h.client.emit(terminal("A", "A2", 12));
    await flush();
    expectStarts(h.client, "A/A1", "B/B1", "C/C1", "B/B2", "C/C2", "A/A2");
    // Exact OWNING timelines; no cross-session contamination.
    for (const [record, first, second, reply] of [
      [a, "A1", "A2", "a1"],
      [b, "B1", "B2", "b1"],
      [c, "C1", "C2", "c1"],
    ] as const) {
      expect(rows(record)).toEqual([
        [`user:${first}`, first],
        [`assistant:${first}:default`, reply],
        [`terminal:${first}`, ""],
        [`user:${second}`, second],
        [`terminal:${second}`, ""],
      ]);
    }
    expect(h.client.status).toBe("connected");
  });

  it("RECONNECT with a pending interaction: canonical hydrate restores the blocked approval; enqueue stays blocked until resolution", async ({
    onTestFinished,
  }) => {
    const h = harness();
    onTestFinished(() => h.manager.suspendRecords());
    const a = await open(h, "A");
    enqueue(a, "A1");
    const request = approvalRequested("A", "A1", "ap-re");
    h.client.emit(request);
    expect(a.interactions.getSnapshot().approval?.body).toBe("body-ap-re");
    h.manager.suspendRecords();
    // The REOPEN hydrate carries the pending approval + an active turn.
    h.client.hydratedFor = (id) =>
      hydrate(id, {
        cursor: { stream: id, seq: 5 },
        turns: [{ turn_id: "A1", thread_id: "A1", state: "active" }],
        pending_approvals: [request.params],
      });
    const reopened = await open(h, "A");
    expect(reopened).toBe(a);
    await flush();
    expect(reopened.interactions.getSnapshot().approval?.body).toBe(
      "body-ap-re",
    );
    // Queue ADMISSION may stay allowed while the interaction blocks; the
    // proof is NO start/drain until the owner terminal event.
    enqueue(reopened, "A2");
    await flush();
    expect(startsFor(h.client, "A")).toEqual(["A1"]);
    await reopened.interactions.respondApproval("approve", "turn");
    expect(h.client.responses).toEqual([decision("ap-re")]);
    await h.client.finishAndWaitForStart("A", "A1", 6);
    h.client.emit(terminal("A", "A2", 7));
    await flush();
    expectStarts(h.client, "A/A1", "A/A2");
    expect(h.client.status).toBe("connected");
  });
});

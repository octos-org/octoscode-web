import { describe, expect, it, vi } from "vitest";
import {
  SessionInteractionLedger,
  StaleInteractionGenerationError,
} from "./session-interaction-ledger.ts";

const endpoint = "ws://server.test/ui";
const cfg = { endpoint, sessionId: "s1" };

describe("SessionInteractionLedger", () => {
  it("resolve fails closed when the Session reconnected since observation", async () => {
    const send = vi.fn();
    const client = { respondApproval: send, respondUserQuestion: send };
    let generation = 5;
    const ledger = new SessionInteractionLedger({
      authorityFor: () => ({ generation, client, sessionId: "s1" }),
    });
    ledger.observe(
      cfg,
      {
        kind: "approval",
        generation: 5,
        turnId: "t1",
        requestId: "ap-5",
        title: "Allow?",
      },
      { background: false },
    );
    const record = ledger.current(cfg)!;
    generation = 6; // socket replaced
    await expect(
      ledger.resolve(record, { decision: "approve" }),
    ).rejects.toBeInstanceOf(StaleInteractionGenerationError);
    expect(send).not.toHaveBeenCalled(); // never write into a stale socket
  });
});

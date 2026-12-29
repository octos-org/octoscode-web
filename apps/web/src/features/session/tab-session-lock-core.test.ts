import { describe, expect, it, vi } from "vitest";
import {
  createTabLockController,
  tabLockName,
  type LockHandleLike,
  type TabLockState,
} from "./tab-session-lock-core.ts";

/**
 * Hand-rolled navigator.locks shim. Holds are tracked per name; the
 * stored resolve() simulates both voluntary release and a steal from
 * another tab (which resolves the holder's pending request).
 */
function installShim() {
  const holds = new Map<string, () => void>();
  const request = vi.fn(
    (
      name: string,
      options: { ifAvailable?: boolean; steal?: boolean },
      callback: (lock: LockHandleLike | null) => Promise<void> | void,
    ): Promise<unknown> => {
      if (options.steal) {
        holds.get(name)?.();
        holds.delete(name);
      } else if (holds.has(name)) {
        // ifAvailable and already held elsewhere.
        return Promise.resolve(callback(null));
      }
      return new Promise<void>((resolve) => {
        const handle: LockHandleLike = { name };
        // The real API invokes the callback immediately upon acquisition.
        const outcome = callback(handle);
        const releaseOnce = () => {
          if (!holds.has(name)) return;
          holds.delete(name);
          resolve();
        };
        holds.set(name, releaseOnce);
        if (outcome && typeof outcome.then === "function") {
          void outcome.then(releaseOnce, releaseOnce);
        } else {
          releaseOnce();
        }
      });
    },
  );
  return {
    request,
    holds,
    stealFrom: (name: string) => {
      holds.get(name)?.();
      holds.delete(name);
    },
    releaseVia: (name: string) => {
      holds.get(name)?.();
    },
  };
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("tab-session-lock-core", () => {
  it("releases a late grant without displacing the current session's lock", async () => {
    const grants: (() => void)[] = [];
    const states: TabLockState[] = [];
    const held = new Set<string>();
    const controller = createTabLockController(
      (state) => states.push(state),
      (name, _, callback) =>
        new Promise<void>((resolve) => {
          grants.push(() => {
            held.add(name);
            void Promise.resolve(callback({ name })).then(() => {
              held.delete(name);
              resolve();
            });
          });
        }),
    );
    controller.acquire("first", false);
    controller.dispose();
    controller.acquire("second", false);
    grants[1]!();
    grants[0]!();
    await flush();
    expect([...held]).toEqual([tabLockName("second")]);
    expect(states).toEqual([{ kind: "owner" }]);
    controller.dispose();
    await flush();
    expect(held.size).toBe(0);
  });

  it("becomes owner on a free lock, flips on steal, ignores stale release", async () => {
    const shim = installShim();
    const states: string[] = [];
    const controller = createTabLockController(
      (state) => states.push(state.kind),
      shim.request,
    );
    const key = "coding:local:other";

    controller.acquire(key, false);
    await flush();
    expect(states).toEqual(["owner"]);

    // Another tab steals → our hold resolves with generation current.
    shim.stealFrom(tabLockName(key));
    await flush();
    expect(states).toEqual(["owner", "held-elsewhere"]);

    // dispose() bumps the generation: the trailing release must not
    // push a second (stale) held-elsewhere state.
    controller.dispose();
    await flush();
    expect(states).toEqual(["owner", "held-elsewhere"]);
  });
});

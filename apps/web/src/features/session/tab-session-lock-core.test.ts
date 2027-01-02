import { describe, expect, it } from "vitest";
import {
  createTabLockController,
  tabLockName,
  type TabLockState,
} from "./tab-session-lock-core.ts";

import { deferred } from "../../test-fixtures/deferred.ts";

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
    const key = "coding:local:other";
    const states: string[] = [];
    // A voluntary release settles the callback. Stealing ends the request
    // while the old callback still holds the lock, just like navigator.locks.
    const stolen = deferred<void>();
    const controller = createTabLockController(
      (state) => states.push(state.kind),
      (name, _, granted) => {
        expect(name).toBe(tabLockName(key));
        return Promise.race([granted({ name }), stolen.promise]);
      },
    );

    controller.acquire(key, false);
    await flush();
    expect(states).toEqual(["owner"]);

    // Another tab steals → our hold resolves with generation current.
    stolen.resolve(undefined);
    await flush();
    expect(states).toEqual(["owner", "held-elsewhere"]);

    // dispose() bumps the generation: the trailing release must not
    // push a second (stale) held-elsewhere state.
    controller.dispose();
    await flush();
    expect(states).toEqual(["owner", "held-elsewhere"]);
  });
});

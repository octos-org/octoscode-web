import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createTabLockController,
  type TabLockState,
} from "./tab-session-lock-core.ts";

/**
 * React wrapper over the cross-tab session lock controller (#56, first
 * slice). State machine lives in tab-session-lock-core.ts (unit-tested
 * there); this hook only binds it to the component lifecycle.
 *
 * App.submit consults this state: while held-elsewhere, dispatch is
 * blocked until the banner's Take-over steals the lock back.
 */
export function useTabSessionLock(sessionKey: string | null) {
  // Optimistic: the common single-tab case shows no banner while the
  // availability check is in flight.
  const [state, setState] = useState<TabLockState>({ kind: "owner" });

  const controller = useMemo(
    () =>
      "locks" in navigator
        ? createTabLockController(setState, (name, options, callback) =>
            navigator.locks.request(name, options, callback),
          )
        : null,
    [],
  );

  useEffect(() => {
    if (controller === null) {
      setState({ kind: "unsupported" });
      return;
    }
    if (sessionKey === null) {
      setState({ kind: "unsupported" });
      return;
    }
    // A rapid unmount/remount (including StrictMode) can otherwise contend
    // with an acquisition from the same tab that has not been granted yet.
    let current = true;
    queueMicrotask(() => {
      if (current) controller.acquire(sessionKey, false);
    });
    return () => {
      current = false;
      controller.dispose();
    };
  }, [controller, sessionKey]);

  const takeOver = useCallback(() => {
    if (sessionKey !== null && controller !== null) {
      controller.acquire(sessionKey, true);
    }
  }, [controller, sessionKey]);

  return { state, takeOver };
}

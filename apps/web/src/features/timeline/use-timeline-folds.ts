import { useState } from "react";
import { browserStorage } from "../connection/preferences.ts";
import { initialFoldState, type FoldState } from "./folds.ts";

function readFolds(key: string): FoldState {
  try {
    const value: unknown = JSON.parse(
      browserStorage("sessionStorage").getItem(key) ?? "{}",
    );
    if (value && typeof value === "object" && !Array.isArray(value))
      return Object.fromEntries(
        Object.entries(value).filter(([, open]) => typeof open === "boolean"),
      );
  } catch {
    // A denied store or unreadable display preference uses the normal defaults.
  }
  return initialFoldState();
}

/** Remember disclosure choices for this tab and session, including reloads. */
export function useTimelineFolds(endpoint: string, sessionKey: string | null) {
  const key =
    "octoscode-web:timeline-folds:" + JSON.stringify([endpoint, sessionKey]);
  const [saved, setSaved] = useState(() => ({ key, folds: readFolds(key) }));
  let current = saved;
  if (key !== saved.key) {
    current = { key, folds: readFolds(key) };
    setSaved(current);
  }
  function save(folds: FoldState) {
    setSaved({ key, folds });
    if (sessionKey) {
      try {
        browserStorage("sessionStorage").setItem(key, JSON.stringify(folds));
      } catch {
        // The controls still work in memory when storage is unavailable.
      }
    }
  }
  return [current.folds, save] as const;
}

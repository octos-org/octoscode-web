import { useEffect, useRef, useState } from "react";
import type { InstalledSkill } from "@octos-org/octospace-client/skills";

export type SkillsLoad =
  | { status: "idle" | "loading" }
  | { status: "ready"; skills: InstalledSkill[] }
  | { status: "error" };

/** Loads the Profile's skills when a surface opens. */
export function useSkillsList(
  open: boolean,
  load: () => Promise<InstalledSkill[]>,
) {
  const [list, setList] = useState<SkillsLoad>({ status: "idle" });
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    if (!open) return;
    let current = true;
    setList({ status: "loading" });
    loadRef.current().then(
      (skills) => current && setList({ status: "ready", skills }),
      () => current && setList({ status: "error" }),
    );
    return () => {
      current = false;
    };
  }, [open]);
  return list;
}

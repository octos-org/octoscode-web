import type { ApprovalRequested } from "@octos-org/octoscode-client/protocol";
import type { TimelineEntry } from "./entry-model.ts";

interface TurnSteps {
  type: "steps";
  id: string;
  turnId: string;
  entries: TimelineEntry[];
  all: TimelineEntry[];
}

export type TimelineRenderItem =
  | { type: "entry"; entry: TimelineEntry; attention?: boolean }
  | { type: "summary"; entry: TimelineEntry; turnId: string }
  | TurnSteps;

export function renderItemId(item: TimelineRenderItem) {
  return item.type === "steps" ? item.id : item.entry.id;
}

export function endedTurnIds(entries: readonly TimelineEntry[]): Set<string> {
  const ended = new Set<string>();
  for (const entry of entries) {
    if (entry.kind === "system" && entry.id.startsWith("terminal:"))
      ended.add(entry.id.slice("terminal:".length));
  }
  return ended;
}

/** One disclosure per turn, even across assistant messages or a hydrate. */
export function timelineRenderItems(
  entries: readonly TimelineEntry[],
  chat: boolean,
  approval?: Pick<ApprovalRequested, "turnId" | "toolName"> | null,
): TimelineRenderItem[] {
  const items: TimelineRenderItem[] = [];
  const groups = new Map<string, TurnSteps>();
  const toolTurns = new Set(
    entries
      .filter((entry) => entry.kind === "tool")
      .map((entry) => entry.turnId),
  );
  for (const entry of entries) {
    const { turnId } = entry;
    // Approvals identify the turn and tool name, but not a call id. Keep all
    // matching in-flight calls readable; the actual decision stays on its card.
    const attention =
      entry.kind === "tool" &&
      (entry.status === "error" ||
        (entry.status === "running" &&
          approval?.turnId === turnId &&
          approval?.toolName === entry.title));
    if (
      turnId &&
      (entry.kind === "tool" ||
        (entry.kind === "reasoning" && (chat || toolTurns.has(turnId))))
    ) {
      let group = groups.get(turnId);
      if (!group) {
        group = {
          type: "steps",
          id: "steps:" + turnId,
          turnId,
          entries: [],
          all: [],
        };
        groups.set(turnId, group);
      }
      group.all.push(entry);
      if (!attention) {
        if (group.entries.length === 0) items.push(group);
        group.entries.push(entry);
        continue;
      }
    }
    if (entry.kind === "system" && entry.id.startsWith("terminal:")) {
      items.push({
        type: "summary",
        entry,
        turnId: entry.id.slice("terminal:".length),
      });
    } else {
      items.push({ type: "entry", entry, attention });
    }
  }
  return items;
}

/** Group keys also work before the turn has ended. */
export function stepGroupIds(entries: readonly TimelineEntry[]): string[] {
  return [
    ...new Set(
      entries.flatMap((entry) =>
        entry.turnId && entry.kind === "tool" ? ["steps:" + entry.turnId] : [],
      ),
    ),
  ];
}

export interface StepGroupSummary {
  steps: number;
  /** Failed steps the turn never recovered from. */
  failed: number;
  /** Failed steps a later call of the same tool succeeded at. */
  retried: number;
  seconds?: number | undefined;
}

export function summarizeSteps(
  entries: readonly TimelineEntry[],
  recovered: ReadonlySet<string> = new Set(),
): StepGroupSummary {
  const tools = entries.filter((entry) => entry.kind === "tool");
  const starts = entries.flatMap((entry) =>
    entry.startedAtMs === undefined ? [] : [entry.startedAtMs],
  );
  const ends = entries.flatMap((entry) =>
    entry.endedAtMs === undefined ? [] : [entry.endedAtMs],
  );
  const seconds =
    starts.length && ends.length
      ? Math.max(
          0,
          Math.round((Math.max(...ends) - Math.min(...starts)) / 1000),
        )
      : undefined;
  return {
    steps: tools.length,
    failed: tools.filter(
      (entry) => entry.status === "error" && !recovered.has(entry.id),
    ).length,
    retried: tools.filter(
      (entry) => entry.status === "error" && recovered.has(entry.id),
    ).length,
    seconds: seconds ? seconds : undefined,
  };
}

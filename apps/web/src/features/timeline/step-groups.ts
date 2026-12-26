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

export function terminalEntriesByTurn(entries: readonly TimelineEntry[]) {
  const terminals = new Map<string, TimelineEntry>();
  for (const entry of entries) {
    if (entry.kind === "system" && entry.id.startsWith("terminal:"))
      terminals.set(entry.id.slice("terminal:".length), entry);
  }
  return terminals;
}

/** Attach receipts after tool grouping and pagination. A receipt reconstructed
 * from lifecycle data must not displace a message or change the scroll anchor. */
export function withHydratedReceipts(
  items: readonly TimelineRenderItem[],
  terminals: ReadonlyMap<string, TimelineEntry>,
): TimelineRenderItem[] {
  const anchors = new Map<string, TimelineRenderItem>();
  const replies = new Map<string, TimelineRenderItem>();
  for (const item of items) {
    if (item.type === "summary") continue;
    const entry = item.type === "steps" ? item.entries.at(-1)! : item.entry;
    if (!entry.turnId) continue;
    if (entry.kind === "assistant" && entry.title !== "Background agent")
      replies.set(entry.turnId, item);
    if (entry.textTerminal === "completed" && !terminals.has(entry.turnId))
      anchors.set(entry.turnId, item);
  }
  // On reconnect the recorded terminal can precede the canonical reply, even
  // outside the visible window. Keep its outcome and show it below the reply.
  for (const [turnId, reply] of replies) {
    if (terminals.has(turnId) || anchors.has(turnId))
      anchors.set(turnId, reply);
  }

  return items.flatMap<TimelineRenderItem>((item) => {
    const turnId = item.type === "entry" ? item.entry.turnId : item.turnId;
    if (!turnId || !anchors.has(turnId)) return [item];
    if (item.type === "summary") return [];
    if (anchors.get(turnId) !== item) return [item];

    const entry = item.type === "steps" ? item.entries.at(-1)! : item.entry;
    const terminal =
      terminals.get(turnId) ??
      ({
        id: `terminal:${turnId}`,
        turnId,
        kind: "system",
        title: "Turn complete",
        latestTurnOutcome: "completed",
        body: "",
        status: "complete",
        ...(entry.turnStartedAtMs !== undefined
          ? { turnStartedAtMs: entry.turnStartedAtMs }
          : {}),
        ...(entry.turnEndedAtMs !== undefined
          ? { turnEndedAtMs: entry.turnEndedAtMs }
          : {}),
      } satisfies TimelineEntry);
    return [item, { type: "summary", entry: terminal, turnId }];
  });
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
    // matching in-flight calls pinned and readable; ordinary tool errors stay
    // inside the turn's collapsible stage so probe/retried failures never flood
    // the conversation with raw expanded terminal logs.
    const attention =
      entry.kind === "tool" &&
      entry.status === "running" &&
      approval?.turnId === turnId &&
      approval?.toolName === entry.title;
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

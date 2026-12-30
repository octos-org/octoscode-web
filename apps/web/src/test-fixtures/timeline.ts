import type {
  TimelineEntry,
  TimelineKind,
} from "../features/timeline/entry-model.ts";

/** Create a row for one turn, with the same ID prefixes as the notification fold. */
export function row(
  kind: TimelineKind,
  body: string,
  fields: Partial<TimelineEntry> = {},
): TimelineEntry {
  const turnId = fields.turnId ?? "t1";
  return {
    id: kind + ":" + turnId,
    turnId,
    kind,
    body,
    title: kind === "user" ? "You" : kind === "assistant" ? "Assistant" : "",
    status: "complete",
    ...fields,
  };
}

export function tool(
  title: string,
  args: Record<string, unknown> = {},
  fields: Partial<TimelineEntry> = {},
): TimelineEntry {
  return row("tool", "", {
    id: "tool:" + title,
    title,
    startedAtMs: 1000,
    ...(fields.status === "running" ? {} : { endedAtMs: 3000 }),
    toolArguments: JSON.stringify(args),
    ...fields,
  });
}

export function write(artifactPath: string): TimelineEntry {
  return tool(
    "write_file",
    { path: artifactPath },
    { id: "write:" + artifactPath, body: "ok", artifactPath },
  );
}

export function turnEnd(turnId: string, latestTurnOutcome: string, body = "") {
  return row("system", body, {
    id: "terminal:" + turnId,
    turnId,
    latestTurnOutcome,
    turnSettled: true,
    status: latestTurnOutcome === "failed" ? "error" : "complete",
  });
}

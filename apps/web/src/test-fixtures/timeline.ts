import { buildTurnStageModel } from "../features/timeline/live-stage.ts";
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

/** Stage data shared by research, terminal activity and Studio. */
export function stage(
  entries: TimelineEntry[],
  options: Partial<Parameters<typeof buildTurnStageModel>[0]> = {},
) {
  return buildTurnStageModel({
    entries,
    recovered: new Set(),
    turnEnded: false,
    hasAssistantProse: false,
    ...options,
  });
}

export const search = "mcp__web-tools__web_search";
export const fetchPage = "mcp__web-tools__web_fetch";

export function researchHits(length: number) {
  const urls = Array.from(
    { length },
    (_, i) => "https://example.org/forum?id=" + i,
  );
  const hits = [...urls, urls[0] + "&utm_source=search"].join("\n");
  const chunks = ["a", "b"]
    .map(
      (source, i) =>
        `[${i + 1}] Source: "paper.pdf" (source_id: ${source}, chunk_id: c${i + 1})\nText`,
    )
    .join("\n");
  const entries = [
    tool("web_search", {}, { body: hits }),
    tool("read_file", { path: "/repo/report.md" }),
    tool("edit_file", { path: "report.md" }),
    tool("notebook_retrieve", {}, { body: chunks }),
  ];

  return { entries, urls };
}
export function articleFetch() {
  const url = "https://www.news.cn/fortune/20261223/article.html";
  const query = "北京税务 公告送达";
  const paper = `[1] Source: "tax-notice.pdf" (source_id: src_1, chunk_id: c1, p. 6, lines 1-1)
北京市税务部门在官网发布《税务事项通知书》，公告期30日。

[2] Source: "tax-notice.pdf" (source_id: src_1, chunk_id: c2, p. 18, lines 1-1)
公告期满即视为送达。`;
  const hits = `Results for: ${query}

1. 税务部门公告提醒办理离岸信托个税申报-新华网
   ${url}
   新华社北京12月23日电，北京市税务部门发布《税务事项通知书》。

2. Unsafe scheme should be ignored
   javascript:alert(1)
   ignored`;
  const running = { status: "running" as const, startedAtMs: 4000 };
  const entries = [
    tool("notebook_retrieve", { query: "公告送达" }, { body: paper }),
    tool(search, { query }, { body: hits }),
    tool(fetchPage, { url }, running),
  ];

  return { entries, url };
}

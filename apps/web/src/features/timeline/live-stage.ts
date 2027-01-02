/**
 * Universal Live Execution Stage model.
 *
 * Projects any turn's raw tool calls and reasoning stream into a calm, bounded,
 * scannable choreography (never a raw terminal print-out). Works uniformly
 * across web research, NotebookLM source retrieval, coding, shell execution,
 * Office generation, and multi-role MCP workflows.
 *
 * Imported only from the lazy Timeline chunk so initial bundle size stays +0 B.
 */
import type { TimelineEntry } from "./entry-model.ts";
import { toolTargetFull } from "./folds.ts";
import { isCommandTool, normalizeToolName } from "./tool-presentation.ts";
import { isInternalScratchPath } from "./artifact-tools.ts";
import { outputFileKey } from "./session-file-read.ts";

export type StageArchetype =
  | "retrieve"
  | "search"
  | "read"
  | "build"
  | "orchestrate"
  | "synthesize"
  | "generic";

export type StageEntityKind = "web" | "source" | "file";
export type StageEntityState = "discovered" | "reading" | "verified";

export interface StageEntity {
  readonly id: string;
  readonly kind: StageEntityKind;
  readonly label: string;
  readonly title: string;
  readonly url?: string | undefined;
  readonly snippet?: string | undefined;
  readonly pages?: readonly number[] | undefined;
  readonly state: StageEntityState;
  readonly entryId: string;
}

export interface StageMetric {
  readonly key: string;
  readonly params?: Readonly<Record<string, string | number>> | undefined;
}

export interface StageStepItem {
  readonly id: string;
  readonly archetype: StageArchetype;
  readonly status: TimelineEntry["status"];
  readonly rawToolName: string;
  readonly verbKey: string;
  readonly target: string;
  readonly metric?: StageMetric | undefined;
  readonly detail?: string | undefined;
  readonly durationSec?: number | undefined;
  readonly retried: boolean;
}

export interface StageHeadline {
  readonly key: string;
  readonly params?: Readonly<Record<string, string | number>> | undefined;
}

export interface TurnStageModel {
  readonly isLive: boolean;
  readonly hasAssistantProse: boolean;
  readonly activeArchetype: StageArchetype;
  readonly runningCount: number;
  readonly completedCount: number;
  readonly totalToolCount: number;
  readonly failedCount: number;
  readonly retriedCount: number;
  readonly elapsedSeconds: number | undefined;
  readonly startedAtMs: number | undefined;
  readonly visibleSteps: readonly StageStepItem[];
  readonly hiddenOlderCount: number;
  readonly entities: readonly StageEntity[];
  readonly webEntityCount: number;
  readonly sourceEntityCount: number;
  readonly fileEntityCount: number;
  readonly report?: { collected: number; cited: number } | undefined;
  readonly thoughtWhisper: string | null;
  readonly headline: StageHeadline;
}

const MAX_VISIBLE_STEPS = 4;

const RETRIEVE_RE =
  /^(notebook_retrieve|grep|glob|find_files?|search_files?|memory_search|ripgrep)$/i;
const SEARCH_RE =
  /^(web_search|deep_search|search_web|agent_reach|search|google_search|brave_search)$/i;
const READ_RE =
  /^(web_fetch|deep_crawl|browser_open|read_url|fetch_url|read_file|view_file|cat|list_dir|ls|stat|tree)$/i;
const BUILD_RE =
  /^(write_file|edit_file|apply_patch|send_file|create_file|delete_file|mkdir|move_file)$/i;
const ORCHESTRATE_RE =
  /^(workflow_run|workflow_driver|invoke_subagent|subagent|spawn_agent|delegate)$/i;

export function classifyArchetype(rawToolName: string): StageArchetype {
  const name = normalizeToolName(rawToolName);
  if (RETRIEVE_RE.test(name)) return "retrieve";
  if (SEARCH_RE.test(name)) return "search";
  if (READ_RE.test(name)) return "read";
  if (BUILD_RE.test(name) || isCommandTool(name)) return "build";
  if (ORCHESTRATE_RE.test(name)) return "orchestrate";
  if (/\b(search|lookup|query)\b/i.test(name.replace(/[_-]+/g, " "))) {
    return "search";
  }
  if (
    /\b(fetch|crawl|browse|read|open|view)\b/i.test(name.replace(/[_-]+/g, " "))
  ) {
    return "read";
  }
  if (
    /\b(write|edit|patch|exec|shell|bash|run|build|generate|render)\b/i.test(
      name.replace(/[_-]+/g, " "),
    )
  ) {
    return "build";
  }
  if (
    /\b(workflow|agent|delegate|orchestrat)\b/i.test(
      name.replace(/[_-]+/g, " "),
    )
  ) {
    return "orchestrate";
  }
  return "generic";
}

function parseArgsObject(
  raw: string | undefined,
): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

function readStringField(
  obj: Record<string, unknown> | null,
  keys: readonly string[],
): string {
  if (!obj) return "";
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim().split("\n")[0] ?? "";
    }
  }
  return "";
}

function truncateText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

function safeHttpUrl(raw: string): { url: string; domain: string } | null {
  const cleaned = raw.trim().replace(/[),.;\]>]+$/, "");
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const domain = parsed.hostname.replace(/^www\./i, "");
    if (!domain) return null;
    return { url: parsed.toString(), domain };
  } catch {
    return null;
  }
}

function basenameOf(path: string): string {
  const clean = path.replace(/\\/g, "/").replace(/\/+$/, "");
  const idx = clean.lastIndexOf("/");
  return idx >= 0 ? clean.slice(idx + 1) : clean;
}

function canonicalWebKey(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "");
    // Queries can identify distinct sources (e.g. OpenReview forum IDs).
    const query = new URLSearchParams();
    for (const [key, value] of parsed.searchParams) {
      if (!/^(utm_.*|gclid|fbclid)$/i.test(key)) query.append(key, value);
    }
    query.sort();
    return `web:${host}${path}${query.size ? "?" + query : ""}`;
  } catch {
    return `web:${url.toLowerCase()}`;
  }
}

interface MutableEntity {
  id: string;
  kind: StageEntityKind;
  label: string;
  title: string;
  url?: string | undefined;
  snippet?: string | undefined;
  pages?: Set<number> | undefined;
  state: StageEntityState;
  entryId: string;
}

const STATE_RANK: Record<StageEntityState, number> = {
  discovered: 0,
  reading: 1,
  verified: 2,
};

function mergeEntity(
  map: Map<string, MutableEntity>,
  incoming: {
    id: string;
    kind: StageEntityKind;
    label: string;
    title: string;
    url?: string | undefined;
    snippet?: string | undefined;
    pages?: readonly number[] | undefined;
    state: StageEntityState;
    entryId: string;
  },
): void {
  const existing = map.get(incoming.id);
  if (!existing) {
    map.set(incoming.id, {
      ...incoming,
      pages: incoming.pages ? new Set(incoming.pages) : undefined,
    });
    return;
  }
  if (STATE_RANK[incoming.state] >= STATE_RANK[existing.state]) {
    existing.state = incoming.state;
    existing.entryId = incoming.entryId;
  }
  if (incoming.title && incoming.title.length > existing.title.length) {
    existing.title = incoming.title;
  }
  if (
    incoming.snippet &&
    (!existing.snippet || isBoilerplateSnippet(existing.snippet))
  ) {
    existing.snippet = incoming.snippet;
  }
  if (incoming.url && !existing.url) {
    existing.url = incoming.url;
  }
  if (incoming.pages?.length) {
    existing.pages ??= new Set();
    for (const p of incoming.pages) existing.pages.add(p);
  }
}

interface ParsedWebHit {
  title: string;
  url: string;
  domain: string;
  snippet?: string | undefined;
}

function parseWebSearchHits(body: string): ParsedWebHit[] {
  if (!body.trim()) return [];
  const hits: ParsedWebHit[] = [];
  const seen = new Set<string>();
  const lines = body.split("\n");

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]?.trim() ?? "";
    // Format 1: numbered result block (`1. Title\n   https://...\n   snippet`)
    const numbered = /^\d+\.\s+(.+)$/.exec(line);
    if (numbered) {
      const title = numbered[1]!.replace(/^[-–—\s]+/, "").trim();
      const nextUrlLine = lines[i + 1]?.trim() ?? "";
      const parsed = safeHttpUrl(nextUrlLine);
      if (parsed && !seen.has(parsed.url)) {
        seen.add(parsed.url);
        const snippetLine = lines[i + 2]?.trim() ?? "";
        const snippet =
          snippetLine &&
          !/^\d+\.\s+/.test(snippetLine) &&
          !/^https?:\/\//i.test(snippetLine)
            ? truncateText(snippetLine, 180)
            : undefined;
        hits.push({
          title: truncateText(title, 120),
          url: parsed.url,
          domain: parsed.domain,
          snippet,
        });
        i += 1;
        continue;
      }
    }

    // Format 2: Markdown link `[Title](https://...)`
    for (const match of line.matchAll(
      /\[([^\]]{2,140})\]\((https?:\/\/[^\s)]+)\)/g,
    )) {
      const parsed = safeHttpUrl(match[2]!);
      if (parsed && !seen.has(parsed.url)) {
        seen.add(parsed.url);
        hits.push({
          title: truncateText(match[1]!, 120),
          url: parsed.url,
          domain: parsed.domain,
        });
      }
    }
  }

  // Format 3: Fallback bare URLs if structured lines weren't found
  if (hits.length === 0) {
    for (const match of body.matchAll(/https?:\/\/[^\s<>"'`)\]]+/g)) {
      const parsed = safeHttpUrl(match[0]);
      if (parsed && !seen.has(parsed.url)) {
        seen.add(parsed.url);
        hits.push({
          title: parsed.domain,
          url: parsed.url,
          domain: parsed.domain,
        });
      }
    }
  }

  return hits;
}

interface ParsedNotebookHit {
  sourceId: string;
  sourceTitle: string;
  page?: number | undefined;
  snippet?: string | undefined;
}

function isBoilerplateSnippet(text: string): boolean {
  return (
    /^\d{1,2}\/\d{1,2}\/\d{2,4},.*Page \d+ of \d+/i.test(text) ||
    /^https?:\/\/\S+$/i.test(text)
  );
}

function parseNotebookRetrieveHits(body: string): ParsedNotebookHit[] {
  if (!body.trim()) return [];
  const hits: ParsedNotebookHit[] = [];
  const blockRe =
    /\[\d+\]\s+Source:\s*"([^"]+)"\s*\(([^)]+)\)\s*\n([^\n]*(?:\n(?!\[\d+\]\s+Source:)[^\n]*){0,3})/g;
  for (const match of body.matchAll(blockRe)) {
    const sourceTitle = match[1]?.trim() ?? "";
    const meta = match[2] ?? "";
    const textBlock = match[3] ?? "";
    if (!sourceTitle) continue;
    const pageMatch = /\bp\.\s*(\d+)\b/.exec(meta);
    const page = pageMatch ? Number(pageMatch[1]) : undefined;
    const cleanedLines = textBlock
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !isBoilerplateSnippet(l));
    const snippet = cleanedLines.length
      ? truncateText(cleanedLines.join(" "), 180)
      : undefined;
    const sourceId = /\bsource_id:\s*([^,\s)]+)/.exec(meta)?.[1] ?? sourceTitle;
    hits.push({ sourceId, sourceTitle, page, snippet });
  }
  return hits;
}

function parseWebFetchMeta(
  body: string,
  argUrl: string,
): {
  url: string;
  domain: string;
  title: string;
  snippet?: string | undefined;
} | null {
  const urlMatch = /^URL:\s*(https?:\/\/\S+)/m.exec(body);
  const resolved = safeHttpUrl(urlMatch?.[1] ?? argUrl);
  if (!resolved) return null;
  const titleMatch = /^Title:\s*(.+)$/m.exec(body);
  const title = titleMatch?.[1]?.trim()
    ? truncateText(titleMatch[1].trim(), 120)
    : resolved.domain;
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(
      (p) =>
        p.length > 24 &&
        !/^(URL|Title|Published|Author|Source|Status):/i.test(p),
    );
  const snippet = paragraphs[0] ? truncateText(paragraphs[0], 200) : undefined;
  return { url: resolved.url, domain: resolved.domain, title, snippet };
}

function verbKeyFor(archetype: StageArchetype, normalizedName: string): string {
  switch (archetype) {
    case "retrieve":
      return normalizedName === "notebook_retrieve"
        ? "Retrieving"
        : "Searching";
    case "search":
      return "Searching";
    case "read":
      return normalizedName === "read_file" ? "Reading file" : "Reading";
    case "build":
      if (isCommandTool(normalizedName)) return "Running";
      if (normalizedName === "send_file") return "Delivering";
      return normalizedName === "write_file" ? "Writing" : "Editing";
    case "orchestrate":
      return "Workflow";
    case "synthesize":
      return "Synthesizing";
    default:
      return "Tool";
  }
}

function humanizeFallbackTool(rawToolName: string): string {
  return (
    normalizeToolName(rawToolName).replace(/[_-]+/g, " ").trim() || rawToolName
  );
}

/**
 * Extract one calm, human-readable thought headline or completed sentence from
 * the tail of a streaming reasoning block. Never returns partial half-words or
 * raw JSON/code fragments.
 */
export function extractThoughtWhisper(body: string): string | null {
  const trimmed = body.trim();
  if (trimmed.length < 14) return null;
  const tail = trimmed.length > 1400 ? trimmed.slice(-1400) : trimmed;

  // Strip fenced code blocks so we never echo code into the whisper line.
  const prose = tail.replace(/```[\s\S]*?(?:```|$)/g, "\n").trim();
  if (!prose) return null;

  const lines = prose
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^[{[][\s"'\w:,-]*$/.test(l));

  // 1. Prefer a recent clean markdown heading or bold section title near the tail.
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 8); i -= 1) {
    const line = lines[i]!;
    const heading =
      /^#{1,4}\s+(.{4,120})$/.exec(line) ??
      /^\*\*([^*]{4,100})\*\*[:：]?$/.exec(line);
    if (heading?.[1]) {
      const clean = cleanWhisperText(heading[1]);
      if (clean.length >= 6) return truncateText(clean, 110);
    }
  }

  // 2. Otherwise pick the latest completed sentence (ending in sentence punctuation)
  //    so mid-stream tokens don't jitter letter-by-letter.
  const sentences = prose
    .replace(/\n+/g, " ")
    .match(/[^。！？.!?\n]{10,220}[。！？.!?]/g);
  if (sentences && sentences.length > 0) {
    for (let i = sentences.length - 1; i >= 0; i -= 1) {
      const clean = cleanWhisperText(sentences[i]!);
      if (clean.length >= 10) return truncateText(clean, 118);
    }
  }

  // 3. Fallback: latest non-trivial completed line (skipping the last partial line if multi-line).
  const candidate =
    lines.length >= 2 ? lines[lines.length - 2]! : lines[lines.length - 1]!;
  const clean = cleanWhisperText(candidate);
  return clean.length >= 10 ? truncateText(clean, 118) : null;
}

function cleanWhisperText(text: string): string {
  return text
    .replace(/^[-*•\d.)\s]+/, "")
    .replace(/[*_`#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildHeadline(input: {
  isLive: boolean;
  running: readonly StageStepItem[];
  latestReasoningRunning: boolean;
  totalToolCount: number;
}): StageHeadline {
  const { isLive, running, latestReasoningRunning, totalToolCount } = input;
  if (!isLive) {
    return totalToolCount === 1
      ? { key: "Ran 1 step" }
      : { key: "Ran {count} steps", params: { count: totalToolCount } };
  }

  if (running.length === 1) {
    const step = running[0]!;
    const target = truncateText(step.target, 36);
    switch (step.archetype) {
      case "search":
        return target
          ? { key: "Searching for {target}", params: { target } }
          : { key: "Searching the web" };
      case "retrieve":
        return target
          ? { key: "Retrieving {target}", params: { target } }
          : { key: "Retrieving from sources" };
      case "read":
        return target
          ? { key: "Reading {target}", params: { target } }
          : { key: "Reading source" };
      case "build":
        return target
          ? { key: "Working on {target}", params: { target } }
          : { key: "Running step" };
      case "orchestrate":
        return target
          ? { key: "Running workflow {target}", params: { target } }
          : { key: "Running workflow" };
      default:
        return target
          ? { key: "Running {target}", params: { target } }
          : { key: "Working…" };
    }
  }

  if (running.length > 1) {
    const archetypes = new Set(running.map((s) => s.archetype));
    const count = running.length;
    if (archetypes.size === 1) {
      const only = running[0]!.archetype;
      if (only === "search")
        return { key: "Searching across {count} queries", params: { count } };
      if (only === "read")
        return {
          key: "Reading {count} sources in parallel",
          params: { count },
        };
      if (only === "retrieve")
        return { key: "Retrieving from {count} queries", params: { count } };
      if (only === "build")
        return { key: "Running {count} actions", params: { count } };
    }
    return { key: "Running {count} steps in parallel", params: { count } };
  }

  return latestReasoningRunning
    ? { key: "Thinking…" }
    : { key: "Waiting for the model’s response" };
}

function reportCounts(body: string): TurnStageModel["report"] {
  // A bounded preview may end inside the report or the worker log. Both
  // come after the counts, so keep the complete metadata in that case.
  const summary = parseArgsObject(
    body
      .replace(/,\s*"worker_turns"\s*:\s*\[[\s\S]*$/, "}")
      .replace(/,\s*"synthesis"\s*:\s*\{[\s\S]*$/, "}}"),
  );
  const result = summary?.finalize;
  if (
    !result ||
    typeof result !== "object" ||
    !("sources" in result) ||
    !("cited_count" in result)
  )
    return;
  const { sources: collected, cited_count: cited } = result;
  if (
    typeof collected === "number" &&
    Number.isSafeInteger(collected) &&
    typeof cited === "number" &&
    Number.isSafeInteger(cited) &&
    cited >= 0 &&
    collected >= cited
  ) {
    return { collected, cited };
  }
}

export function buildTurnStageModel(input: {
  entries: readonly TimelineEntry[];
  recovered: ReadonlySet<string>;
  turnEnded: boolean;
  hasAssistantProse: boolean;
  nowMs?: number | undefined;
  workspaceRoot?: string | undefined;
}): TurnStageModel {
  const {
    entries,
    recovered,
    turnEnded,
    hasAssistantProse,
    nowMs,
    workspaceRoot = "",
  } = input;
  const entityMap = new Map<string, MutableEntity>();
  let report: TurnStageModel["report"];
  const steps: StageStepItem[] = [];
  let latestReasoning: TimelineEntry | null = null;
  let earliestStart: number | undefined;
  let latestEnd: number | undefined;

  for (const entry of entries) {
    if (entry.startedAtMs !== undefined) {
      earliestStart =
        earliestStart === undefined
          ? entry.startedAtMs
          : Math.min(earliestStart, entry.startedAtMs);
    }
    if (entry.endedAtMs !== undefined) {
      latestEnd =
        latestEnd === undefined
          ? entry.endedAtMs
          : Math.max(latestEnd, entry.endedAtMs);
    }

    if (entry.kind === "reasoning") {
      latestReasoning = entry;
      continue;
    }
    if (entry.kind !== "tool") continue;

    const normalizedName = normalizeToolName(entry.title);
    const archetype = classifyArchetype(entry.title);
    const argsObj = parseArgsObject(entry.toolArguments);
    const rawBody = entry.body ?? "";
    const retried = entry.status === "error" && recovered.has(entry.id);
    const durationSec =
      entry.startedAtMs !== undefined && entry.endedAtMs !== undefined
        ? Math.max(0, Math.round((entry.endedAtMs - entry.startedAtMs) / 1000))
        : undefined;

    let target = "";
    let metric: StageMetric | undefined;
    let detail: string | undefined;

    if (archetype === "search") {
      target =
        readStringField(argsObj, ["query", "q", "topic", "keyword"]) ||
        toolTargetFull(entry.toolArguments ?? "");
      if (entry.status === "complete" && rawBody.trim()) {
        const hits = parseWebSearchHits(rawBody);
        if (hits.length > 0) {
          metric =
            hits.length === 1
              ? { key: "1 result" }
              : { key: "{count} results", params: { count: hits.length } };
          const domains = [...new Set(hits.map((h) => h.domain))];
          detail =
            domains.length > 3
              ? `${domains.slice(0, 3).join(" · ")} +${domains.length - 3}`
              : domains.join(" · ");
          for (const hit of hits) {
            mergeEntity(entityMap, {
              id: canonicalWebKey(hit.url),
              kind: "web",
              label: hit.domain,
              title: hit.title,
              url: hit.url,
              snippet: hit.snippet,
              state: "discovered",
              entryId: entry.id,
            });
          }
        }
      }
    } else if (archetype === "read") {
      const argUrl = readStringField(argsObj, ["url", "uri", "link"]);
      const argPath =
        readStringField(argsObj, ["path", "file_path", "filepath", "file"]) ||
        entry.artifactPath ||
        "";
      if (argUrl || /^URL:\s*https?:\/\//m.test(rawBody)) {
        const parsed = parseWebFetchMeta(rawBody, argUrl);
        if (parsed) {
          target =
            parsed.title !== parsed.domain ? parsed.title : parsed.domain;
          detail = parsed.domain;
          mergeEntity(entityMap, {
            id: canonicalWebKey(parsed.url),
            kind: "web",
            label: parsed.domain,
            title: parsed.title,
            url: parsed.url,
            snippet: parsed.snippet,
            state:
              entry.status === "running"
                ? "reading"
                : entry.status === "complete"
                  ? "verified"
                  : "discovered",
            entryId: entry.id,
          });
        } else {
          target = argUrl;
        }
      } else if (argPath) {
        const base = basenameOf(argPath);
        target = base || argPath;
        if (entry.status !== "running" && rawBody.trim()) {
          const lineCount = rawBody.split("\n").length;
          if (lineCount > 1) {
            metric = { key: "{count} lines", params: { count: lineCount } };
          }
        }
        if (!isInternalScratchPath(argPath, workspaceRoot)) {
          mergeEntity(entityMap, {
            id: `file:${outputFileKey(argPath, workspaceRoot)}`,
            kind: "file",
            label: base || argPath,
            title: argPath,
            snippet: rawBody.trim() ? truncateText(rawBody, 180) : undefined,
            state: entry.status === "running" ? "reading" : "verified",
            entryId: entry.id,
          });
        }
      } else {
        target = toolTargetFull(entry.toolArguments ?? "");
      }
    } else if (archetype === "retrieve") {
      target =
        readStringField(argsObj, ["query", "pattern", "path", "glob"]) ||
        toolTargetFull(entry.toolArguments ?? "");
      if (
        normalizedName === "notebook_retrieve" &&
        entry.status !== "running"
      ) {
        const hits = parseNotebookRetrieveHits(rawBody);
        if (hits.length > 0) {
          metric =
            hits.length === 1
              ? { key: "1 passage" }
              : { key: "{count} passages", params: { count: hits.length } };
          const titles = [...new Set(hits.map((h) => h.sourceTitle))];
          detail = truncateText(titles[0] ?? "", 44);
          for (const hit of hits) {
            mergeEntity(entityMap, {
              id: `source:${hit.sourceId}`,
              kind: "source",
              label: truncateText(hit.sourceTitle, 24),
              title: hit.sourceTitle,
              pages: hit.page !== undefined ? [hit.page] : undefined,
              snippet: hit.snippet,
              state: "verified",
              entryId: entry.id,
            });
          }
        }
      } else if (entry.status !== "running" && rawBody.trim()) {
        const lines = rawBody.split("\n").filter((l) => l.trim().length > 0);
        if (lines.length > 0) {
          metric =
            lines.length === 1
              ? { key: "1 match" }
              : { key: "{count} matches", params: { count: lines.length } };
        }
      }
    } else if (archetype === "build") {
      const argPath =
        readStringField(argsObj, ["path", "file_path", "filepath", "file"]) ||
        entry.artifactPath ||
        entry.deliveredPath ||
        "";
      if (argPath && !isCommandTool(normalizedName)) {
        const base = basenameOf(argPath);
        target = base || argPath;
        if (entry.status === "complete") {
          metric =
            normalizedName === "send_file"
              ? { key: "Delivered" }
              : { key: "Updated" };
        }
        if (!isInternalScratchPath(argPath, workspaceRoot)) {
          mergeEntity(entityMap, {
            id: `file:${outputFileKey(argPath, workspaceRoot)}`,
            kind: "file",
            label: base || argPath,
            title: argPath,
            state: entry.status === "running" ? "reading" : "verified",
            entryId: entry.id,
          });
        }
      } else {
        target =
          readStringField(argsObj, ["cmd", "command"]) ||
          toolTargetFull(entry.toolArguments ?? "");
        const exitMatch = /^Exit:\s*(\d+)/m.exec(rawBody);
        if (exitMatch) {
          const code = Number(exitMatch[1]);
          metric = { key: "Exit {code}", params: { code } };
        }
      }
    } else if (archetype === "orchestrate") {
      const workflow = readStringField(argsObj, ["workflow", "name", "role"]);
      if (normalizedName === "workflow_run" && entry.status === "complete") {
        const counts = reportCounts(rawBody);
        if (counts) report = counts;
      }
      const nestedInput =
        argsObj?.input &&
        typeof argsObj.input === "object" &&
        !Array.isArray(argsObj.input)
          ? (argsObj.input as Record<string, unknown>)
          : null;
      const topic = readStringField(nestedInput ?? argsObj, [
        "topic",
        "query",
        "goal",
        "title",
        "prompt",
      ]);
      target =
        workflow && topic
          ? `${workflow} · ${topic}`
          : workflow || topic || humanizeFallbackTool(entry.title);
      if (entry.status === "running" && rawBody.trim()) {
        const lastLine = rawBody
          .trim()
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .at(-1);
        if (lastLine) {
          detail = truncateText(lastLine, 56);
        }
      }
    } else {
      target =
        toolTargetFull(entry.toolArguments ?? "") ||
        humanizeFallbackTool(entry.title);
    }

    steps.push({
      id: entry.id,
      archetype,
      status: entry.status,
      rawToolName: entry.title,
      verbKey: verbKeyFor(archetype, normalizedName),
      target: truncateText(target || humanizeFallbackTool(entry.title), 54),
      metric,
      detail,
      durationSec,
      retried,
    });
  }

  const running = steps.filter((s) => s.status === "running");
  const completed = steps.filter((s) => s.status !== "running");
  const failedCount = steps.filter(
    (s) => s.status === "error" && !s.retried,
  ).length;
  const retriedCount = steps.filter((s) => s.retried).length;
  const latestReasoningRunning = latestReasoning?.status === "running";
  const isLive =
    !turnEnded &&
    (running.length > 0 || latestReasoningRunning || !hasAssistantProse);

  // Sliding window: keep active in-flight calls upfront + fill remaining slots
  // up to MAX_VISIBLE_STEPS with the most recent completed actions so the stage
  // feels alive without ever turning into an unbounded log print-out.
  const visibleRunning = running.slice(-MAX_VISIBLE_STEPS);
  const completedSlots = Math.max(0, MAX_VISIBLE_STEPS - visibleRunning.length);
  const visibleCompleted =
    completedSlots > 0 ? completed.slice(-completedSlots) : [];
  const visibleSteps = [...visibleCompleted, ...visibleRunning];
  const hiddenOlderCount = Math.max(0, steps.length - visibleSteps.length);

  // Finalize deduplicated entities: reading & verified first so the most
  // authoritative read sources always sit at the front of the shelf.
  const entities: StageEntity[] = [...entityMap.values()]
    .sort((a, b) => STATE_RANK[b.state] - STATE_RANK[a.state])
    .map((item) => {
      const sortedPages = item.pages
        ? [...item.pages].sort((x, y) => x - y)
        : undefined;
      const pageSuffix =
        sortedPages && sortedPages.length > 0
          ? ` · p.${sortedPages.slice(0, 3).join(",")}${sortedPages.length > 3 ? "…" : ""}`
          : "";
      return {
        id: item.id,
        kind: item.kind,
        label: `${item.label}${pageSuffix}`,
        title: item.title,
        url: item.url,
        snippet: item.snippet,
        pages: sortedPages,
        state: item.state,
        entryId: item.entryId,
      };
    });

  const webEntityCount = entities.filter((e) => e.kind === "web").length;
  const sourceEntityCount = entities.filter((e) => e.kind === "source").length;
  const fileEntityCount = entities.filter((e) => e.kind === "file").length;

  const activeArchetype: StageArchetype =
    running.at(-1)?.archetype ??
    (latestReasoningRunning
      ? "synthesize"
      : (steps.at(-1)?.archetype ?? "synthesize"));

  const thoughtWhisper = latestReasoning?.body
    ? extractThoughtWhisper(latestReasoning.body)
    : null;

  const endClock = isLive ? (nowMs ?? latestEnd) : latestEnd;
  const elapsedSeconds =
    earliestStart !== undefined && endClock !== undefined
      ? Math.max(0, Math.round((endClock - earliestStart) / 1000))
      : undefined;

  const headline = buildHeadline({
    isLive,
    running,
    latestReasoningRunning,
    totalToolCount: steps.length,
  });

  return {
    isLive,
    hasAssistantProse,
    activeArchetype,
    runningCount: running.length,
    completedCount: completed.length,
    totalToolCount: steps.length,
    failedCount,
    retriedCount,
    elapsedSeconds,
    startedAtMs: earliestStart,
    visibleSteps,
    hiddenOlderCount,
    entities,
    webEntityCount,
    sourceEntityCount,
    fileEntityCount,
    report,
    thoughtWhisper,
    headline,
  };
}

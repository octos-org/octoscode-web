import { isCommandTool } from "./tool-presentation.ts";
import { isInternalScratchPath } from "./artifact-tools.ts";
import { turnSeconds } from "./turn-receipt-source.ts";
import type { TimelineEntry, TimelineTurnUsage } from "./entry-model.ts";
import { toolTargetFull } from "./folds.ts";
import { outputFileKey } from "./session-file-read.ts";

export interface KvCacheBadgeStats {
  cachedTokens: number;
  hitPercent: number | null;
  compactTokens: string;
  boundaryId?: string;
  anchorCount?: number;
  tokPerS?: number;
}

export function formatCompactTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}K`;
  return String(tokens);
}

export function kvCacheBadgeStats(
  usage: TimelineTurnUsage | undefined,
): KvCacheBadgeStats | null {
  if (!usage) return null;
  const cachedTokens = Math.max(
    usage.cacheRead ?? 0,
    usage.semanticRestoredTokens ?? 0,
  );
  if (cachedTokens <= 0) return null;
  // octos-llm reports `input` as uncached prompt tokens and `cacheRead` as cached tokens.
  const totalPrompt = usage.input + (usage.cacheRead ?? cachedTokens);
  const hitPercent =
    totalPrompt > 0
      ? Math.min(100, Math.round((cachedTokens / totalPrompt) * 100))
      : null;
  return {
    cachedTokens,
    hitPercent,
    compactTokens: formatCompactTokens(cachedTokens),
    ...(usage.semanticBoundaryId
      ? { boundaryId: usage.semanticBoundaryId }
      : {}),
    ...(usage.semanticAnchorCount !== undefined
      ? { anchorCount: usage.semanticAnchorCount }
      : {}),
    ...(usage.tokPerS !== undefined ? { tokPerS: usage.tokPerS } : {}),
  };
}

export interface TurnSummaryData {
  seconds?: number | undefined;
  changedFiles: string[];
  /** Files Core counted as changed by a command without naming them. */
  unlistedChanges: number;
  /** A tool that can change files ran, so the count is only a floor. */
  changesUnknown: boolean;
  outputFiles: string[];
  /** Failed steps the turn never recovered from. */
  failedSteps: number;
  /** Failed steps a later call of the same tool in the turn succeeded at. */
  retriedSteps: number;
  usage?: TimelineTurnUsage | undefined;
}

const FILE_PATH_KEYS = ["path", "file_path", "filepath", "filePath", "file"];
const FILE_TOOLS = new Set([
  "write_file",
  "edit_file",
  "diff_edit",
  "apply_patch",
]);
/** Tools that cannot change the workspace; any other tool might have. */
const READ_ONLY_TOOLS = new Set([
  "ask_user_question",
  "check_background_tasks",
  "check_workspace_contract",
  "code_structure",
  "discover_tools",
  "glob",
  "grep",
  "list_dir",
  "memory_load",
  "memory_search",
  "message",
  "monitor_list",
  "peer_list",
  "read_file",
  "read_task_output",
  "recall",
  "recall_memory",
  "search",
  "send_app_card",
  "send_file",
  "tool_search",
  "tool_suggest",
  "view_image",
  "view_video",
  "wait_agent",
  "web_fetch",
  "web_search",
  "workspace_diff",
  "workspace_log",
  "workspace_show",
]);

/**
 * Core appends what a command changed to its output: `files_changed: 1`, then
 * the paths, indented. It compares `git status` lines before and after, so it
 * misses a file that was already dirty and any file that became clean or was
 * deleted while untracked. The count is a floor, and its zero proves nothing.
 * Outside a git project, or past a long output's cut, there is no receipt.
 */
function commandReceipt(
  output: string,
): { count: number; paths: string[] } | null {
  const last = [
    ...output.matchAll(/^files_changed: (\d+)((?:\n {2}.*)*)/gm),
  ].at(-1);
  if (!last) return null;
  const paths = last[2]!
    .split("\n")
    .map((line) => line.trim())
    // A path cut off by the preview names nothing; it stays in the count.
    .filter((line) => line && !/^\(\+\d+ more|(\.\.\.|…)$/.test(line));
  return { count: Number(last[1]), paths };
}

export function summarizeTurn(
  entries: readonly TimelineEntry[],
  turnId: string,
  workspaceRoot = "",
  changes?: ReadonlyMap<string, string | null>,
  terminal = entries.find((entry) => entry.id === `terminal:${turnId}`),
): TurnSummaryData {
  const turn = entries.filter((entry) => entry.turnId === turnId);
  const changed = new Set(
    Array.from(changes?.keys() ?? [], (path) =>
      outputFileKey(path, workspaceRoot),
    ).filter((path) => !isInternalScratchPath(path, workspaceRoot)),
  );
  // One entry per file: a file the turn wrote by its relative path and sent
  // by its absolute one (T-0629) is listed once, as the workspace names it.
  const output = new Set<string>();
  const addOutput = (path: string) => {
    const key = outputFileKey(path, workspaceRoot);
    if (!isInternalScratchPath(key, workspaceRoot)) output.add(key);
  };
  const recovered = recoveredFailures(turn);
  let failedSteps = 0;
  let retriedSteps = 0;
  let unlistedChanges = 0;
  let changesUnknown = false;
  for (const entry of turn) {
    // What the user attached is an input, however the turn used it.
    if (entry.deliveredPath) addOutput(entry.deliveredPath);
    if (entry.kind === "assistant")
      for (const path of entry.media ?? []) addOutput(path);
    if (entry.kind !== "tool") continue;
    if (entry.status === "error") {
      if (recovered.has(entry.id)) retriedSteps += 1;
      else failedSteps += 1;
    }
    const name = entry.title.toLowerCase();
    const target =
      entry.artifactPath ??
      (FILE_TOOLS.has(name) || name === "send_file"
        ? toolTargetFull(entry.toolArguments ?? "", FILE_PATH_KEYS)
        : "");
    if (FILE_TOOLS.has(name)) {
      if (entry.status === "complete") {
        if (target) {
          const key = outputFileKey(target, workspaceRoot);
          if (!isInternalScratchPath(key, workspaceRoot)) changed.add(key);
        } else changesUnknown = true;
      }
    } else if (
      !READ_ONLY_TOOLS.has(name) &&
      entry.status !== "info" &&
      // Refused before it ran, so it changed nothing.
      !entry.body.startsWith("Command denied by ")
    ) {
      changesUnknown = true;
      const receipt = isCommandTool(name) ? commandReceipt(entry.body) : null;
      if (receipt) {
        for (const path of receipt.paths) {
          const key = outputFileKey(path, workspaceRoot);
          if (!isInternalScratchPath(key, workspaceRoot)) changed.add(key);
        }
        unlistedChanges += Math.max(0, receipt.count - receipt.paths.length);
      }
    }
    if (entry.status === "complete" && name === "send_file") {
      if (target) addOutput(target);
    }
  }
  const start = terminal?.turnStartedAtMs;
  const end = terminal?.turnEndedAtMs;
  return {
    seconds: turnSeconds(start, end),
    changedFiles: [...changed],
    unlistedChanges,
    changesUnknown,
    outputFiles: [...output],
    failedSteps,
    retriedSteps,
    usage: terminal?.turnUsage,
  };
}

/** Only consecutive attempts with the same complete arguments can establish
 * recovery. An intervening edit, for example, separates a red test from a
 * verification run after the fix. */
function recoveredFailures(turn: readonly TimelineEntry[]): Set<string> {
  const recovered = new Set<string>();
  let nextSuccess: TimelineEntry | undefined;
  for (let i = turn.length - 1; i >= 0; i--) {
    const entry = turn[i]!;
    if (entry.kind !== "tool") continue;
    if (
      entry.status === "error" &&
      nextSuccess &&
      entry.title === nextSuccess.title &&
      entry.toolArguments &&
      entry.toolArguments === nextSuccess.toolArguments
    ) {
      // Projection arguments can be shortened in the middle of a JSON value.
      try {
        JSON.parse(entry.toolArguments);
        recovered.add(entry.id);
        continue;
      } catch {
        // Incomplete arguments do not identify the same operation.
      }
    }
    nextSuccess = entry.status === "complete" ? entry : undefined;
  }
  return recovered;
}

/** `recoveredFailures` for every turn in the transcript. */
export function recoveredFailuresByTurn(
  entries: readonly TimelineEntry[],
): Set<string> {
  const turns = new Map<string, TimelineEntry[]>();
  for (const entry of entries) {
    if (entry.turnId === undefined) continue;
    const turn = turns.get(entry.turnId);
    if (turn) turn.push(entry);
    else turns.set(entry.turnId, [entry]);
  }
  const recovered = new Set<string>();
  for (const turn of turns.values())
    for (const id of recoveredFailures(turn)) recovered.add(id);
  return recovered;
}

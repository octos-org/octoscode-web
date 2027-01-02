import { toolTarget } from "./folds.ts";

/** Strip MCP server prefixes (`mcp__web-tools__web_search` → `web_search`). */
export function normalizeToolName(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  const match = /^mcp__[^_]+(?:_[^_]+)*__(.+)$/.exec(trimmed);
  return match?.[1] ?? trimmed;
}

export function isCommandTool(name: string): boolean {
  return [
    "bash",
    "shell",
    "run_command",
    "exec_command",
    "write_stdin",
  ].includes(normalizeToolName(name));
}

export interface ToolTitle {
  key: string;
  params: Record<string, string | number>;
}

export function toolTitle(toolName: string, argumentsJson: string): ToolTitle {
  const name = normalizeToolName(toolName);
  const target = toolTarget(argumentsJson);
  if (name !== "write_stdin" && isCommandTool(name)) {
    return titled("Run a command", "Run command {target}", target);
  }
  if (name === "read_file") {
    return titled("Read a file", "Read file {target}", target);
  }
  if (name === "write_file") {
    return titled("Write a file", "Write file {target}", target);
  }
  if (name === "edit_file") {
    return titled("Edit a file", "Edit file {target}", target);
  }
  if (name === "apply_patch") {
    return titled("Apply a patch", "Edit file {target}", target);
  }
  if (name === "glob") {
    return titled("Find files", "Find files {target}", target);
  }
  if (name === "grep") {
    return titled("Search in files", "Search files for {target}", target);
  }
  if (name === "notebook_retrieve") {
    return titled(
      "Search notebook sources",
      "Search sources for {target}",
      target,
    );
  }
  if (name === "workflow_run") {
    return titled("Run workflow", "Run workflow {target}", target);
  }
  if (
    name === "web_fetch" ||
    name === "browser_open" ||
    name === "deep_crawl"
  ) {
    return titled("Fetch a web page", "Fetch {target}", target);
  }
  if (name === "web_search" || name === "deep_search") {
    return titled("Search the web", "Search the web for {target}", target);
  }
  if (name === "send_file") {
    return titled("Deliver a file", "Deliver file {target}", target);
  }
  return { key: "", params: {} };
}

function titled(generic: string, specific: string, target: string): ToolTitle {
  return target
    ? { key: specific, params: { target } }
    : { key: generic, params: {} };
}

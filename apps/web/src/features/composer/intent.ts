import { assertNever } from "../../shared/guards.ts";

export type ComposerIntent =
  | { kind: "prompt"; text: string }
  | { kind: "interrupt" }
  | { kind: "help" }
  | { kind: "process-status" }
  | { kind: "copy" }
  | { kind: "status" }
  | { kind: "cost" }
  | { kind: "models" }
  | { kind: "sessions" }
  | { kind: "resume"; query: string }
  | { kind: "context" }
  | { kind: "tools" }
  | { kind: "mcp" }
  | { kind: "skills" }
  | { kind: "thinking" }
  | { kind: "set-thinking"; value: ReasoningEffort | undefined }
  | { kind: "attach" }
  | { kind: "set-steer"; value: boolean | "toggle" }
  | { kind: "theme" }
  | { kind: "language" }
  | { kind: "set-language"; value: "en" | "zh" }
  | { kind: "vim-mode" }
  | { kind: "save-config" }
  | { kind: "approval-scopes" }
  | { kind: "undo" }
  | { kind: "rewind" }
  | { kind: "fork" }
  | { kind: "native-review"; prompt: string }
  | { kind: "empty-command" }
  | { kind: "unsupported-command"; command: string; reason?: string }
  | { kind: "local-shell-unavailable" };

import {
  commandAvailability,
  findCommand,
  parseCommandInvocation,
} from "../commands/registry.ts";
import type { CommandIntent } from "../commands/registry.ts";
import type { UiProtocolCapabilities } from "@octos-org/octoscode-client/protocol";
import { reasoningEffort, type ReasoningEffort } from "../reasoning/model.ts";

/** Commands are resolved before queueing so command text never reaches a model. */
export function resolveComposerIntent(
  input: string,
  capabilities?: UiProtocolCapabilities,
  _activeTurnId: string | null = null,
): ComposerIntent {
  const text = input.trim();
  if (isLocalShellBang(text)) return { kind: "local-shell-unavailable" };
  const invocation = parseCommandInvocation(text);
  if (!invocation) return { kind: "prompt", text };
  if (!invocation.name) return { kind: "empty-command" };

  const command = findCommand(invocation.name.toLowerCase());
  if (!command || !commandAvailability(command, capabilities).available) {
    return { kind: "unsupported-command", command: invocation.name };
  }
  if (command.intent === "resume")
    return { kind: "resume", query: invocation.args.trim() };
  if (command.intent === "language") {
    const choice = invocation.args.trim().toLowerCase();
    if (!choice) return { kind: "language" };
    if (choice.startsWith("en")) return { kind: "set-language", value: "en" };
    if (choice.startsWith("zh")) return { kind: "set-language", value: "zh" };
    return {
      kind: "unsupported-command",
      command: invocation.name,
      reason: "Use /lang [en | zh]. Nothing was sent to the model.",
    };
  }
  if (command.intent === "steer") {
    const choice = invocation.args.trim().toLowerCase();
    if (!choice) return { kind: "set-steer", value: "toggle" };
    if (["on", "true", "enable", "enabled"].includes(choice))
      return { kind: "set-steer", value: true };
    if (["off", "false", "disable", "disabled"].includes(choice))
      return { kind: "set-steer", value: false };
    return {
      kind: "unsupported-command",
      command: invocation.name,
      reason: "Use /steer [on | off]. Nothing was sent to the model.",
    };
  }
  if (invocation.args.trim()) {
    if (command.intent === "native-review")
      return { kind: "native-review", prompt: invocation.args.trim() };
    if (command.intent === "thinking") {
      const choice = invocation.args.trim().toLowerCase();
      const effort = reasoningEffort(choice);
      if (effort || choice === "default" || choice === "reset")
        return { kind: "set-thinking", value: effort };
    }
    return {
      kind: "unsupported-command",
      command: invocation.name,
      reason: `Arguments for /${command.name} are not supported in this Web build. Open the command without arguments to use its controls. Nothing was sent to the model.`,
    };
  }
  return (
    implementedIntent(command.intent) ?? {
      kind: "unsupported-command",
      command: invocation.name,
    }
  );
}

/**
 * A leading `!` is the native local-shell escape, which a browser cannot run.
 * Recognize CJK-width and compatibility bangs (NFKC maps U+FF01/U+FE15/U+FE57
 * to `!`) and ignore any zero-width/whitespace prefix, so a disguised bang
 * still fails closed instead of reaching the model as ordinary text. Only the
 * boolean is derived here; the caller's text is never normalized and the
 * receipt carries no command echo.
 */
function isLocalShellBang(text: string): boolean {
  return text
    .normalize("NFKC")
    .replace(/^[\p{Cf}\s]+/u, "")
    .startsWith("!");
}

function implementedIntent(intent: CommandIntent): ComposerIntent | null {
  switch (intent) {
    case "native-review":
      return { kind: "native-review", prompt: "" };
    case "theme":
    case "language":
    case "vim-mode":
    case "save-config":
      return { kind: intent };
    case "process-status":
    case "interrupt":
    case "help":
    case "copy":
    case "status":
    case "cost":
    case "models":
    case "sessions":
    case "context":
    case "tools":
    case "mcp":
    case "skills":
    case "thinking":
    case "approval-scopes":
    case "attach":
    case "undo":
    case "rewind":
    case "fork":
      return { kind: intent };
    case "resume":
    case "steer":
      return null;
    default:
      return assertNever(intent, "composer intent");
  }
}

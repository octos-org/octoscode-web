import { isRecord } from "./rpc.ts";

// Optional methods proposed in UPCR-2026-R8B7DC5D5.
export const INSTRUCTIONS_READ = "session/instructions/read";
export const INSTRUCTIONS_UPDATE = "session/instructions/update";
export type InstructionScope = "workspace" | "profile_chats";
export interface InstructionSource {
  scope: InstructionScope;
  content: string | null;
  revision: string;
  writable: boolean;
}

export function parseInstructionSource(
  value: unknown,
): InstructionSource | null {
  if (!isRecord(value)) return null;
  const { scope, content, revision, writable } = value;
  if (
    (scope !== "workspace" && scope !== "profile_chats") ||
    (content !== null && typeof content !== "string") ||
    typeof revision !== "string" ||
    !revision ||
    typeof writable !== "boolean"
  )
    return null;
  return { scope, content, revision, writable };
}

export function parseInstructionSources(
  value: unknown,
): InstructionSource[] | null {
  if (!isRecord(value) || !Array.isArray(value.sources)) return null;
  const sources: InstructionSource[] = [];
  for (const entry of value.sources) {
    const source = parseInstructionSource(entry);
    if (!source || sources.some((item) => item.scope === source.scope))
      return null;
    sources.push(source);
  }
  return sources;
}

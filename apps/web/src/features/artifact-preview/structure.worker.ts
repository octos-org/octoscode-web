import { parser as json } from "@lezer/json";
import { parser as yaml } from "@lezer/yaml";
import { classHighlighter, highlightTree } from "@lezer/highlight";
import type { PreviewWorkerMessage } from "./worker-client.ts";

export interface SourcePart {
  from: number;
  text: string;
  style?: string;
  fold?: "map" | "list" | "block";
}
export interface SourcePage extends PreviewWorkerMessage {
  parts: SourcePart[];
  next: number | null;
  malformed: boolean;
}
type Format = "json" | "yaml";
let document:
  | { source: string; tree: ReturnType<typeof json.parse>; malformed: boolean }
  | undefined;
const groups = new Map<string, NonNullable<SourcePart["fold"]>>([
  ["Object", "map"],
  ["BlockMapping", "map"],
  ["FlowMapping", "map"],
  ["Array", "list"],
  ["BlockSequence", "list"],
  ["FlowSequence", "list"],
  ["BlockLiteral", "block"],
]);

// A page transfers at most 24,000 source characters. Collapsing a collection that
// extends beyond the page jumps directly to its end, including for compact JSON.
function page(start: number, collapsed: Set<number>) {
  if (!document) throw new Error("Missing source");
  const { tree, source, malformed } = document;
  let end = Math.min(source.length, start + 24_000);
  if (end < source.length && /[\uDC00-\uDFFF]/.test(source.charAt(end))) end++;
  const folds = new Map<
    number,
    { to: number; kind: NonNullable<SourcePart["fold"]> }
  >();
  tree.iterate({
    from: start,
    to: end,
    enter(node) {
      const kind = groups.get(node.name);
      if (
        !kind ||
        node.from < start ||
        node.from >= end ||
        node.to - node.from < 3
      )
        return;
      folds.set(node.from, { to: node.to, kind });
      if (collapsed.has(node.from)) return false;
    },
  });
  const spans = new Map<number, { to: number; style: string }>();
  const breaks = new Set([start, end, ...folds.keys()]);
  for (const { to } of folds.values()) if (to < end) breaks.add(to);
  highlightTree(
    tree,
    classHighlighter,
    (from, to, style) => {
      if (style === "tok-punctuation") return;
      spans.set(from, { to, style });
      breaks.add(from);
      breaks.add(to);
    },
    start,
    end,
  );
  const offsets = [...breaks].sort((a, b) => a - b);
  const parts: SourcePart[] = [];
  let resume = start;
  let active: { to: number; style: string } | undefined;
  for (let i = 0; i + 1 < offsets.length; i++) {
    const from = offsets[i]!;
    if (from < resume) continue;
    const fold = folds.get(from);
    if (fold) {
      parts.push({ from, text: "", fold: fold.kind });
      if (collapsed.has(from)) {
        resume = fold.to;
        continue;
      }
    }
    active =
      spans.get(from) ?? (active && active.to > from ? active : undefined);
    const to = offsets[i + 1]!;
    parts.push({
      from,
      text: source.slice(from, to),
      ...(active ? { style: active.style } : {}),
    });
  }
  const next = Math.max(end, resume);
  return { parts, next: next < source.length ? next : null, malformed };
}

self.onmessage = ({
  data,
}: {
  data:
    | { type: "open"; source: string; format: Format }
    | { type: "page"; requestId: number; start: number; collapsed: number[] };
}) => {
  if (data.type === "open") {
    document = undefined;
    const tree = (data.format === "json" ? json : yaml).parse(data.source);
    let malformed = false;
    tree.iterate({
      enter(n) {
        if (n.type.isError) malformed = true;
        if (malformed) return false;
      },
    });
    document = { source: data.source, tree, malformed };
    return;
  }
  try {
    self.postMessage({
      requestId: data.requestId,
      type: "page",
      ...page(data.start, new Set(data.collapsed)),
    });
  } catch {
    self.postMessage({
      requestId: data.requestId,
      type: "error",
      error: "Could not read structured data",
    });
  }
};

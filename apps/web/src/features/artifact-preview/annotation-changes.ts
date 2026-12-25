import { csvCells, markdownSource, writeCsvCells } from "./editable-text.ts";

export interface DiffLine {
  type: "same" | "add" | "remove";
  text: string;
}

function diffLines(before: string, after: string): DiffLine[] | null {
  const a = before.split(/\r\n?|\n/);
  const b = after.split(/\r\n?|\n/);
  if (a.length * b.length > 400_000) return null;
  const dp = Array.from(
    { length: a.length + 1 },
    () => new Uint32Array(b.length + 1),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i]![j] =
        a[i] === b[j]
          ? dp[i + 1]![j + 1]! + 1
          : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i]! });
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      out.push({ type: "remove", text: a[i]! });
      i++;
    } else {
      out.push({ type: "add", text: b[j]! });
      j++;
    }
  }
  while (i < a.length) out.push({ type: "remove", text: a[i++]! });
  while (j < b.length) out.push({ type: "add", text: b[j++]! });
  return out;
}

export interface Anchor {
  start: number;
  end: number;
  original: string;
  row: number;
  column: number;
}
export interface Annotation extends Anchor {
  instruction: string;
}
export type Suggestion = {
  replacement: string;
  diff: NonNullable<ReturnType<typeof diffLines>>;
};

export function annotationQuestion(name: string, notes: Annotation[]): string {
  return [
    "Suggest an edit for each annotated selection below. Keep the language and formatting unless the instruction requests a change.",
    'Return only a JSON array of {"id":number,"replacement":string}, in order. Supply only the new text for the selected range or CSV cell. An empty replacement deletes the selected text.',
    JSON.stringify({
      name,
      selections: notes.map(({ row, column, original, instruction }, id) => ({
        id,
        row,
        column,
        original,
        instruction,
      })),
    }),
  ].join("\n");
}

export function readSuggestions(
  answer: string,
  notes: Annotation[],
): Suggestion[] | null {
  try {
    const result: unknown = JSON.parse(answer);
    if (!Array.isArray(result) || result.length !== notes.length) return null;
    const suggestions: Suggestion[] = [];
    for (const [id, item] of result.entries()) {
      if (
        item?.id !== id ||
        typeof item.replacement !== "string" ||
        item.replacement.includes("\0") ||
        /[\uD800-\uDFFF]/u.test(item.replacement)
      )
        return null;
      const diff = diffLines(notes[id]!.original, item.replacement);
      if (!diff) return null;
      suggestions.push({ replacement: item.replacement, diff });
    }
    return suggestions;
  } catch {
    return null;
  }
}

export function applySuggestions(
  text: string,
  csv: ReturnType<typeof csvCells>,
  notes: Annotation[],
  proposed: Suggestion[],
  selected: ReadonlySet<number>,
) {
  if (csv) {
    const changes = new Map<number, string>();
    for (const id of selected)
      changes.set(notes[id]!.start, proposed[id]!.replacement);
    return writeCsvCells(text, csv, changes);
  }
  const source = markdownSource(text)!;
  let body = source.body;
  for (const id of [...selected].sort(
    (a, b) => notes[b]!.start - notes[a]!.start,
  )) {
    const { start, end } = notes[id]!;
    body =
      body.slice(0, start) +
      proposed[id]!.replacement.replace(/\r\n?/g, "\n") +
      body.slice(end);
  }
  return source.bom + body.replaceAll("\n", source.newline);
}

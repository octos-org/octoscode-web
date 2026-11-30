// N84: line-level diff for two delivered text versions. Positional LCS over
// whole lines; beyond the work cap the caller falls back to size/time only
// (never a forged "diff" of a file too large to align honestly).
export type DiffLine =
  | { type: "same"; text: string }
  | { type: "add"; text: string }
  | { type: "remove"; text: string };

const MAX_DIFF_CELLS = 1_000_000;

/** Ordered lines that differ, oldest version first; null when too large. */
export function diffLines(older: string, newer: string): DiffLine[] | null {
  const a = older.split("\n");
  const b = newer.split("\n");
  if (a.length * b.length > MAX_DIFF_CELLS) return null;
  // LCS lengths, suffix-based.
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table = new Uint32Array(rows * cols);
  for (let i = a.length - 1; i >= 0; i -= 1)
    for (let j = b.length - 1; j >= 0; j -= 1)
      table[i * cols + j] =
        a[i] === b[j]
          ? table[(i + 1) * cols + j + 1]! + 1
          : Math.max(table[(i + 1) * cols + j]!, table[i * cols + j + 1]!);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i]! });
      i += 1;
      j += 1;
    } else if (table[(i + 1) * cols + j]! >= table[i * cols + j + 1]!) {
      out.push({ type: "remove", text: a[i]! });
      i += 1;
    } else {
      out.push({ type: "add", text: b[j]! });
      j += 1;
    }
  }
  while (i < a.length) out.push({ type: "remove", text: a[i++]! });
  while (j < b.length) out.push({ type: "add", text: b[j++]! });
  return out;
}

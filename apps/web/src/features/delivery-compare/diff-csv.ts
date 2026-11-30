// N84: cell-level diff for two delivered CSV versions. Rows and columns
// align positionally (the honest reading of "the same table, revised"); Papa
// handles quoting. Beyond the cell cap the caller shows size/time only.
import Papa from "papaparse";

export interface CsvCellChange {
  row: number;
  col: number;
  before: string;
  after: string;
}

export interface CsvDiff {
  changes: CsvCellChange[];
  addedRows: number;
  removedRows: number;
}

const MAX_DIFF_CELLS = 200_000;

export function parseCsv(text: string): string[][] {
  const parsed = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true });
  return parsed.data;
}

/** Cells that differ, oldest version first; null when too large to align. */
export function diffCsv(older: string, newer: string): CsvDiff | null {
  const a = parseCsv(older);
  const b = parseCsv(newer);
  const width = Math.max(
    ...a.map((row) => row.length),
    ...b.map((row) => row.length),
    0,
  );
  if (Math.max(a.length, b.length) * width > MAX_DIFF_CELLS) return null;
  const changes: CsvCellChange[] = [];
  const sharedRows = Math.min(a.length, b.length);
  for (let row = 0; row < sharedRows; row += 1) {
    for (let col = 0; col < width; col += 1) {
      const before = a[row]![col] ?? "";
      const after = b[row]![col] ?? "";
      if (before !== after) changes.push({ row, col, before, after });
    }
  }
  return {
    changes,
    addedRows: Math.max(0, b.length - a.length),
    removedRows: Math.max(0, a.length - b.length),
  };
}

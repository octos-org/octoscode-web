import Papa from "papaparse";

/** Offsets in the original decoded string keep untouched fields and record separators intact. */
interface CsvCell {
  start: number;
  end: number;
  value: string;
}
export function csvCells(text: string) {
  const rows: CsvCell[][] = [];
  let row: CsvCell[] = [];
  const { delimiter } = Papa.parse(text, { preview: 10 }).meta;
  if (delimiter.length !== 1) return null;
  const escapedDelimiter =
    "\\u" + delimiter.charCodeAt(0).toString(16).padStart(4, "0");
  const field = new RegExp(
    String.raw`(?:"((?:[^"]|"")*)"|([^"${escapedDelimiter}\r\n]*))(${escapedDelimiter}|\r\n|\n|\r|$)`,
    "gy",
  );
  field.lastIndex = text.startsWith("\uFEFF") ? 1 : 0;
  let cells = 0;
  for (;;) {
    const start = field.lastIndex;
    const match = field.exec(text);
    if (!match || ++cells > 100_000 || row.length >= 200) return null;
    const separator = match[3]!;
    row.push({
      start,
      end: field.lastIndex - separator.length,
      value:
        match[1] === undefined ? match[2]! : match[1].replaceAll('""', '"'),
    });
    if (separator === delimiter) continue;
    rows.push(row);
    if (!separator || field.lastIndex === text.length)
      return { rows, delimiter };
    row = [];
  }
}

export function writeCsvCells(
  text: string,
  { rows, delimiter }: { rows: CsvCell[][]; delimiter: string },
  changes: ReadonlyMap<number, string>,
) {
  const parts: string[] = [];
  let offset = 0;
  for (const row of rows)
    for (const cell of row) {
      const value = changes.get(cell.start);
      if (value === undefined) continue;
      const quoted =
        text[cell.start] === '"' ||
        /["\r\n]/.test(value) ||
        value.includes(delimiter);
      parts.push(
        text.slice(offset, cell.start),
        quoted ? '"' + value.replaceAll('"', '""') + '"' : value,
      );
      offset = cell.end;
    }
  return parts.join("") + text.slice(offset);
}

/** Textareas normalize CRLF/CR. A mixed-ending Markdown file stays in preview. */
export function markdownSource(text: string) {
  const endings = new Set(text.match(/\r\n|\r|\n/g) ?? []);
  if (endings.size > 1) return null;
  const bom = text.startsWith("\uFEFF") ? "\uFEFF" : "";
  const newline = endings.values().next().value ?? "\n";
  return {
    bom,
    newline,
    body: text.slice(bom.length).replace(/\r\n|\r/g, "\n"),
  };
}

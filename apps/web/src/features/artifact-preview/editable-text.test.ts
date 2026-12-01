import { expect, it } from "vitest";
import { applySuggestions, readSuggestions } from "./annotation-changes.ts";
import { csvCells, writeCsvCells } from "./editable-text.ts";

it("saves one CSV cell without rewriting other fields or record separators", () => {
  const text = '\uFEFFid,value,note\r\n"001",12,"multi\r\nline"\r\n004,9,\r\n';
  const csv = csvCells(text)!;
  const changes = new Map([[csv.rows[1]![1]!.start, 'say "yes", twice']]);
  expect(writeCsvCells(text, csv, changes)).toBe(
    text.replace(",12,", ',"say ""yes"", twice",'),
  );
});

it("applies accepted suggestions to their original positions and rejects an incomplete candidate", () => {
  const text = "\uFEFFsame\r\nsame\r\n";
  const notes = [0, 5].map((start, index) => ({
    start,
    end: start + 4,
    original: "same",
    row: index + 1,
    column: 1,
    instruction: "rename",
  }));
  const answer = [
    { id: 0, replacement: "first" },
    { id: 1, replacement: "second" },
  ];
  const proposed = readSuggestions(JSON.stringify(answer), notes)!;
  expect(applySuggestions(text, null, notes, proposed, new Set([1]))).toBe(
    "\uFEFFsame\r\nsecond\r\n",
  );
  expect(readSuggestions(JSON.stringify(answer.slice(1)), notes)).toBeNull();
});

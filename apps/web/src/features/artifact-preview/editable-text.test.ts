import { expect, it } from "vitest";
import { csvCells, writeCsvCells } from "./editable-text.ts";

it("saves one CSV cell without rewriting other fields or record separators", () => {
  const text = '\uFEFFid,value,note\r\n"001",12,"multi\r\nline"\r\n004,9,\r\n';
  const csv = csvCells(text)!;
  const changes = new Map([[csv.rows[1]![1]!.start, 'say "yes", twice']]);
  expect(writeCsvCells(text, csv, changes)).toBe(
    text.replace(",12,", ',"say ""yes"", twice",'),
  );
});

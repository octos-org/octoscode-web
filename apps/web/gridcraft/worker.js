// Read-only GridCraft WebAssembly worker.
// Opens .xlsx/.xlsm/.xls/.xlsb/.ods workbooks, recalculates formulas via
// StoryTold GridCraft, and serves paginated formatted cell grids + Markdown export.
import init, { SheetBook } from "./grid.js";

let book;

self.onmessage = async ({ data }) => {
  const { requestId, type } = data;
  try {
    if (type === "open") {
      await init();
      const bytes = new Uint8Array(data.buffer);
      if (book) {
        book.free();
        book = undefined;
      }
      book = new SheetBook(bytes, data.name || "workbook.xlsx");
      const summary = JSON.parse(book.summaries_json());
      self.postMessage({
        requestId,
        type: "open",
        sheets: summary.sheets,
        truncated: summary.truncated,
      });
      return;
    }
    if (!book) throw new Error("No workbook open");
    if (type === "page") {
      const page = JSON.parse(
        book.page_json(data.sheet ?? 0, data.start ?? 0, data.limit ?? 100),
      );
      self.postMessage({
        requestId,
        type: "page",
        ...page,
      });
      return;
    }
    if (type === "markdown") {
      const markdown = book.markdown(data.sheet ?? 0, data.maxRows ?? 500);
      self.postMessage({
        requestId,
        type: "markdown",
        markdown,
      });
      return;
    }
    throw new Error(`Unknown grid worker request: ${String(type)}`);
  } catch (reason) {
    self.postMessage({
      requestId,
      type: "error",
      error:
        reason instanceof Error
          ? reason.message
          : typeof reason === "string"
            ? reason
            : "Spreadsheet preview failed",
    });
  }
};

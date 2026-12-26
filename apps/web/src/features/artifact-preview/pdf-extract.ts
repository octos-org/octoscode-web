import PdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?worker";
import type { PDFDocumentLoadingTask } from "pdfjs-dist";
import type { NotebookPageInput } from "@octos-org/octoscode-client/protocol";
import { staticAssetDirectory } from "./static-assets.ts";

const MAX_EXTRACTED_PAGES = 200;
const MAX_CHARS_PER_PAGE = 48_000;

/**
 * Extract page-indexed text from a PDF blob using the bundled PDF.js worker
 * and self-hosted CJK CMaps so uploaded PDFs get exact page citations in
 * Notebook mode without requiring server-side poppler tools.
 */
export async function extractPdfPages(
  blob: Blob,
): Promise<NotebookPageInput[]> {
  const [buffer, pdfjs] = await Promise.all([
    blob.arrayBuffer(),
    import("pdfjs-dist"),
  ]);
  const port = new PdfWorker();
  let task: PDFDocumentLoadingTask | undefined;
  try {
    const worker = pdfjs.PDFWorker.create({ port });
    task = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      worker,
      useWasm: false,
      wasmUrl: staticAssetDirectory("pdfjs"),
      cMapUrl: staticAssetDirectory("cmaps"),
      cMapPacked: true,
      disableFontFace: true,
      maxImageSize: 16_777_216,
    });
    const doc = await task.promise;
    const total = Math.min(doc.numPages, MAX_EXTRACTED_PAGES);
    const pages: NotebookPageInput[] = [];
    for (let pageNo = 1; pageNo <= total; pageNo += 1) {
      const page = await doc.getPage(pageNo);
      try {
        const text = await page.getTextContent();
        const joined = text.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, MAX_CHARS_PER_PAGE);
        if (joined) {
          pages.push({ page: pageNo, text: joined });
        }
      } finally {
        page.cleanup();
      }
    }
    return pages;
  } finally {
    if (task) await task.destroy();
    port.terminate();
  }
}

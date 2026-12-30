import PdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?worker";
import type { PDFDocumentLoadingTask } from "pdfjs-dist";
import type { NotebookPageInput } from "@octos-org/octospace-client/protocol";
import { PdfOcr, type OcrLanguage } from "./pdf-ocr.ts";
import { staticAssetDirectory } from "./static-assets.ts";

const MAX_EXTRACTED_PAGES = 200;
const MAX_OCR_PAGES = 20;
const MAX_CHARS_PER_PAGE = 48_000;
const MAX_OCR_EDGE = 1_800;

/**
 * Extract page-indexed text from a PDF blob using the bundled PDF.js worker
 * and self-hosted CJK CMaps so uploaded PDFs get exact page citations in
 * Notebook mode without requiring server-side poppler tools.
 */
export async function extractPdfPages(
  blob: Blob,
  onProgress?: (page: number, total: number) => void,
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
      onProgress?.(pageNo, total);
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

/**
 * Run in-browser Tesseract OCR across scanned PDF pages (up to `MAX_OCR_PAGES`)
 * using the self-hosted `PdfOcr` engine so image-only PDFs become searchable
 * and citable in Notebook mode.
 */
export async function extractPdfPagesWithOcr(
  blob: Blob,
  language: OcrLanguage = "chi_sim+eng",
  onProgress?: (page: number, total: number) => void,
  signal?: AbortSignal,
): Promise<NotebookPageInput[]> {
  const [buffer, pdfjs] = await Promise.all([
    blob.arrayBuffer(),
    import("pdfjs-dist"),
  ]);
  const port = new PdfWorker();
  const ocr = new PdfOcr();
  let task: PDFDocumentLoadingTask | undefined;
  const controller = new AbortController();
  const abortForward = () => controller.abort();
  signal?.addEventListener("abort", abortForward, { once: true });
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
    const total = Math.min(doc.numPages, MAX_OCR_PAGES);
    const pages: NotebookPageInput[] = [];
    for (let pageNo = 1; pageNo <= total; pageNo += 1) {
      if (controller.signal.aborted) break;
      onProgress?.(pageNo, total);
      const page = await doc.getPage(pageNo);
      const canvas = globalThis.document.createElement("canvas");
      try {
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(
          1.75,
          MAX_OCR_EDGE / base.width,
          MAX_OCR_EDGE / base.height,
        );
        const viewport = page.getViewport({ scale });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Canvas is unavailable");
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        const png = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (img) =>
              img ? resolve(img) : reject(new Error("Canvas is empty")),
            "image/png",
          ),
        );
        const recognized = await ocr.recognize(
          png,
          language,
          () => {},
          controller.signal,
        );
        const clean = recognized.text.trim().slice(0, MAX_CHARS_PER_PAGE);
        if (clean) {
          pages.push({ page: pageNo, text: clean });
        }
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    return pages;
  } finally {
    signal?.removeEventListener("abort", abortForward);
    ocr.dispose();
    if (task) await task.destroy();
    port.terminate();
  }
}

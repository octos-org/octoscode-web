import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?worker";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { errorMessage } from "../../shared/errors.ts";
import { ExpandIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { PdfOcr, type OcrResult } from "./pdf-ocr.ts";
import { PdfTextRecognition } from "./PdfTextRecognition.tsx";
import styles from "./PdfPreview.module.css";
import { staticAssetDirectory } from "./static-assets.ts";

const MAX_CANVAS_PIXELS = 4_000_000;
const MAX_CANVAS_EDGE = 2_048;
const MAX_PAGE_TEXT_CHARACTERS = 48_000;
const ZOOM_LEVELS = [0.75, 1, 1.25, 1.5, 2] as const;

interface TextGeomItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

function normalizeSearchToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const HIGHLIGHT_STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "are",
  "was",
  "were",
  "have",
  "has",
  "had",
  "not",
  "but",
  "its",
  "into",
  "our",
  "their",
  "they",
  "can",
  "will",
  "may",
  "per",
  "all",
  "any",
  "use",
]);

function hasNonAscii(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    if (value.charCodeAt(i) > 0x7f) return true;
  }
  return false;
}

function extractHighlightTokens(quote: string): string[] {
  const cleaned = normalizeSearchToken(quote);
  if (!cleaned) return [];
  const words = cleaned
    .split(/\s+/)
    .filter((tok) =>
      hasNonAscii(tok)
        ? tok.length >= 2
        : tok.length >= 3 && !HIGHLIGHT_STOP_WORDS.has(tok),
    )
    .sort((a, b) => b.length - a.length);
  return [...new Set(words)].slice(0, 14);
}

export function PdfPreview({
  blob,
  name,
  targetPage,
  highlightQuote,
  showBanner = true,
  fullScreen = false,
  onExpand,
  onPageChange,
}: {
  blob: Blob;
  name: string;
  targetPage?: number | undefined;
  highlightQuote?: string | undefined;
  showBanner?: boolean | undefined;
  fullScreen?: boolean | undefined;
  onExpand?: (() => void) | undefined;
  onPageChange?: ((page: number) => void) | undefined;
}) {
  const t = useUiText();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const highlightCanvasRef = useRef<HTMLCanvasElement>(null);
  const canvasPageRef = useRef<HTMLDivElement>(null);
  const targetPageRef = useRef(targetPage);
  targetPageRef.current = targetPage;
  const onPageChangeRef = useRef(onPageChange);
  onPageChangeRef.current = onPageChange;

  const [document, setDocument] = useState<PDFDocumentProxy>();
  const [pageCount, setPageCount] = useState(0);
  const [pageNumber, setPageNumber] = useState(
    targetPage && targetPage >= 1 ? targetPage : 1,
  );
  const [zoom, setZoom] = useState<number>(fullScreen ? 1.5 : 1.25);
  const [fitWidth, setFitWidth] = useState(true);
  const [pageText, setPageText] = useState("");
  const [textOpen, setTextOpen] = useState(false);
  const [textLoading, setTextLoading] = useState(false);
  const [textPage, setTextPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [highlightCount, setHighlightCount] = useState(0);

  const ocr = useMemo(
    () => ({ engine: new PdfOcr(), results: new Map<string, OcrResult>() }),
    [blob],
  );
  useEffect(() => () => ocr.engine.dispose(), [ocr]);

  useEffect(() => {
    let current = true;
    let task: PDFDocumentLoadingTask | undefined;
    let port: Worker | undefined;
    setRendering(true);
    setError(null);
    setDocument(undefined);
    setPageCount(0);
    setPageNumber(
      targetPageRef.current && targetPageRef.current >= 1
        ? targetPageRef.current
        : 1,
    );
    setTextOpen(false);
    setPageText("");
    void Promise.all([blob.arrayBuffer(), import("pdfjs-dist")]).then(
      ([buffer, pdfjs]) => {
        if (!current) return;
        port = new PdfWorker();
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
        void task.promise.then(
          (value) => {
            if (!current) {
              void task?.destroy();
              return;
            }
            const desired =
              targetPageRef.current && targetPageRef.current >= 1
                ? Math.min(value.numPages, targetPageRef.current)
                : 1;
            setPageNumber(desired);
            setPageCount(value.numPages);
            setDocument(value);
          },
          (reason: unknown) => {
            if (current) {
              setError(errorMessage(reason));
              setRendering(false);
            }
          },
        );
      },
      (reason: unknown) => {
        if (current) {
          setError(errorMessage(reason));
          setRendering(false);
        }
      },
    );
    return () => {
      current = false;
      if (task) void task.destroy();
      port?.terminate();
    };
  }, [blob]);

  useEffect(() => {
    if (!targetPage || !pageCount) return;
    setPageNumber(Math.min(pageCount, Math.max(1, targetPage)));
  }, [targetPage, pageCount]);

  const navigateToPage = useCallback(
    (next: number) => {
      if (!pageCount) return;
      const clamped = Math.min(pageCount, Math.max(1, next));
      setPageNumber(clamped);
      onPageChangeRef.current?.(clamped);
    },
    [pageCount],
  );

  useEffect(() => {
    if (!fullScreen || pageCount <= 1) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.defaultPrevented
      ) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        navigateToPage(pageNumber - 1);
      } else if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        navigateToPage(pageNumber + 1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [fullScreen, navigateToPage, pageCount, pageNumber]);

  useEffect(() => {
    if (!document || !canvasRef.current) return;
    let current = true;
    let cancel: (() => void) | undefined;
    setRendering(true);
    setError(null);
    setHighlightCount(0);
    setTextOpen(false);
    setPageText("");
    void document.getPage(pageNumber).then(
      (page) => {
        if (!current || !canvasRef.current) {
          page.cleanup();
          return;
        }
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(
          zoom * 1.2,
          MAX_CANVAS_EDGE / base.width,
          MAX_CANVAS_EDGE / base.height,
          Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height)),
        );
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const hlCanvas = highlightCanvasRef.current;
        if (hlCanvas) {
          hlCanvas.width = canvas.width;
          hlCanvas.height = canvas.height;
          hlCanvas
            .getContext("2d")
            ?.clearRect(0, 0, hlCanvas.width, hlCanvas.height);
        }
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Canvas is unavailable");
        const task = page.render({ canvas, canvasContext: context, viewport });
        cancel = () => task.cancel();
        void task.promise.then(
          async () => {
            if (!current) return;
            const quote = highlightQuote?.trim();
            if (quote && hlCanvas) {
              try {
                const textContent = await page.getTextContent();
                if (!current) return;
                const tokens = extractHighlightTokens(quote);
                const hlCtx = hlCanvas.getContext("2d");
                if (hlCtx && tokens.length) {
                  // Resolve `color: var(--dsw-alias-highlight)` into concrete rgb()
                  // across browsers (avoiding unparsed light-dark() inside canvas fillStyle).
                  const resolvedColor =
                    globalThis.getComputedStyle(hlCanvas).color ||
                    "rgba(255, 212, 59, 0.45)";
                  hlCtx.save();
                  hlCtx.fillStyle = resolvedColor;
                  hlCtx.globalAlpha = 0.42;
                  let hits = 0;
                  let firstY: number | null = null;
                  const vt = viewport.transform;
                  for (const rawItem of textContent.items) {
                    if (!("str" in rawItem) || !rawItem.str.trim()) continue;
                    const item = rawItem as unknown as TextGeomItem;
                    const norm = normalizeSearchToken(item.str);
                    if (!norm) continue;
                    const matched = tokens.some(
                      (tok) =>
                        norm.includes(tok) ||
                        ((hasNonAscii(norm)
                          ? norm.length >= 2
                          : norm.length >= 4 &&
                            !HIGHLIGHT_STOP_WORDS.has(norm)) &&
                          quote.toLowerCase().includes(norm)),
                    );
                    if (!matched) continue;
                    const [a, b, c, d, e, f] = item.transform;
                    if (
                      a === undefined ||
                      b === undefined ||
                      c === undefined ||
                      d === undefined ||
                      e === undefined ||
                      f === undefined
                    ) {
                      continue;
                    }
                    const tx = vt[0]! * e + vt[2]! * f + vt[4]!;
                    const ty = vt[1]! * e + vt[3]! * f + vt[5]!;
                    const fontH = Math.max(
                      10,
                      Math.hypot(
                        vt[0]! * c + vt[2]! * d,
                        vt[1]! * c + vt[3]! * d,
                      ),
                    );
                    const boxW = Math.max(
                      16,
                      (item.width || 24) * viewport.scale,
                    );
                    const boxY = Math.max(0, ty - fontH * 0.92);
                    hlCtx.fillRect(tx - 2, boxY, boxW + 4, fontH * 1.15);
                    if (firstY === null || boxY < firstY) firstY = boxY;
                    hits += 1;
                  }
                  hlCtx.restore();
                  setHighlightCount(hits);
                  if (
                    firstY !== null &&
                    canvasPageRef.current &&
                    hlCanvas.height > 0
                  ) {
                    const ratio = firstY / hlCanvas.height;
                    const scrollTarget = Math.max(
                      0,
                      canvasPageRef.current.scrollHeight * ratio - 80,
                    );
                    canvasPageRef.current.scrollTo({ top: scrollTarget });
                  }
                }
              } catch {
                // Highlight overlay is non-blocking if a PDF lacks text geometry.
              }
            }
            setRendering(false);
            page.cleanup();
          },
          (reason: unknown) => {
            if (current) {
              setError(errorMessage(reason));
              setRendering(false);
            }
          },
        );
      },
      (reason: unknown) => {
        if (current) {
          setError(errorMessage(reason));
          setRendering(false);
        }
      },
    );
    return () => {
      current = false;
      cancel?.();
    };
  }, [document, pageNumber, zoom, highlightQuote]);

  useEffect(() => {
    if (!document || !textOpen) return;
    let current = true;
    setTextLoading(true);
    setPageText("");
    void document.getPage(pageNumber).then(
      (page) => {
        void page.getTextContent().then(
          (text) => {
            if (!current) return;
            setPageText(
              text.items
                .map((item) => ("str" in item ? item.str : ""))
                .join(" ")
                .slice(0, MAX_PAGE_TEXT_CHARACTERS),
            );
            setTextPage(pageNumber);
            setTextLoading(false);
            page.cleanup();
          },
          (reason: unknown) => {
            if (current) {
              setError(errorMessage(reason));
              setTextLoading(false);
              page.cleanup();
            }
          },
        );
      },
      (reason: unknown) => {
        if (current) {
          setError(errorMessage(reason));
          setTextLoading(false);
        }
      },
    );
    return () => {
      current = false;
    };
  }, [document, pageNumber, textOpen]);

  const renderForRecognition = useCallback(
    async (signal: AbortSignal) => {
      if (!document) throw new Error("No document is open");
      const page = await document.getPage(pageNumber);
      const canvas = globalThis.document.createElement("canvas");
      try {
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(
            MAX_CANVAS_EDGE / base.width,
            MAX_CANVAS_EDGE / base.height,
            Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height)),
          ),
        });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Canvas is unavailable");
        const task = page.render({ canvas, canvasContext: context, viewport });
        const stop = () => task.cancel();
        signal.addEventListener("abort", stop, { once: true });
        await task.promise.finally(() =>
          signal.removeEventListener("abort", stop),
        );
        return await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (image) =>
              image ? resolve(image) : reject(new Error("Canvas is empty")),
            "image/png",
          ),
        );
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    },
    [document, pageNumber],
  );

  const zoomIndex = ZOOM_LEVELS.findIndex((z) => z >= zoom);
  const canZoomOut = zoom > ZOOM_LEVELS[0];
  const canZoomIn = zoom < ZOOM_LEVELS[ZOOM_LEVELS.length - 1]!;

  return (
    <div
      className={
        fullScreen ? `${styles.pdf} ${styles.pdfFullScreen}` : styles.pdf
      }
      aria-busy={rendering}
    >
      {pageCount > 0 ? (
        <div className={styles.toolbar}>
          {pageCount > 1 ? (
            <div className={styles.toolbarGroup}>
              <button
                type="button"
                aria-label={t("Previous page")}
                data-tip={t("Previous page")}
                data-tip-side="bottom"
                disabled={pageNumber <= 1 || rendering}
                onClick={() => navigateToPage(pageNumber - 1)}
              >
                ‹
              </button>
              <label>
                {t("Page")}
                <input
                  type="number"
                  name="page"
                  autoComplete="off"
                  min={1}
                  max={pageCount}
                  value={pageNumber}
                  onChange={(event) => {
                    const value = event.target.valueAsNumber;
                    if (Number.isSafeInteger(value)) {
                      navigateToPage(value);
                    }
                  }}
                />
                <span aria-live="polite">
                  {t("of {count}", { count: pageCount })}
                </span>
              </label>
              <button
                type="button"
                aria-label={t("Next page")}
                data-tip={t("Next page")}
                data-tip-side="bottom"
                disabled={pageNumber >= pageCount || rendering}
                onClick={() => navigateToPage(pageNumber + 1)}
              >
                ›
              </button>
            </div>
          ) : null}
          <div className={styles.toolbarGroup}>
            <button
              type="button"
              aria-label={t("Zoom out")}
              data-tip={t("Zoom out")}
              data-tip-side="bottom"
              disabled={!canZoomOut || rendering}
              onClick={() => {
                const idx = Math.max(0, (zoomIndex === -1 ? 1 : zoomIndex) - 1);
                setFitWidth(false);
                setZoom(ZOOM_LEVELS[idx]!);
              }}
            >
              −
            </button>
            <span className={styles.zoomLabel}>{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              aria-label={t("Zoom in")}
              data-tip={t("Zoom in")}
              data-tip-side="bottom"
              disabled={!canZoomIn || rendering}
              onClick={() => {
                const idx = Math.min(
                  ZOOM_LEVELS.length - 1,
                  (zoomIndex === -1 ? 1 : zoomIndex) + 1,
                );
                setFitWidth(false);
                setZoom(ZOOM_LEVELS[idx]!);
              }}
            >
              +
            </button>
            <button
              type="button"
              aria-pressed={fitWidth}
              className={fitWidth ? styles.fitActive : undefined}
              disabled={rendering}
              onClick={() => {
                setFitWidth((value) => !value);
                setZoom(1.25);
              }}
            >
              {t("Fit")}
            </button>
            {onExpand ? (
              <button
                type="button"
                className={styles.iconButton}
                aria-label={t("Expand reader")}
                title={t("Expand reader")}
                onClick={onExpand}
              >
                <ExpandIcon size={14} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {showBanner && highlightQuote ? (
        <div className={styles.citationBanner} role="note">
          <strong>{t("Cited passage")}</strong>
          <p>{highlightQuote}</p>
        </div>
      ) : null}
      {error ? (
        <div className={styles.error} role="alert" title={error}>
          {t(
            "The PDF couldn't be rendered. Download it to open it in another app.",
          )}
        </div>
      ) : null}
      {error && !pageCount ? null : (
        <div
          ref={canvasPageRef}
          className={
            fullScreen
              ? `${styles.canvasPage} ${styles.canvasPageFullScreen}`
              : styles.canvasPage
          }
        >
          <div
            className={`${styles.canvasStack}${fitWidth ? ` ${styles.fitWidth}` : ""}`}
            data-highlights={highlightCount > 0 ? highlightCount : undefined}
          >
            <canvas
              ref={canvasRef}
              className={`${styles.canvas}${fitWidth ? ` ${styles.fitWidth}` : ""}`}
              role="img"
              aria-label={t("Page {page} of {name}", {
                page: pageNumber,
                name,
              })}
            />
            <canvas
              ref={highlightCanvasRef}
              className={styles.highlightCanvas}
              aria-hidden="true"
            />
          </div>
        </div>
      )}
      {pageCount > 0 ? (
        <details
          className={styles.textAlternative}
          open={textOpen}
          onToggle={(event) => setTextOpen(event.currentTarget.open)}
        >
          <summary>{t("Page text")}</summary>
          <pre>
            {textLoading
              ? t("Loading preview…")
              : pageText ||
                t(
                  "This page has no text layer. It may be a scanned image, which can't be selected or searched here.",
                )}
          </pre>
          {textOpen && !textLoading && !pageText && textPage === pageNumber ? (
            <PdfTextRecognition
              pageNumber={pageNumber}
              renderPage={renderForRecognition}
              ocr={ocr.engine}
              results={ocr.results}
            />
          ) : null}
        </details>
      ) : null}
    </div>
  );
}

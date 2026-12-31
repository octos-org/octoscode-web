import { useEffect, useRef, useState } from "react";
import { errorMessage } from "../../shared/errors.ts";
import { ExpandIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { staticAssetDirectory } from "./static-assets.ts";
import {
  PreviewWorkerClient,
  type PreviewWorkerMessage,
} from "./worker-client.ts";
import styles from "./DocxPreview.module.css";

const ZOOM_STEPS = [0.75, 1, 1.25, 1.5, 2];

interface WordOpenMessage extends PreviewWorkerMessage {
  count: number;
  aspects: number[];
}

interface WordFrameMessage extends PreviewWorkerMessage {
  page: number;
  width: number;
  height: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

interface WordTextMessage extends PreviewWorkerMessage {
  text: string;
}

export default function DocxPreview({
  blob,
  name,
  targetPage,
  onPageChange,
  onExpand,
  fullScreen = false,
}: {
  blob: Blob;
  name: string;
  targetPage?: number | undefined;
  onPageChange?: ((page: number) => void) | undefined;
  onExpand?: (() => void) | undefined;
  fullScreen?: boolean | undefined;
}) {
  const t = useUiText();
  const clientRef = useRef<PreviewWorkerClient | undefined>(undefined);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pageCount, setPageCount] = useState(0);
  const [page, setPage] = useState(targetPage ?? 1);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [textMode, setTextMode] = useState(false);
  const [plainText, setPlainText] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (targetPage && targetPage >= 1 && targetPage !== page) {
      setPage(targetPage);
    }
  }, [targetPage, page]);

  useEffect(() => {
    if (typeof Worker === "undefined") {
      setError("Web Workers are unavailable in this browser.");
      setLoading(false);
      return;
    }
    let current = true;
    setLoading(true);
    setError(null);
    setPageCount(0);
    setPlainText(null);
    const worker = new Worker(
      new URL("worker.js", staticAssetDirectory("word")),
      {
        type: "module",
        name: "WordCraftPreview",
      },
    );
    const client = new PreviewWorkerClient(worker);
    clientRef.current = client;

    void blob
      .arrayBuffer()
      .then((buffer) =>
        client.request<WordOpenMessage>(
          {
            type: "open",
            buffer,
            name,
            fontBaseUrl: staticAssetDirectory("deck"),
          },
          [buffer],
        ),
      )
      .then(
        (message) => {
          if (!current) return;
          setPageCount(message.count);
          setPage((prev) => Math.min(Math.max(1, prev), message.count));
          setLoading(false);
        },
        (reason: unknown) => {
          if (current) {
            setError(errorMessage(reason));
            setLoading(false);
          }
        },
      );

    return () => {
      current = false;
      client.destroy();
      clientRef.current = undefined;
    };
  }, [blob, name]);

  useEffect(() => {
    if (loading || pageCount === 0 || textMode) return;
    const client = clientRef.current;
    if (!client) return;
    let current = true;
    setRendering(true);
    const baseWidth = fullScreen ? 960 : 720;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const renderWidth = Math.min(
      2400,
      Math.max(320, Math.round(baseWidth * zoom * dpr)),
    );

    void client
      .request<WordFrameMessage>({
        type: "draw",
        page: Math.max(0, page - 1),
        width: renderWidth,
      })
      .then(
        (frame) => {
          if (!current) return;
          const canvas = canvasRef.current;
          if (canvas) {
            canvas.width = frame.width;
            canvas.height = frame.height;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.putImageData(
                new ImageData(frame.pixels, frame.width, frame.height),
                0,
                0,
              );
            }
          }
          setRendering(false);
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
    };
  }, [loading, pageCount, page, zoom, fullScreen, textMode]);

  useEffect(() => {
    if (!textMode || plainText !== null || loading || pageCount === 0) return;
    const client = clientRef.current;
    if (!client) return;
    let current = true;
    void client.request<WordTextMessage>({ type: "text" }).then(
      (res) => {
        if (current) setPlainText(res.text);
      },
      (reason: unknown) => {
        if (current) setError(errorMessage(reason));
      },
    );
    return () => {
      current = false;
    };
  }, [textMode, plainText, loading, pageCount]);

  const setCurrentPage = (next: number) => {
    const clamped = Math.min(Math.max(1, next), Math.max(1, pageCount));
    setPage(clamped);
    onPageChange?.(clamped);
  };

  const stepZoom = (delta: number) => {
    const idx = ZOOM_STEPS.findIndex((z) => z >= zoom - 0.01);
    const nextIdx = Math.min(
      ZOOM_STEPS.length - 1,
      Math.max(0, (idx === -1 ? 1 : idx) + delta),
    );
    setFitWidth(false);
    setZoom(ZOOM_STEPS[nextIdx] ?? 1);
  };

  if (error) {
    return (
      <div className={styles.message} role="alert" title={error}>
        {t(
          "This document couldn't be previewed. Download it to open it in another app.",
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <div className={styles.message} role="status">
        {t("Loading preview…")}
      </div>
    );
  }

  return (
    <div
      className={
        fullScreen ? `${styles.word} ${styles.wordFullScreen}` : styles.word
      }
      aria-busy={rendering}
      data-wordcraft-preview="true"
    >
      <div className={styles.toolbar}>
        <div className={styles.toolbarGroup}>
          <button
            type="button"
            disabled={textMode || page <= 1}
            onClick={() => setCurrentPage(page - 1)}
          >
            {t("Previous")}
          </button>
          <label>
            <span>{t("Page")}</span>
            <input
              type="number"
              min={1}
              max={Math.max(1, pageCount)}
              value={page}
              disabled={textMode || pageCount <= 1}
              onChange={(event) => {
                const parsed = Number.parseInt(event.target.value, 10);
                if (Number.isFinite(parsed)) setCurrentPage(parsed);
              }}
            />
            <span>{t("of {count}", { count: pageCount })}</span>
          </label>
          <button
            type="button"
            disabled={textMode || page >= pageCount}
            onClick={() => setCurrentPage(page + 1)}
          >
            {t("Next")}
          </button>
        </div>

        <div className={styles.toolbarGroup}>
          {!textMode ? (
            <>
              <button
                type="button"
                aria-label={t("Zoom out")}
                disabled={zoom <= ZOOM_STEPS[0]!}
                onClick={() => stepZoom(-1)}
              >
                −
              </button>
              <span className={styles.zoomLabel}>
                {`${Math.round(zoom * 100)}%`}
              </span>
              <button
                type="button"
                aria-label={t("Zoom in")}
                disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]!}
                onClick={() => stepZoom(1)}
              >
                +
              </button>
              <button
                type="button"
                className={fitWidth ? styles.activeButton : undefined}
                onClick={() => {
                  setFitWidth(true);
                  setZoom(1);
                }}
              >
                {t("Fit width")}
              </button>
            </>
          ) : null}
          <button
            type="button"
            className={textMode ? styles.activeButton : undefined}
            onClick={() => setTextMode((value) => !value)}
          >
            {textMode ? t("Page view") : t("Text view")}
          </button>
          {onExpand ? (
            <button
              type="button"
              className={styles.iconButton}
              aria-label={t("View {name} full screen", { name })}
              data-tip={t("Full screen")}
              data-tip-side="bottom"
              onClick={onExpand}
            >
              <ExpandIcon size={13} />
            </button>
          ) : null}
        </div>
      </div>

      {textMode ? (
        <div
          className={
            fullScreen
              ? `${styles.textView} ${styles.textViewFullScreen}`
              : styles.textView
          }
        >
          {plainText === null ? (
            <div className={styles.message} role="status">
              {t("Loading preview…")}
            </div>
          ) : plainText.trim() ? (
            <pre>{plainText}</pre>
          ) : (
            <div className={styles.message}>{t("No text content.")}</div>
          )}
        </div>
      ) : (
        <div
          className={
            fullScreen
              ? `${styles.canvasPage} ${styles.canvasPageFullScreen}`
              : styles.canvasPage
          }
          tabIndex={0}
          role="region"
          aria-label={t("Word document page {page}", { page })}
        >
          <canvas
            ref={canvasRef}
            className={
              fitWidth
                ? `${styles.canvas} ${styles.canvasFitWidth}`
                : styles.canvas
            }
          />
        </div>
      )}
    </div>
  );
}

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  clampLightboxView,
  DEFAULT_LIGHTBOX_VIEW,
  DOUBLE_TAP_ZOOM,
  DRAG_THRESHOLD_PX,
  honestImageLabel,
  KEYBOARD_PAN_STEP,
  MAX_ZOOM,
  MIN_ZOOM,
  panLightboxView,
  pinchLightboxView,
  stepLightboxZoom,
  zoomAroundPoint,
  type LightboxBounds,
  type LightboxView,
  type Point,
} from "./image-lightbox-view.ts";
import styles from "./ImageLightbox.module.css";

const BROKEN_IMAGE_COPY =
  "This image can't be shown. The file may be damaged; download it to check.";

const LIGHTBOX_HISTORY_KEY = "__octosImageLightbox";
let nextLightboxHistoryToken = 0;
let activeLightboxHistoryCount = 0;

function readLightboxHistoryToken(state: unknown): number | null {
  if (typeof state !== "object" || state === null) return null;
  const value = (state as Record<string, unknown>)[LIGHTBOX_HISTORY_KEY];
  return typeof value === "number" ? value : null;
}

export interface ImageLightboxProps {
  /** Authenticated object URL for the image or sanitized SVG blob. */
  src: string | null;
  /** Real filename shown in the header and used as honest alt fallback. */
  name: string;
  /** Optional author-supplied alt text; falls back to filename if absent. */
  alt?: string | undefined;
  /** White paper backdrop for vector SVG charts so dark ink stays legible. */
  svgSurface?: boolean | undefined;
  /** Loading state while an image or sanitized SVG is being prepared. */
  loading?: boolean | undefined;
  /** Honest load error from the underlying attachment/file route. */
  loadError?: string | null | undefined;
  /** Matches the existing attachment/artifact download permission. */
  canDownload?: boolean | undefined;
  downloading?: boolean | undefined;
  downloadError?: string | null | undefined;
  onDownload?: (() => void) | undefined;
  onClose: () => void;
}

export function ImageLightbox({
  src,
  name,
  alt,
  svgSurface = false,
  loading = false,
  loadError = null,
  canDownload = false,
  downloading = false,
  downloadError = null,
  onDownload,
  onClose,
}: ImageLightboxProps) {
  const t = useUiText();
  const titleId = useId();
  const descriptionId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const pointersRef = useRef<Map<number, Point>>(new Map());
  const gestureRef = useRef({ moved: false, multiTouch: false });

  const [view, setView] = useState<LightboxView>(DEFAULT_LIGHTBOX_VIEW);
  const [naturalSize, setNaturalSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [broken, setBroken] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [zoomNotice, setZoomNotice] = useState<string>("");

  const viewRef = useRef(view);
  viewRef.current = view;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Bind a same-URL history entry while the full-screen viewer is open so
  // Android system Back (hardware/gesture) closes the viewer in-place instead
  // of navigating away from the conversation or exiting the browser.
  useEffect(() => {
    if (typeof window === "undefined" || !window.history?.pushState) return;
    activeLightboxHistoryCount += 1;
    const existingToken = readLightboxHistoryToken(window.history.state);
    let token = existingToken;
    if (token === null) {
      token = ++nextLightboxHistoryToken;
      const prev =
        typeof window.history.state === "object" &&
        window.history.state !== null
          ? (window.history.state as Record<string, unknown>)
          : {};
      try {
        window.history.pushState(
          { ...prev, [LIGHTBOX_HISTORY_KEY]: token },
          "",
          window.location.href,
        );
      } catch {
        activeLightboxHistoryCount -= 1;
        return;
      }
    }
    let closedByPopState = false;
    const handlePopState = () => {
      if (readLightboxHistoryToken(window.history.state) === token) return;
      closedByPopState = true;
      onCloseRef.current();
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      activeLightboxHistoryCount = Math.max(0, activeLightboxHistoryCount - 1);
      if (closedByPopState) return;
      // Defer popping the entry by one macrotask so React StrictMode remounts
      // or immediate reopen can reuse it without racing an async popstate.
      const closingToken = token;
      window.setTimeout(() => {
        if (
          activeLightboxHistoryCount === 0 &&
          readLightboxHistoryToken(window.history.state) === closingToken
        ) {
          window.history.back();
        }
      }, 0);
    };
  }, []);

  useLayoutEffect(() => {
    const node = canvasRef.current;
    if (!node) return;
    node.style.transform = `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`;
  }, [view]);

  useEffect(() => {
    setView(DEFAULT_LIGHTBOX_VIEW);
    setNaturalSize(null);
    setBroken(false);
    setZoomNotice("");
  }, [src]);

  const effectiveAlt = honestImageLabel(alt, name);
  const distinctAlt =
    alt?.trim() && alt.trim() !== name.trim() ? alt.trim() : null;
  const unavailable = Boolean(loadError) || broken || (!loading && !src);

  const readBounds = useCallback((): LightboxBounds => {
    const stage = stageRef.current;
    const img = imageRef.current;
    const stageWidth = stage?.clientWidth ?? window.innerWidth;
    const stageHeight = stage?.clientHeight ?? window.innerHeight;
    // Use unscaled layout box (offsetWidth/Height) so scale transforms never
    // feed back into the base size calculation.
    const imageWidth = img?.offsetWidth || stageWidth;
    const imageHeight = img?.offsetHeight || stageHeight;
    return { stageWidth, stageHeight, imageWidth, imageHeight };
  }, []);

  const stagePointFromClient = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: clientX - (rect.left + rect.width / 2),
        y: clientY - (rect.top + rect.height / 2),
      };
    },
    [],
  );

  // Re-clamp pan offset whenever the viewport or stage resizes (orientation flip).
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      setView((current) => clampLightboxView(current, readBounds()));
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [readBounds]);

  // Prevent browser page zoom / background scroll during wheel or multi-touch
  // gestures over the stage. Toolbar buttons live outside the stage.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent) => {
      if (unavailable || loading) return;
      event.preventDefault();
      const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
      const point = stagePointFromClient(event.clientX, event.clientY);
      setView((current) =>
        zoomAroundPoint(current, current.scale * factor, point, readBounds()),
      );
    };
    const onTouchMove = (event: TouchEvent) => {
      event.preventDefault();
    };
    const onGesture = (event: Event) => {
      event.preventDefault();
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("touchmove", onTouchMove, { passive: false });
    stage.addEventListener("gesturestart", onGesture, { passive: false });
    stage.addEventListener("gesturechange", onGesture, { passive: false });
    return () => {
      stage.removeEventListener("wheel", onWheel);
      stage.removeEventListener("touchmove", onTouchMove);
      stage.removeEventListener("gesturestart", onGesture);
      stage.removeEventListener("gesturechange", onGesture);
    };
  }, [loading, readBounds, stagePointFromClient, unavailable]);

  const applyZoomStep = useCallback(
    (direction: "in" | "out") => {
      if (unavailable || loading) return;
      setView((current) => {
        const next = stepLightboxZoom(current, direction, readBounds());
        setZoomNotice(
          t("Zoom {percent}%", { percent: Math.round(next.scale * 100) }),
        );
        return next;
      });
    },
    [loading, readBounds, t, unavailable],
  );

  const resetZoom = useCallback(() => {
    setView(DEFAULT_LIGHTBOX_VIEW);
    setZoomNotice(t("Zoom {percent}%", { percent: 100 }));
  }, [t]);

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      applyZoomStep("in");
    } else if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      applyZoomStep("out");
    } else if (event.key === "0") {
      event.preventDefault();
      resetZoom();
    } else if (viewRef.current.scale > MIN_ZOOM + 0.001) {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setView((c) => panLightboxView(c, KEYBOARD_PAN_STEP, 0, readBounds()));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setView((c) => panLightboxView(c, -KEYBOARD_PAN_STEP, 0, readBounds()));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setView((c) => panLightboxView(c, 0, KEYBOARD_PAN_STEP, readBounds()));
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setView((c) => panLightboxView(c, 0, -KEYBOARD_PAN_STEP, readBounds()));
      }
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (unavailable || loading) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const stage = stageRef.current;
    if (!stage) return;
    const point = stagePointFromClient(event.clientX, event.clientY);
    pointersRef.current.set(event.pointerId, point);
    if (pointersRef.current.size === 1) {
      gestureRef.current = { moved: false, multiTouch: false };
    } else {
      gestureRef.current.multiTouch = true;
    }
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events in tests may not have an active browser pointer.
    }
    setInteracting(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current;
    const prev = pointers.get(event.pointerId);
    if (!prev) return;
    const curr = stagePointFromClient(event.clientX, event.clientY);

    if (pointers.size >= 2) {
      const entries = [...pointers.entries()];
      const otherEntry = entries.find(([id]) => id !== event.pointerId);
      if (!otherEntry) return;
      const other = otherEntry[1];
      pointers.set(event.pointerId, curr);
      gestureRef.current.moved = true;
      gestureRef.current.multiTouch = true;
      setView((current) =>
        pinchLightboxView(current, prev, other, curr, other, readBounds()),
      );
      return;
    }

    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    if (!gestureRef.current.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
      return;
    }
    gestureRef.current.moved = true;
    pointers.set(event.pointerId, curr);
    if (viewRef.current.scale > MIN_ZOOM + 0.001) {
      setView((current) => panLightboxView(current, dx, dy, readBounds()));
    }
  };

  const endPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    try {
      stageRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore release failures for already-released synthetic pointers.
    }
    if (pointers.size === 0) {
      setInteracting(false);
    }
  };

  const handleDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (unavailable || loading) return;
    const point = stagePointFromClient(event.clientX, event.clientY);
    setView((current) => {
      const next =
        current.scale > MIN_ZOOM + 0.05
          ? DEFAULT_LIGHTBOX_VIEW
          : zoomAroundPoint(current, DOUBLE_TAP_ZOOM, point, readBounds());
      setZoomNotice(
        t("Zoom {percent}%", { percent: Math.round(next.scale * 100) }),
      );
      return next;
    });
  };

  const zoomPercent = Math.round(view.scale * 100);
  const canZoomOut = !unavailable && !loading && view.scale > MIN_ZOOM + 0.001;
  const canZoomIn = !unavailable && !loading && view.scale < MAX_ZOOM - 0.001;
  const isZoomed = view.scale > MIN_ZOOM + 0.001;

  const dimensionsLabel = naturalSize
    ? `${naturalSize.width} × ${naturalSize.height}`
    : null;
  const metaParts = [distinctAlt, dimensionsLabel].filter(Boolean);

  return (
    <ModalSurface
      backdropClassName={styles.backdrop ?? ""}
      dialogClassName={styles.dialog ?? ""}
      labelledBy={titleId}
      describedBy={descriptionId}
      initialFocusRef={closeButtonRef}
      onEscape={onClose}
      onKeyDown={handleDialogKeyDown}
    >
      <header className={styles.header}>
        <div className={styles.identity}>
          <h2 id={titleId} className={styles.title} translate="no" title={name}>
            {name}
          </h2>
          {metaParts.length > 0 ? (
            <p className={styles.meta} title={metaParts.join(" · ")}>
              {metaParts.join(" · ")}
            </p>
          ) : null}
        </div>
        <button
          ref={closeButtonRef}
          type="button"
          className={styles.button}
          aria-label={t("Close image viewer")}
          onClick={onClose}
        >
          {t("Close")}
        </button>
      </header>

      <div
        ref={stageRef}
        className={styles.stage}
        role="region"
        tabIndex={0}
        aria-label={t("Image viewer: {label}", { label: effectiveAlt })}
        data-image-lightbox-stage=""
        data-zoom-percent={zoomPercent}
        data-pannable={isZoomed ? "true" : "false"}
        data-dragging={interacting && isZoomed ? "true" : "false"}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onClick={(event) => {
          if (
            event.target === stageRef.current &&
            !gestureRef.current.moved &&
            !gestureRef.current.multiTouch
          ) {
            onClose();
          }
        }}
        onDoubleClick={handleDoubleClick}
      >
        {loading ? (
          <div className={styles.statusCard} role="status">
            <p>{t("Loading preview…")}</p>
          </div>
        ) : unavailable ? (
          <div className={styles.statusCard} role="alert">
            <p>{loadError || t(BROKEN_IMAGE_COPY)}</p>
          </div>
        ) : (
          <figure className={styles.figure}>
            <div
              ref={canvasRef}
              className={styles.canvas}
              data-image-lightbox-canvas=""
              data-interacting={interacting ? "true" : "false"}
            >
              <img
                ref={imageRef}
                className={
                  svgSurface
                    ? `${styles.image} ${styles.svgSurface}`
                    : styles.image
                }
                src={src!}
                alt={effectiveAlt}
                decoding="async"
                draggable={false}
                onLoad={(event) => {
                  const node = event.currentTarget;
                  if (node.naturalWidth > 0 && node.naturalHeight > 0) {
                    setNaturalSize({
                      width: node.naturalWidth,
                      height: node.naturalHeight,
                    });
                  }
                }}
                onError={() => setBroken(true)}
              />
            </div>
            <figcaption id={descriptionId} className={styles.srOnly}>
              {dimensionsLabel
                ? t("{label} ({width} by {height} pixels)", {
                    label: effectiveAlt,
                    width: naturalSize!.width,
                    height: naturalSize!.height,
                  })
                : effectiveAlt}
            </figcaption>
          </figure>
        )}
        {unavailable || loading ? (
          <span id={descriptionId} className={styles.srOnly}>
            {effectiveAlt}
          </span>
        ) : null}
        <span className={styles.srOnly} role="status" aria-live="polite">
          {zoomNotice}
        </span>
      </div>

      {downloadError ? (
        <div className={styles.errorBanner} role="alert" title={downloadError}>
          {t("The download did not finish. Try again.")}
        </div>
      ) : null}

      <footer className={styles.footer}>
        <div
          className={styles.zoomGroup}
          role="group"
          aria-label={t("Zoom controls")}
        >
          <button
            type="button"
            className={styles.button}
            disabled={!canZoomOut}
            aria-label={t("Zoom out")}
            onClick={() => applyZoomStep("out")}
          >
            <span aria-hidden="true">−</span>
          </button>
          <button
            type="button"
            className={`${styles.button} ${styles.zoomValue}`}
            disabled={!isZoomed}
            aria-label={t("{percent}%, reset zoom", { percent: zoomPercent })}
            onClick={resetZoom}
          >
            {zoomPercent}%
          </button>
          <button
            type="button"
            className={styles.button}
            disabled={!canZoomIn}
            aria-label={t("Zoom in")}
            onClick={() => applyZoomStep("in")}
          >
            <span aria-hidden="true">+</span>
          </button>
        </div>
        {onDownload ? (
          <button
            type="button"
            className={styles.button}
            disabled={!canDownload}
            aria-label={t("Download {name}", { name })}
            onClick={onDownload}
          >
            {downloading ? t("Downloading…") : t("Download")}
          </button>
        ) : null}
      </footer>
    </ModalSurface>
  );
}

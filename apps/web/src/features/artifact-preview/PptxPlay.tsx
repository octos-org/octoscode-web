import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { ChevronDownIcon, CloseIcon } from "../../ui/Icon.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { svgProps } from "../../ui/svg-props.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  moveShow,
  slideKey,
  type DeckInfo,
  type Position,
} from "./deck-playback.ts";
import { staticAssetDirectory } from "./static-assets.ts";
import styles from "./PptxPlay.module.css";

export function PptxPlay({
  blob,
  renderTrigger,
}: {
  blob: Blob;
  renderTrigger?: ((play: () => void) => ReactNode) | undefined;
}) {
  const t = useUiText();
  const [playing, setPlaying] = useState(false);
  const screen = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    // Leave native fullscreen before removing the modal, so the browser
    // does not discard focus after ModalSurface restores it to Play.
    if (screen.current && document.fullscreenElement === screen.current) {
      void document.exitFullscreen().catch(() => setPlaying(false));
    } else {
      setPlaying(false);
    }
  }, []);

  const play = () => {
    // Keep fullscreen within the button's user gesture. If the browser
    // declines, the same stage already fills the window.
    flushSync(() => setPlaying(true));
    void screen.current?.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <>
      {renderTrigger ? (
        renderTrigger(play)
      ) : (
        <button
          className={styles.play}
          type="button"
          onClick={play}
          aria-haspopup="dialog"
        >
          <svg {...svgProps(14, "0 0 16 16", undefined)}>
            <path d="M4 2.5v11L13 8Z" fill="currentColor" />
          </svg>
          {t("Play")}
        </button>
      )}
      {playing && <Presentation blob={blob} screen={screen} close={close} />}
    </>
  );
}

type Message =
  | ({ kind: "ready" } & DeckInfo)
  | {
      kind: "frame";
      id: number;
      width: number;
      height: number;
      pixels: Uint8ClampedArray<ArrayBuffer>;
    }
  | { kind: "error" };

function Presentation({
  blob,
  screen,
  close,
}: {
  blob: Blob;
  screen: RefObject<HTMLDivElement | null>;
  close: () => void;
}) {
  const t = useUiText();
  const title = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  const worker = useRef<Worker | null>(null);
  const request = useRef(0);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const wheelLockUntil = useRef(0);
  const [deck, setDeck] = useState<DeckInfo>();
  const [failed, setFailed] = useState(false);
  const [current, setCurrent] = useState<Position>({ position: 0, step: 0 });
  const [width, setWidth] = useState(0);
  const [painted, setPainted] = useState(0);
  const [controls, setControls] = useState(true);
  const hideTimer = useRef<number | undefined>(undefined);
  const slide = deck?.slides[current.position];
  const previous = deck && moveShow(deck, current, -1);
  const next = deck && moveShow(deck, current, 1);

  function reveal() {
    setControls(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setControls(false), 2500);
  }

  useEffect(() => {
    // Escape can be consumed by native fullscreen before the keyboard event.
    const exit = () => {
      if (!document.fullscreenElement) close();
    };
    document.addEventListener("fullscreenchange", exit);
    reveal();
    return () => {
      window.clearTimeout(hideTimer.current);
      document.removeEventListener("fullscreenchange", exit);
    };
  }, [close]);

  useEffect(() => {
    let renderer: Worker;
    try {
      renderer = new Worker(
        new URL("worker.js", staticAssetDirectory("deck")),
        {
          type: "module",
          name: "DeckCraft",
        },
      );
    } catch {
      setFailed(true);
      return;
    }
    worker.current = renderer;
    const fail = () => {
      setFailed(true);
      renderer.terminate();
      worker.current = null;
    };
    renderer.onerror = fail;
    renderer.onmessageerror = fail;
    renderer.onmessage = ({ data }: MessageEvent<Message>) => {
      if (data.kind === "error") return fail();
      if (data.kind === "ready") {
        setDeck(data);
        return;
      }
      const target = canvas.current;
      if (!target || request.current !== data.id) return;
      target.width = data.width;
      target.height = data.height;
      const context = target.getContext("2d");
      if (!context) return fail();
      context.putImageData(
        new ImageData(data.pixels, data.width, data.height),
        0,
        0,
      );
      setPainted(data.id);
    };
    renderer.postMessage({ kind: "open", blob });
    return () => {
      worker.current = null;
      renderer.terminate();
    };
  }, [blob]);

  useEffect(() => {
    if (!deck) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      const fitted = Math.min(width, height * deck.aspect);
      if (fitted)
        setWidth(Math.min(2560, Math.ceil(fitted * window.devicePixelRatio)));
    });
    observer.observe(canvas.current!);
    return () => observer.disconnect();
  }, [deck]);

  useEffect(() => {
    if (!slide || !width) return;
    const id = ++request.current;
    const frame = requestAnimationFrame(() => {
      worker.current?.postMessage({
        kind: "draw",
        id,
        slide: slide.index,
        step: current.step,
        width,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [slide, current, width]);

  useEffect(() => {
    // Only advance automatically if the author recorded a slide timing.
    if (
      !deck ||
      !slide ||
      !painted ||
      painted !== request.current ||
      slide.delay === undefined ||
      failed
    )
      return;
    const timer = window.setTimeout(
      () => {
        const to = moveShow(deck, current, 1);
        if (to) setCurrent(to);
        else close();
      },
      Math.max(250, slide.delay),
    );
    return () => window.clearTimeout(timer);
  }, [close, current, deck, slide, painted, failed, width]);

  function goTo(to: Position) {
    // Focus the stage before a first/last-page arrow becomes disabled.
    // Otherwise the browser sends the next key to the underlying page.
    screen.current?.focus();
    setCurrent(to);
  }

  function move(direction: 1 | -1) {
    if (!deck || failed) return;
    const to = direction === 1 ? next : previous;
    if (to) goTo(to);
    else if (direction === 1) close();
  }

  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.dialog!}
      initialFocusRef={screen}
      labelledBy={title}
      onEscape={close}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || !deck || failed)
          return;
        if (
          (event.key === " " || event.key === "Enter") &&
          event.target instanceof HTMLButtonElement
        )
          return;
        const delta = slideKey(event.key);
        if (delta) move(delta);
        else if (event.key === "Home") goTo({ position: 0, step: 0 });
        else if (event.key === "End")
          goTo({ position: deck.slides.length - 1, step: 0 });
        else return;
        event.preventDefault();
        event.stopPropagation();
        reveal();
      }}
    >
      <div
        ref={screen}
        className={styles.screen}
        tabIndex={-1}
        data-controls={controls || failed || !painted}
        onPointerMove={reveal}
        onFocus={reveal}
        onWheel={(event) => {
          if (!deck || failed) return;
          const now = Date.now();
          if (now < wheelLockUntil.current) return;
          const primary =
            Math.abs(event.deltaY) >= Math.abs(event.deltaX)
              ? event.deltaY
              : event.deltaX;
          if (Math.abs(primary) < 28) return;
          wheelLockUntil.current = now + 320;
          move(primary > 0 ? 1 : -1);
          reveal();
        }}
      >
        <h2 id={title} className={styles.srOnly}>
          {t("Play presentation")}
        </h2>
        <canvas
          ref={canvas}
          className={styles.canvas}
          aria-label={t("Slide {number}", { number: current.position + 1 })}
          role="img"
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            pointer.current = { x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
            screen.current?.focus();
            reveal();
          }}
          onPointerCancel={() => {
            pointer.current = null;
          }}
          onPointerUp={(event) => {
            if (!event.isPrimary || pointer.current === null) return;
            const dx = event.clientX - pointer.current.x;
            const dy = event.clientY - pointer.current.y;
            pointer.current = null;
            const bounds = event.currentTarget.getBoundingClientRect();
            const left = event.clientX < bounds.left + bounds.width * 0.25;
            if (Math.abs(dx) > 36 || Math.abs(dy) > 36) {
              const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
              move(delta > 0 ? -1 : 1);
            } else {
              move(left ? -1 : 1);
            }
          }}
        />
        {(!painted || failed) && (
          <div className={styles.status} role="status">
            {failed
              ? t(
                  "Could not play this presentation. Download the file to open it locally.",
                )
              : t("Preparing slides…")}
          </div>
        )}
        <div className={styles.controls}>
          {deck && !failed && (
            <>
              <button
                type="button"
                disabled={!previous}
                aria-label={t("Previous slide")}
                data-tip={t("Previous slide")}
                data-tip-side="top"
                onClick={() => move(-1)}
              >
                <ChevronDownIcon className={styles.prev} size={17} />
              </button>
              <span aria-live="polite">
                {current.position + 1} / {deck.slides.length}
              </span>
              <button
                type="button"
                disabled={!next}
                aria-label={t("Next slide")}
                data-tip={t("Next slide")}
                data-tip-side="top"
                onClick={() => move(1)}
              >
                <ChevronDownIcon className={styles.next} size={17} />
              </button>
            </>
          )}
          <button
            type="button"
            aria-label={t("Exit presentation")}
            data-tip={t("Exit presentation")}
            data-tip-side="top"
            onClick={close}
          >
            <CloseIcon size={17} />
          </button>
        </div>
      </div>
    </ModalSurface>
  );
}

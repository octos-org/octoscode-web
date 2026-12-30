import { useEffect, useRef, useState } from "react";
import { svgProps } from "../../ui/svg-props.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import type { DeckInfo } from "./deck-playback.ts";
import { PptxPlay } from "./PptxPlay.tsx";
import { staticAssetDirectory } from "./static-assets.ts";
import styles from "./PptxDeckCover.module.css";

type WorkerMessage =
  | ({ kind: "ready" } & DeckInfo)
  | {
      kind: "frame";
      id: number;
      width: number;
      height: number;
      pixels: Uint8ClampedArray<ArrayBuffer>;
    }
  | { kind: "error" };

/**
 * Renders the first slide of a `.pptx` deck via the bundled DeckCraft worker,
 * terminates the worker immediately after painting, and lets the user launch
 * full-screen playback in one click.
 */
export function PptxDeckCover({
  blob,
  name,
  compact = false,
}: {
  blob: Blob;
  name: string;
  compact?: boolean;
}) {
  const t = useUiText();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [meta, setMeta] = useState<{
    aspect: number;
    slideCount: number;
  } | null>(null);
  const [painted, setPainted] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (typeof Worker === "undefined") {
      setFailed(true);
      return;
    }
    let active = true;
    let renderer: Worker;
    setPainted(false);
    setFailed(false);
    setMeta(null);
    try {
      renderer = new Worker(
        new URL("worker.js", staticAssetDirectory("deck")),
        {
          type: "module",
          name: "DeckCraftCover",
        },
      );
    } catch {
      setFailed(true);
      return;
    }
    const stop = () => {
      renderer.terminate();
    };
    const fail = () => {
      stop();
      if (active) setFailed(true);
    };
    renderer.onerror = fail;
    renderer.onmessageerror = fail;
    renderer.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (!active) return;
      if (data.kind === "error") {
        fail();
        return;
      }
      if (data.kind === "ready") {
        const first = data.slides[0];
        if (!first) {
          fail();
          return;
        }
        setMeta({
          aspect: data.aspect > 0 ? data.aspect : 16 / 9,
          slideCount: data.slides.length,
        });
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        renderer.postMessage({
          kind: "draw",
          id: 1,
          slide: first.index,
          step: 0,
          width: Math.round((compact ? 480 : 760) * dpr),
        });
        return;
      }
      if (data.kind === "frame" && data.id === 1) {
        const target = canvasRef.current;
        if (target) {
          target.width = data.width;
          target.height = data.height;
          const ctx = target.getContext("2d");
          if (ctx) {
            ctx.putImageData(
              new ImageData(data.pixels, data.width, data.height),
              0,
              0,
            );
            setPainted(true);
          } else {
            setFailed(true);
          }
        }
        stop();
      }
    };
    renderer.postMessage({ kind: "open", blob });
    return () => {
      active = false;
      stop();
    };
  }, [blob, compact]);

  useEffect(() => {
    const button = buttonRef.current;
    if (!button) return;
    button.style.setProperty("--deck-aspect", `${meta?.aspect ?? 16 / 9}`);
  }, [meta?.aspect]);

  if (failed) return null;

  return (
    <PptxPlay
      blob={blob}
      renderTrigger={(play) => (
        <button
          ref={buttonRef}
          type="button"
          className={`${styles.coverButton} ${compact ? styles.compact : ""}`}
          aria-haspopup="dialog"
          aria-label={
            name ? `${t("Play presentation")}: ${name}` : t("Play presentation")
          }
          data-tip={t("Play presentation")}
          data-tip-side="top"
          data-pptx-cover="true"
          onClick={play}
        >
          <canvas
            ref={canvasRef}
            className={`${styles.canvas} ${painted ? styles.canvasReady : ""}`}
            aria-hidden="true"
          />
          {!painted && <span className={styles.skeleton} aria-hidden="true" />}
          <span className={styles.scrim} aria-hidden="true">
            {meta ? (
              <span className={styles.badge}>
                {t("Slide outline · {count} slides", {
                  count: meta.slideCount,
                })}
              </span>
            ) : null}
            <span className={styles.playPill}>
              <svg {...svgProps(12, "0 0 16 16", undefined)}>
                <path d="M4 2.5v11L13 8Z" fill="currentColor" />
              </svg>
              {t("Play")}
            </span>
          </span>
        </button>
      )}
    />
  );
}

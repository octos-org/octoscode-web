import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { CodeBlock } from "./CodeBlock.tsx";
import { renderSafeMermaidSvg, type MermaidDiagramKind } from "./mermaid.ts";
import styles from "./MermaidBlock.module.css";

interface MermaidBlockProps {
  code: string;
}

const ZOOM_STEPS = [50, 75, 100, 125, 150, 200, 250] as const;
type ZoomPercent = (typeof ZOOM_STEPS)[number];

const ZOOM_CLASS: Record<ZoomPercent, string> = {
  50: styles.zoom50 ?? "",
  75: styles.zoom75 ?? "",
  100: styles.zoom100 ?? "",
  125: styles.zoom125 ?? "",
  150: styles.zoom150 ?? "",
  200: styles.zoom200 ?? "",
  250: styles.zoom250 ?? "",
};

function readEffectiveTheme(): "light" | "dark" {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "dark" || attr === "light") return attr;
  }
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

function useEffectiveTheme(): "light" | "dark" {
  const [mode, setMode] = useState<"light" | "dark">(readEffectiveTheme);

  useEffect(() => {
    const sync = () => setMode(readEffectiveTheme());
    const observer =
      typeof MutationObserver !== "undefined" && typeof document !== "undefined"
        ? new MutationObserver(sync)
        : null;
    if (observer && typeof document !== "undefined") {
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }
    const media =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    media?.addEventListener("change", sync);
    return () => {
      observer?.disconnect();
      media?.removeEventListener("change", sync);
    };
  }, []);

  return mode;
}

function diagramKindLabel(
  kind: MermaidDiagramKind,
  t: (text: string) => string,
): string {
  switch (kind) {
    case "flowchart":
      return t("Flowchart");
    case "sequence":
      return t("Sequence diagram");
    case "state":
      return t("State diagram");
    case "class":
      return t("Class diagram");
    case "er":
      return t("ER diagram");
    case "xychart":
      return t("Chart");
    default:
      return "Mermaid";
  }
}

export function MermaidBlock({ code }: MermaidBlockProps) {
  const t = useUiText();
  const mode = useEffectiveTheme();
  const trimmed = code.endsWith("\n") ? code.slice(0, -1) : code;
  const rendered = useMemo(
    () => renderSafeMermaidSvg(trimmed, mode),
    [trimmed, mode],
  );
  const [view, setView] = useState<"diagram" | "source">("diagram");
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(2); // 100%
  const [svgUrl, setSvgUrl] = useState<string | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const renderedSvg = rendered.ok ? rendered.svg : null;
  useEffect(() => {
    if (!renderedSvg) {
      setSvgUrl(null);
      return;
    }
    const blob = new Blob([renderedSvg], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    setSvgUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [renderedSvg]);

  const effectiveView = rendered.ok ? view : "source";
  const label = diagramKindLabel(rendered.kind, t);
  const zoomPercent = ZOOM_STEPS[zoomIndex] ?? 100;

  const copySource = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(trimmed).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  const downloadSvg = () => {
    if (!rendered.ok) return;
    const blob = new Blob([rendered.svg], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${rendered.kind}-diagram.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className={styles.card} data-mermaid-kind={rendered.kind}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.badge}>{label}</span>
          {!rendered.ok ? (
            <span className={styles.statusHint}>
              {t("Showing source (diagram unavailable)")}
            </span>
          ) : null}
        </div>
        <div className={styles.actions}>
          {rendered.ok ? (
            <div className={styles.segmented} role="tablist" aria-label={label}>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveView === "diagram"}
                className={`${styles.segmentButton}${effectiveView === "diagram" ? ` ${styles.segmentActive}` : ""}`}
                onClick={() => setView("diagram")}
              >
                {t("Diagram")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveView === "source"}
                className={`${styles.segmentButton}${effectiveView === "source" ? ` ${styles.segmentActive}` : ""}`}
                onClick={() => setView("source")}
              >
                {t("Code")}
              </button>
            </div>
          ) : null}
          <button
            type="button"
            className={styles.actionButton}
            onClick={copySource}
          >
            {copied ? t("Copied") : t("Copy")}
          </button>
          {rendered.ok ? (
            <>
              <button
                type="button"
                className={styles.actionButton}
                onClick={downloadSvg}
              >
                {t("Download SVG")}
              </button>
              <button
                type="button"
                className={styles.actionButton}
                onClick={() => {
                  setZoomIndex(2);
                  setFullscreen(true);
                }}
              >
                {t("Full screen")}
              </button>
            </>
          ) : null}
        </div>
      </div>

      {effectiveView === "diagram" && svgUrl ? (
        <div className={styles.canvas}>
          <button
            type="button"
            className={styles.diagramTrigger}
            aria-label={`${t("Full screen")} — ${label}`}
            onClick={() => {
              setZoomIndex(2);
              setFullscreen(true);
            }}
          >
            <img
              className={styles.diagramImage}
              src={svgUrl}
              alt={label}
              decoding="async"
            />
          </button>
        </div>
      ) : (
        <div className={styles.sourceWrap}>
          <CodeBlock code={code} language="mermaid" />
        </div>
      )}

      {fullscreen && svgUrl ? (
        <ModalSurface
          backdropClassName={styles.fullscreenBackdrop ?? ""}
          dialogClassName={styles.fullscreenDialog ?? ""}
          labelledBy={titleId}
          initialFocusRef={closeButtonRef}
          closeOnBackdrop
          hidesBackground
          onEscape={() => setFullscreen(false)}
        >
          <div className={styles.fullscreenHeader}>
            <h2 id={titleId} className={styles.fullscreenTitle}>
              {label}
            </h2>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.actionButton}
                disabled={zoomIndex <= 0}
                onClick={() =>
                  setZoomIndex((current) => Math.max(0, current - 1))
                }
                aria-label={t("Zoom out")}
              >
                −
              </button>
              <span className={styles.zoomLabel}>{zoomPercent}%</span>
              <button
                type="button"
                className={styles.actionButton}
                disabled={zoomIndex >= ZOOM_STEPS.length - 1}
                onClick={() =>
                  setZoomIndex((current) =>
                    Math.min(ZOOM_STEPS.length - 1, current + 1),
                  )
                }
                aria-label={t("Zoom in")}
              >
                +
              </button>
              <button
                type="button"
                className={styles.actionButton}
                onClick={() => setZoomIndex(2)}
              >
                {t("Reset zoom")}
              </button>
              <button
                type="button"
                className={styles.actionButton}
                onClick={downloadSvg}
              >
                {t("Download SVG")}
              </button>
              <button
                ref={closeButtonRef}
                type="button"
                className={styles.actionButton}
                onClick={() => setFullscreen(false)}
              >
                {t("Close")}
              </button>
            </div>
          </div>
          <div className={styles.fullscreenBody}>
            <img
              className={`${styles.fullscreenImage} ${ZOOM_CLASS[zoomPercent]}`}
              src={svgUrl}
              alt={label}
              decoding="async"
            />
          </div>
        </ModalSurface>
      ) : null}
    </div>
  );
}

import { useEffect, useId, useRef, useState } from "react";
import type { CitationRef } from "@octos-org/octoscode-client/protocol";
import { FileIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./CitationChip.module.css";

interface CitationChipProps {
  citation: CitationRef;
  onSelect?: ((citation: CitationRef) => void) | undefined;
}

function findClippingRect(el: HTMLElement): {
  top: number;
  bottom: number;
  left: number;
  right: number;
} {
  let top = 0;
  let left = 0;
  let right = window.innerWidth;
  let bottom = window.innerHeight;
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body) {
    const cs = globalThis.getComputedStyle(cur);
    const ox = cs.overflowX;
    const oy = cs.overflowY;
    const clipsPaint =
      cs.contentVisibility === "auto" ||
      cs.contentVisibility === "hidden" ||
      /\b(paint|content|strict)\b/.test(cs.contain);
    const clipsX =
      clipsPaint ||
      ox === "hidden" ||
      ox === "clip" ||
      ox === "auto" ||
      ox === "scroll";
    const clipsY =
      clipsPaint ||
      oy === "hidden" ||
      oy === "clip" ||
      oy === "auto" ||
      oy === "scroll";
    if (clipsX || clipsY) {
      const r = cur.getBoundingClientRect();
      if (clipsY) {
        top = Math.max(top, r.top);
        bottom = Math.min(bottom, r.bottom);
      }
      if (clipsX) {
        left = Math.max(left, r.left);
        right = Math.min(right, r.right);
      }
    }
    cur = cur.parentElement;
  }
  return { top, bottom, left, right };
}

/**
 * Inline `[N]` citation badge with an instant hover/focus verification preview card
 * and one-click jump to the full Source Verifier.
 */
export function CitationChip({ citation, onSelect }: CitationChipProps) {
  const t = useUiText();
  const tooltipId = useId();
  const chipRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<{
    below: boolean;
    align: "center" | "start" | "end";
  }>({ below: false, align: "center" });
  const timerRef = useRef<number | null>(null);

  const openWithPlacement = () => {
    const el = chipRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const clip = findClippingRect(el);
      const spaceAbove = rect.top - clip.top;
      const spaceBelow = clip.bottom - rect.bottom;
      const below = spaceAbove < 185 && spaceBelow >= spaceAbove;
      const spaceLeft = rect.left - clip.left;
      const spaceRight = clip.right - rect.right;
      const align =
        spaceLeft < 155 && spaceRight >= spaceLeft
          ? "start"
          : spaceRight < 155
            ? "end"
            : "center";
      setPlacement({ below, align });
    }
    setOpen(true);
  };

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const location =
    citation.page !== undefined
      ? t("p. {page}", { page: citation.page })
      : citation.line_start !== undefined
        ? citation.line_end !== undefined &&
          citation.line_end !== citation.line_start
          ? t("Lines {start}-{end}", {
              start: citation.line_start,
              end: citation.line_end,
            })
          : t("Line {line}", { line: citation.line_start })
        : "";

  const scheduleOpen = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(openWithPlacement, 140);
  };

  const closeNow = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setOpen(false);
  };

  return (
    <span
      className={styles.wrap}
      onMouseEnter={scheduleOpen}
      onMouseLeave={closeNow}
    >
      <button
        ref={chipRef}
        type="button"
        className={styles.chip}
        aria-describedby={open ? tooltipId : undefined}
        aria-label={t("Open citation {index}: {title}", {
          index: citation.index,
          title: citation.source_title,
        })}
        onFocus={openWithPlacement}
        onBlur={closeNow}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            event.stopPropagation();
            closeNow();
          }
        }}
        onClick={() => {
          closeNow();
          onSelect?.(citation);
        }}
      >
        {citation.index}
      </button>
      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          className={[
            styles.popover,
            placement.below ? styles.popoverBelow : "",
            placement.align === "start" ? styles.popoverAlignStart : "",
            placement.align === "end" ? styles.popoverAlignEnd : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <span className={styles.popHeader}>
            <span className={styles.popBadge}>[{citation.index}]</span>
            <FileIcon size={13} className={styles.popIcon} />
            <strong className={styles.popTitle}>{citation.source_title}</strong>
            {location ? (
              <span className={styles.popLoc}>{location}</span>
            ) : null}
          </span>
          {citation.quote ? (
            <span className={styles.popQuote}>“{citation.quote}”</span>
          ) : null}
          <span className={styles.popHint}>
            {t("Click to verify in source")}
          </span>
        </span>
      ) : null}
    </span>
  );
}

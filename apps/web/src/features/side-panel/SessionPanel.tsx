import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  clampPanelWidth,
  PANEL_DEFAULT_WIDTH,
  PANEL_MAX_WIDTH,
  PANEL_MIN_WIDTH,
  SESSION_PANEL_TABS,
  type SessionPanelTab,
} from "./panel-layout.ts";
import styles from "./SessionPanel.module.css";

const TAB_LABELS: Record<SessionPanelTab, string> = {
  overview: "Overview",
  files: "Files",
  changes: "Changes",
  outputs: "Outputs",
  instructions: "Instructions",
  sources: "Sources",
  studio: "Studio",
  notes: "Notes",
};

const RESIZE_STEP = 16;

export interface SessionPanelProps {
  /** A column beside the conversation, or a drawer over it on phones. */
  presentation: "column" | "drawer";
  tab: SessionPanelTab;
  width: number;
  /** How wide the panel's container is, so a drag never squeezes the conversation shut. */
  availableWidth: () => number;
  /** A count shown after a tab's name, when it has one. */
  counts: Partial<Record<SessionPanelTab, number>>;
  instructionsAvailable: boolean;
  notebookAvailable?: boolean | undefined;
  /** Only these tabs, in their usual order. */
  only?: readonly SessionPanelTab[] | undefined;
  onTabChange: (tab: SessionPanelTab) => void;
  onWidthChange: (width: number) => void;
  onClose: () => void;
  /** Focus fallback when closing the desktop column panel via keyboard. */
  returnFocusRef?: RefObject<HTMLElement | null> | undefined;
  /** Incremented when the user opens the panel: focus moves to its tab. */
  focusRequest?: number | undefined;
  children: ReactNode;
  className?: string | undefined;
}

/**
 * Overview, Files, Changes and Outputs for the open Session, beside the
 * conversation. Only the selected tab renders; the others cost nothing.
 */
export function SessionPanel(props: SessionPanelProps) {
  const t = useUiText();
  const headingId = useId();
  const tabIds = useId();
  const tabRefs = useRef(new Map<SessionPanelTab, HTMLButtonElement>());
  const columnRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [resizing, setResizing] = useState(false);
  const orderedTabs = props.only ?? SESSION_PANEL_TABS;
  const tabs = orderedTabs.filter(
    (tab) =>
      SESSION_PANEL_TABS.includes(tab) &&
      (tab !== "instructions" || props.instructionsAvailable) &&
      ((tab !== "sources" && tab !== "studio" && tab !== "notes") ||
        Boolean(props.notebookAvailable)),
  );

  useEffect(() => {
    if (props.presentation !== "column") return;
    const active = document.activeElement;
    openerRef.current =
      active instanceof HTMLElement &&
      active !== document.body &&
      !columnRef.current?.contains(active)
        ? active
        : null;
  }, [props.presentation]);

  // T-0868: opening the column panel moves focus to its current tab, so a
  // keyboard user does not tab through the whole page to reach the panel.
  const focusRequest = props.focusRequest ?? 0;
  useEffect(() => {
    if (!focusRequest || props.presentation !== "column") return;
    tabRefs.current.get(props.tab)?.focus();
    // Mount order: refs are registered during this render, before effects.
  }, [focusRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  const closeColumn = () => {
    const opener = openerRef.current;
    const restore =
      opener?.isConnected && !columnRef.current?.contains(opener)
        ? opener
        : props.returnFocusRef?.current;
    if (restore?.isConnected) restore.focus();
    props.onClose();
  };

  const onColumnKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    closeColumn();
  };

  const select = (tab: SessionPanelTab, focus = false) => {
    props.onTabChange(tab);
    if (focus) tabRefs.current.get(tab)?.focus();
  };

  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const index = tabs.indexOf(props.tab);
    const last = tabs.length - 1;
    const next =
      event.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : event.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    select(tabs[next]!, true);
  };

  const resize = (width: number) =>
    props.onWidthChange(clampPanelWidth(width, props.availableWidth()));

  const onResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // The handle sits on the panel's left edge: moving it left widens the panel.
    const width =
      event.key === "ArrowLeft"
        ? props.width + RESIZE_STEP
        : event.key === "ArrowRight"
          ? props.width - RESIZE_STEP
          : event.key === "Home"
            ? PANEL_MIN_WIDTH
            : event.key === "End"
              ? PANEL_MAX_WIDTH
              : null;
    if (width === null) return;
    event.preventDefault();
    resize(width);
  };

  const onResizePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const renderedWidth = Math.round(
      columnRef.current?.getBoundingClientRect().width ?? props.width,
    );
    drag.current = { x: event.clientX, width: renderedWidth };
    setResizing(true);
  };

  const onResizePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    resize(drag.current.width + drag.current.x - event.clientX);
  };

  const endResize = () => {
    drag.current = null;
    setResizing(false);
  };

  const body = (
    <>
      <header className={styles.header}>
        <h2 id={headingId} className="sr-only">
          {t("Session panel")}
        </h2>
        <div className={styles.tabs} role="tablist" aria-labelledby={headingId}>
          {tabs.map((tab) => {
            const selected = tab === props.tab;
            const count = props.counts[tab];
            return (
              <button
                key={tab}
                ref={(element) => {
                  if (element) tabRefs.current.set(tab, element);
                  else tabRefs.current.delete(tab);
                }}
                id={`${tabIds}-${tab}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${tabIds}-panel`}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(tab)}
                onKeyDown={onTabKeyDown}
              >
                {t(TAB_LABELS[tab])}
                {count ? (
                  <span className={styles.count}>
                    <span className="sr-only">, </span>
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <CloseButton
          label={t("Close session panel")}
          onClick={
            props.presentation === "column" ? closeColumn : props.onClose
          }
        />
      </header>
      <div
        id={`${tabIds}-panel`}
        className={styles.body}
        role="tabpanel"
        aria-labelledby={`${tabIds}-${props.tab}`}
        tabIndex={0}
      >
        {props.children}
      </div>
    </>
  );

  if (props.presentation === "drawer") {
    return (
      <ModalSurface
        backdropClassName={styles.backdrop!}
        dialogClassName={styles.drawer!}
        labelledBy={headingId}
        closeOnBackdrop
        onEscape={props.onClose}
      >
        {body}
      </ModalSurface>
    );
  }

  return (
    <aside
      ref={columnRef}
      className={`${styles.column} ${props.className ?? ""}`}
      data-resizing={resizing ? "true" : undefined}
      aria-labelledby={headingId}
      onKeyDown={onColumnKeyDown}
    >
      <div
        className={styles.resizer}
        role="separator"
        aria-orientation="vertical"
        aria-label={t("Resize session panel")}
        aria-valuemin={PANEL_MIN_WIDTH}
        aria-valuemax={PANEL_MAX_WIDTH}
        aria-valuenow={props.width}
        tabIndex={0}
        onKeyDown={onResizeKeyDown}
        onPointerDown={onResizePointerDown}
        onPointerMove={onResizePointerMove}
        onPointerUp={endResize}
        onPointerCancel={endResize}
        onDoubleClick={() => resize(PANEL_DEFAULT_WIDTH)}
      />
      {body}
    </aside>
  );
}

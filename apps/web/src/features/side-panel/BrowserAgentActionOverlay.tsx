import { useLayoutEffect, useRef } from "react";
import type {
  SessionBrowserAgentActionKind,
  SessionBrowserAgentActionState,
  SessionBrowserControlMode,
  SessionBrowserViewport,
} from "@octos-org/octoscode-client/protocol";

import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./BrowserAgentActionOverlay.module.css";

interface BrowserAgentActionOverlayProps {
  action: SessionBrowserAgentActionState | null | undefined;
  viewport: SessionBrowserViewport | null | undefined;
  controlMode: SessionBrowserControlMode | null | undefined;
}

function actionLabelKey(kind: SessionBrowserAgentActionKind): string {
  switch (kind) {
    case "click_at":
      return "Agent clicked";
    case "hover":
      return "Agent hovered";
    case "scroll":
      return "Agent scrolled";
    case "press_key":
      return "Agent pressed key";
    case "type":
      return "Agent typed";
    case "observe":
      return "Agent inspected viewport";
  }
}

export function BrowserAgentActionOverlay({
  action,
  viewport,
  controlMode,
}: BrowserAgentActionOverlayProps) {
  const t = useUiText();
  const markerRef = useRef<HTMLSpanElement | null>(null);

  const visible =
    Boolean(action?.available) &&
    (action?.sequence ?? 0) > 0 &&
    action?.kind != null &&
    controlMode !== "private";

  const showMarker =
    visible &&
    controlMode !== "human" &&
    action?.x != null &&
    action?.y != null &&
    viewport != null &&
    viewport.width > 0 &&
    viewport.height > 0 &&
    action.x >= 0 &&
    action.y >= 0 &&
    action.x <= viewport.width &&
    action.y <= viewport.height;

  const leftPct = showMarker
    ? `${((action!.x as number) / viewport!.width) * 100}%`
    : null;
  const topPct = showMarker
    ? `${((action!.y as number) / viewport!.height) * 100}%`
    : null;

  useLayoutEffect(() => {
    const el = markerRef.current;
    if (!el || !leftPct || !topPct) return;
    el.style.setProperty("--agent-marker-x", leftPct);
    el.style.setProperty("--agent-marker-y", topPct);
  }, [leftPct, topPct]);

  if (!visible || !action || !action.kind) {
    return null;
  }

  const summary = action.label
    ? `${t(actionLabelKey(action.kind))}: ${action.label}`
    : t(actionLabelKey(action.kind));

  return (
    <div
      className={styles.layer}
      data-testid="browser-agent-action-overlay"
      aria-hidden="true"
    >
      {showMarker ? (
        <span
          ref={markerRef}
          className={styles.marker}
          data-kind={action.kind}
          data-testid="browser-agent-action-marker"
        />
      ) : null}
      <span className={styles.chip} data-testid="browser-agent-action-chip">
        <span>{summary}</span>
        {action.maxSteps > 0 ? (
          <span className={styles.steps}>
            {action.stepsUsed}/{action.maxSteps}
          </span>
        ) : null}
      </span>
    </div>
  );
}

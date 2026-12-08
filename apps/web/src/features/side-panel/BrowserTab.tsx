import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  classifySessionBrowserHandoffError,
  classifySessionBrowserRpcError,
  compareBrowserFrameOrder,
  decodeBrowserFrameBytes,
  DEFAULT_MAX_BROWSER_FRAME_BYTES,
  parseSessionBrowserFrame,
  parseSessionBrowserUpdatedEvent,
  parseSessionBrowserWatchEndedEvent,
  readSessionBrowserUnavailableReason,
  SESSION_BROWSER_FRAME_NOTIFICATION,
  SESSION_BROWSER_UPDATED_NOTIFICATION,
  SESSION_BROWSER_WATCH_ENDED_NOTIFICATION,
  type OctosUiClient,
  type SessionBrowserFrame,
  type SessionBrowserInputEvent,
  type SessionBrowserState,
  type SessionBrowserUnavailableReason,
  type SessionBrowserWatchEndReason,
} from "@octos-org/octoscode-client/protocol";
import {
  clampLightboxView,
  DEFAULT_LIGHTBOX_VIEW,
  KEYBOARD_PAN_STEP,
  MAX_ZOOM,
  MIN_ZOOM,
  panLightboxView,
  pinchLightboxView,
  stepLightboxZoom,
  type LightboxBounds,
  type LightboxView,
  type Point,
} from "../artifact-preview/image-lightbox-view.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import { BrowserAgentActionOverlay } from "./BrowserAgentActionOverlay.tsx";
import { BrowserControlBar } from "./BrowserControlBar.tsx";
import {
  browserHandoffErrorMessageKey,
  browserUnavailableMessageKey,
  browserWatchEndMessageKey,
  computeBrowserFreshness,
  readBrowserDeniedInfo,
} from "./browser-viewer.ts";
import styles from "./BrowserTab.module.css";

export interface BrowserTabProps {
  client: Pick<
    OctosUiClient,
    "watchSessionBrowser" | "unwatchSessionBrowser" | "subscribeNotifications"
  > &
    Partial<
      Pick<
        OctosUiClient,
        | "readSessionBrowser"
        | "takeSessionBrowserControl"
        | "heartbeatSessionBrowserControl"
        | "returnSessionBrowserControl"
        | "resumeSessionBrowserControl"
        | "sendSessionBrowserInput"
        | "setSessionBrowserRememberLogin"
        | "forgetSessionBrowser"
        | "checkSessionBrowserEffect"
      >
    >;
  sessionRef: string;
  connected: boolean;
  authorityKey: string;
  initialState: SessionBrowserState | null;
  initialDeniedReason?: "denied" | "access_revoked" | null | undefined;
  initialDeniedDetail?: string | null | undefined;
  handoffSupported?: boolean | undefined;
  effectsSupported?: boolean | undefined;
  onStateChange?: ((state: SessionBrowserState) => void) | undefined;
  onAccessEnded?:
    ((reason: SessionBrowserWatchEndReason | "denied") => void) | undefined;
}

interface DisplayedFrame {
  url: string;
  browserGeneration: number;
  pageGeneration: number;
  sequence: number;
  viewport: { width: number; height: number };
  capturedAt: string;
  origin: string | null;
}

type FramePosition = Pick<
  SessionBrowserFrame,
  "browserGeneration" | "pageGeneration" | "sequence"
>;

export default function BrowserTab({
  client,
  sessionRef,
  connected,
  authorityKey,
  initialState,
  initialDeniedReason = null,
  initialDeniedDetail = null,
  handoffSupported = false,
  effectsSupported = false,
  onStateChange,
  onAccessEnded,
}: BrowserTabProps) {
  const t = useUiText();
  const statusDescId = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  const [browserState, setBrowserState] = useState<SessionBrowserState | null>(
    initialState,
  );
  const [watching, setWatching] = useState(false);
  const [watchError, setWatchError] = useState<"other" | "viewer_limit" | null>(
    null,
  );
  const [endedReason, setEndedReason] = useState<
    SessionBrowserWatchEndReason | "denied" | null
  >(initialDeniedReason);
  const [deniedDetail, setDeniedDetail] = useState<string | null>(
    initialDeniedDetail,
  );
  const [decodeFailed, setDecodeFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [frame, setFrame] = useState<DisplayedFrame | null>(null);
  const [droppedCount, setDroppedCount] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [view, setView] = useState<LightboxView>(DEFAULT_LIGHTBOX_VIEW);
  const [dragging, setDragging] = useState(false);
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [handoffError, setHandoffError] = useState<string | null>(null);
  const [awaitingFreshFrame, setAwaitingFreshFrame] = useState(false);
  const [refreshAfter, setRefreshAfter] = useState<{
    binding: string;
    watchId: string;
    state: SessionBrowserState | null;
    frame: FramePosition | null;
  } | null>(null);

  const watchIdRef = useRef<string | null>(null);
  const leaseIdRef = useRef<string | null>(null);
  const awaitingSeqRef = useRef<number | null>(null);
  const tapOriginRef = useRef<Point | null>(null);
  const lastStageSizeRef = useRef<{ w: number; h: number } | null>(null);
  const activeUrlRef = useRef<string | null>(null);
  const displayedMetaRef = useRef<FramePosition | null>(null);
  const lastSeqRef = useRef<FramePosition | null>(null);
  const decodingRef = useRef(false);
  const pendingFrameRef = useRef<SessionBrowserFrame | null>(null);
  const maxFrameBytesRef = useRef(DEFAULT_MAX_BROWSER_FRAME_BYTES);
  const sessionBinding = `${authorityKey}:${sessionRef}`;
  const bindingKey = `${sessionBinding}:${attempt}`;
  const mountedBindingRef = useRef(bindingKey);
  const latestStateRef = useRef(browserState);
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;
  const onAccessEndedRef = useRef(onAccessEnded);
  onAccessEndedRef.current = onAccessEnded;

  const pointersRef = useRef<Map<number, Point>>(new Map());
  const dragOriginRef = useRef<Point | null>(null);

  const applyBrowserState = useCallback((next: SessionBrowserState) => {
    latestStateRef.current = next;
    setBrowserState(next);
    onStateChangeRef.current?.(next);
  }, []);

  const revokeUrl = (url: string | null) => {
    if (url) URL.revokeObjectURL(url);
  };

  const clearPicture = useCallback(() => {
    pendingFrameRef.current = null;
    decodingRef.current = false;
    displayedMetaRef.current = null;
    lastSeqRef.current = null;
    revokeUrl(activeUrlRef.current);
    activeUrlRef.current = null;
    setFrame(null);
    setView(DEFAULT_LIGHTBOX_VIEW);
  }, []);

  const readBounds = useCallback((): LightboxBounds => {
    const stage = stageRef.current;
    const img = imageRef.current;
    const stageWidth = stage?.clientWidth || 1;
    const stageHeight = stage?.clientHeight || 1;
    const imageWidth = img?.offsetWidth || stageWidth;
    const imageHeight = img?.offsetHeight || stageHeight;
    return { stageWidth, stageHeight, imageWidth, imageHeight };
  }, []);

  useLayoutEffect(() => {
    const node = imageRef.current;
    if (!node) return;
    node.style.transform = `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`;
  }, [frame?.url, view.scale, view.x, view.y]);

  const decodeAndDisplay = useCallback(
    (incoming: SessionBrowserFrame, bindingKey: string) => {
      if (mountedBindingRef.current !== bindingKey) return;
      if (watchIdRef.current !== incoming.watchId) return;

      const order = compareBrowserFrameOrder(
        incoming,
        displayedMetaRef.current,
      );
      if (order === "older") return;

      // UPCR-2026-R7BCE8E32: sequence gaps within a browser generation count
      // frames dropped by Core for a slow viewer.
      const prevSeq = lastSeqRef.current;
      if (
        prevSeq &&
        prevSeq.browserGeneration === incoming.browserGeneration &&
        incoming.sequence > prevSeq.sequence + 1
      ) {
        const gap = incoming.sequence - prevSeq.sequence - 1;
        setDroppedCount((count) => count + gap);
      }
      if (compareBrowserFrameOrder(incoming, prevSeq) !== "older") {
        const { browserGeneration, pageGeneration, sequence } = incoming;
        lastSeqRef.current = { browserGeneration, pageGeneration, sequence };
      }

      if (order === "new_generation" && displayedMetaRef.current !== null) {
        revokeUrl(activeUrlRef.current);
        activeUrlRef.current = null;
        setFrame(null);
        setView(DEFAULT_LIGHTBOX_VIEW);
      }

      if (decodingRef.current) {
        if (pendingFrameRef.current) {
          setDroppedCount((count) => count + 1);
        }
        pendingFrameRef.current = incoming;
        return;
      }

      const bytes = decodeBrowserFrameBytes(incoming, maxFrameBytesRef.current);
      if (!bytes) {
        clearPicture();
        setDecodeFailed(true);
        return;
      }

      decodingRef.current = true;
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy], { type: incoming.mime });
      const nextUrl = URL.createObjectURL(blob);

      const finish = (committed: boolean) => {
        decodingRef.current = false;
        if (!committed || mountedBindingRef.current !== bindingKey) {
          revokeUrl(nextUrl);
          return;
        }
        if (watchIdRef.current !== incoming.watchId) {
          revokeUrl(nextUrl);
          return;
        }
        const stillCurrent = compareBrowserFrameOrder(
          incoming,
          displayedMetaRef.current,
        );
        if (stillCurrent === "older") {
          revokeUrl(nextUrl);
        } else {
          const prevUrl = activeUrlRef.current;
          activeUrlRef.current = nextUrl;
          displayedMetaRef.current = {
            browserGeneration: incoming.browserGeneration,
            pageGeneration: incoming.pageGeneration,
            sequence: incoming.sequence,
          };
          setDecodeFailed(false);
          setFrame({
            url: nextUrl,
            browserGeneration: incoming.browserGeneration,
            pageGeneration: incoming.pageGeneration,
            sequence: incoming.sequence,
            viewport: incoming.viewport,
            capturedAt: incoming.capturedAt,
            origin: incoming.origin,
          });
          if (
            awaitingSeqRef.current !== null &&
            (incoming.sequence > awaitingSeqRef.current ||
              stillCurrent === "new_generation")
          ) {
            awaitingSeqRef.current = null;
            setAwaitingFreshFrame(false);
          }
          setNowMs(Date.now());
          revokeUrl(prevUrl);
        }
        const queued = pendingFrameRef.current;
        pendingFrameRef.current = null;
        if (queued) {
          decodeAndDisplay(queued, bindingKey);
        }
      };

      const probe = new Image();
      probe.onload = () => finish(true);
      probe.onerror = () => {
        finish(false);
        if (mountedBindingRef.current === bindingKey) {
          clearPicture();
          setDecodeFailed(true);
        }
      };
      probe.src = nextUrl;
    },
    [clearPicture],
  );

  // Immediately clear live canvas & buffered frames on disconnect, session
  // switch, or authority change; re-watch cleanly when connected.
  useEffect(() => {
    mountedBindingRef.current = bindingKey;
    watchIdRef.current = null;
    leaseIdRef.current = null;
    awaitingSeqRef.current = null;
    setAwaitingFreshFrame(false);
    setRefreshAfter((refresh) =>
      refresh?.binding === sessionBinding ? refresh : null,
    );
    setHandoffError(null);
    setDroppedCount(0);
    setWatchError(null);
    setEndedReason(null);
    setDeniedDetail(null);
    setDecodeFailed(false);

    if (!connected) {
      clearPicture();
      setWatching(false);
      return;
    }

    if (initialDeniedReason && attempt === 0) {
      clearPicture();
      setWatching(false);
      setEndedReason(initialDeniedReason);
      setDeniedDetail(initialDeniedDetail);
      return;
    }

    let active = true;
    clearPicture();
    setWatching(true);

    const unsubscribe = client.subscribeNotifications((event) => {
      if (!active || mountedBindingRef.current !== bindingKey) return;
      if (event.method === SESSION_BROWSER_FRAME_NOTIFICATION) {
        const currentWatchId = watchIdRef.current;
        if (!currentWatchId) return;
        const parsed = parseSessionBrowserFrame(
          event.params,
          sessionRef,
          currentWatchId,
        );
        if (!parsed) return;
        decodeAndDisplay(parsed, bindingKey);
      } else if (event.method === SESSION_BROWSER_UPDATED_NOTIFICATION) {
        const currentWatchId = watchIdRef.current;
        if (!currentWatchId) return;
        const parsed = parseSessionBrowserUpdatedEvent(
          event.params,
          sessionRef,
          currentWatchId,
        );
        if (!parsed) return;
        if (parsed.state.limits?.maxFrameBytes) {
          maxFrameBytesRef.current = parsed.state.limits.maxFrameBytes;
        }
        if (!parsed.state.control?.isSelf) {
          leaseIdRef.current = null;
        }
        setDecodeFailed(false);
        applyBrowserState(parsed.state);
        const hidePrivate =
          (parsed.state.control?.mode === "private" &&
            !parsed.state.control.isSelf) ||
          (parsed.state.control?.mode === "paused" &&
            parsed.state.control.resumeRequiresOriginConfirm);
        if (parsed.state.state !== "running" || hidePrivate) {
          clearPicture();
        } else if (
          displayedMetaRef.current &&
          parsed.state.browserGeneration !== null &&
          parsed.state.pageGeneration !== null &&
          (parsed.state.browserGeneration !==
            displayedMetaRef.current.browserGeneration ||
            parsed.state.pageGeneration !==
              displayedMetaRef.current.pageGeneration)
        ) {
          clearPicture();
        }
      } else if (event.method === SESSION_BROWSER_WATCH_ENDED_NOTIFICATION) {
        const currentWatchId = watchIdRef.current;
        if (!currentWatchId) return;
        const parsed = parseSessionBrowserWatchEndedEvent(
          event.params,
          sessionRef,
          currentWatchId,
        );
        if (!parsed) return;
        watchIdRef.current = null;
        clearPicture();
        setEndedReason(parsed.reason);
        onAccessEndedRef.current?.(parsed.reason);
      }
    });

    client.watchSessionBrowser(sessionRef).then(
      (result) => {
        if (!active || mountedBindingRef.current !== bindingKey) {
          void client.unwatchSessionBrowser(result.watchId).catch(() => {});
          return;
        }
        watchIdRef.current = result.watchId;
        maxFrameBytesRef.current =
          result.state.limits?.maxFrameBytes ?? DEFAULT_MAX_BROWSER_FRAME_BYTES;
        applyBrowserState(result.state);
        setWatching(false);
        if (result.state.state !== "running") {
          clearPicture();
        }
      },
      (error: unknown) => {
        if (!active || mountedBindingRef.current !== bindingKey) return;
        setWatching(false);
        clearPicture();
        const kind = classifySessionBrowserRpcError(error);
        if (kind === "denied" || kind === "unknown_session") {
          const denied = readBrowserDeniedInfo(error);
          setEndedReason(denied.reason);
          setDeniedDetail(denied.detail);
          onAccessEndedRef.current?.(denied.reason);
        } else if (kind === "unavailable") {
          const reason = readSessionBrowserUnavailableReason(error);
          applyBrowserState({
            sessionRef,
            state: "unavailable",
            reason,
            browserGeneration: null,
            pageGeneration: null,
            origin: null,
            viewport: null,
            updatedAt: latestStateRef.current?.updatedAt ?? null,
            limits: latestStateRef.current?.limits ?? null,
          });
        } else if (kind === "viewer_limit") {
          setWatchError("viewer_limit");
        } else {
          setWatchError("other");
        }
      },
    );

    return () => {
      active = false;
      unsubscribe();
      const currentWatch = watchIdRef.current;
      watchIdRef.current = null;
      clearPicture();
      if (currentWatch) {
        void client.unwatchSessionBrowser(currentWatch).catch(() => {});
      }
    };
  }, [
    applyBrowserState,
    attempt,
    bindingKey,
    clearPicture,
    client,
    connected,
    decodeAndDisplay,
    initialDeniedDetail,
    initialDeniedReason,
    sessionBinding,
    sessionRef,
  ]);

  // Tick freshness once per second while displaying a live frame so delayed
  // streams visibly degrade to "Delayed frame" instead of faking real-time.
  useEffect(() => {
    if (!connected || !frame) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [connected, frame]);

  const effectiveState = !connected
    ? "disconnected"
    : endedReason
      ? "ended"
      : watchError === "viewer_limit"
        ? "viewer_limit"
        : watchError === "other"
          ? "error"
          : decodeFailed
            ? "decode_failed"
            : (browserState?.state ?? (watching ? "connecting" : "idle"));

  const freshness =
    effectiveState === "running" && frame
      ? computeBrowserFreshness(frame.capturedAt, nowMs)
      : null;

  const isStale = Boolean(freshness?.stale);
  // State carries the current site even when Core hides paused frames. A
  // displayed frame can corroborate it, but cannot replace an unknown site.
  const stateOrigin = browserState?.origin ?? null;
  const frameMatchesState =
    frame !== null &&
    frame.browserGeneration === browserState?.browserGeneration &&
    frame.pageGeneration === browserState.pageGeneration &&
    frame.origin === stateOrigin;
  const displayOrigin = !frame || frameMatchesState ? stateOrigin : null;
  const currentWatchId =
    connected && mountedBindingRef.current === bindingKey
      ? watchIdRef.current
      : null;
  const confirmableOrigin =
    currentWatchId && !isStale && !refreshAfter ? displayOrigin : null;
  useLayoutEffect(() => {
    if (
      refreshAfter &&
      currentWatchId &&
      browserState !== refreshAfter.state &&
      frame &&
      frameMatchesState &&
      displayOrigin &&
      !isStale &&
      (currentWatchId !== refreshAfter.watchId ||
        compareBrowserFrameOrder(frame, refreshAfter.frame) !== "older")
    ) {
      setRefreshAfter(null);
      setHandoffError(null);
    }
  }, [
    browserState,
    currentWatchId,
    displayOrigin,
    frame,
    frameMatchesState,
    isStale,
    refreshAfter,
  ]);
  const viewport = frame?.viewport ?? browserState?.viewport ?? null;
  const zoomPercent = Math.round(view.scale * 100);

  const unavailableReason:
    SessionBrowserUnavailableReason | "capture_failed" | "viewer_limit" | null =
    effectiveState === "viewer_limit"
      ? "viewer_limit"
      : effectiveState === "decode_failed"
        ? "capture_failed"
        : (browserState?.reason ?? null);

  const statusTone =
    effectiveState === "running"
      ? isStale
        ? "stale"
        : "live"
      : effectiveState === "ended" ||
          effectiveState === "error" ||
          effectiveState === "disconnected" ||
          effectiveState === "decode_failed" ||
          (effectiveState === "unavailable" &&
            (browserState?.reason === "crashed" ||
              browserState?.reason === "memory_limit" ||
              browserState?.reason === "storage_limit"))
        ? "error"
        : "neutral";

  const statusHeadline =
    effectiveState === "disconnected"
      ? t("Disconnected")
      : effectiveState === "connecting"
        ? t("Connecting…")
        : effectiveState === "running"
          ? isStale
            ? t("Delayed frame")
            : t("Live")
          : effectiveState === "idle"
            ? t("Idle")
            : effectiveState === "ended"
              ? endedReason === "session_deleted"
                ? t("Session deleted")
                : endedReason === "access_revoked"
                  ? t("Access revoked")
                  : endedReason === "denied"
                    ? t("Access denied")
                    : t("View ended")
              : t("Unavailable");

  const freshnessLabel = freshness
    ? freshness.stale
      ? t("Delayed — last frame {seconds}s ago", {
          seconds: freshness.ageSeconds,
        })
      : freshness.ageSeconds <= 1
        ? t("Updated just now")
        : t("Updated {seconds}s ago", { seconds: freshness.ageSeconds })
    : null;

  const control = handoffSupported ? (browserState?.control ?? null) : null;
  const isController = Boolean(control?.isSelf && leaseIdRef.current);
  const canSendInput =
    isController &&
    Boolean(currentWatchId) &&
    frameMatchesState &&
    !isStale &&
    !awaitingFreshFrame &&
    !refreshAfter &&
    (!(control?.private || control?.resumeRequiresOriginConfirm) ||
      Boolean(confirmableOrigin));
  const hideForPrivacy = Boolean(
    control &&
    ((control.mode === "private" && !control.isSelf) ||
      (control.mode === "paused" && control.resumeRequiresOriginConfirm)),
  );

  // Lease heartbeat while this client holds active browser control.
  useEffect(() => {
    if (!connected || !control?.isSelf || !leaseIdRef.current) return;
    if (!client.heartbeatSessionBrowserControl) return;
    const intervalMs = Math.max(
      2000,
      Math.floor((control.controlLeaseSeconds * 1000) / 3),
    );
    const timer = window.setInterval(() => {
      const leaseId = leaseIdRef.current;
      if (!leaseId || !client.heartbeatSessionBrowserControl) return;
      void client
        .heartbeatSessionBrowserControl(sessionRef, leaseId)
        .catch(() => {
          leaseIdRef.current = null;
        });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    client,
    connected,
    control?.controlLeaseSeconds,
    control?.isSelf,
    sessionRef,
  ]);

  const readCurrentBrowserState = useCallback(() => {
    const watchId = watchIdRef.current;
    if (!watchId || !client.readSessionBrowser) return;
    const previous = latestStateRef.current;
    void client.readSessionBrowser(sessionRef).then(
      (next) => {
        if (
          watchIdRef.current === watchId &&
          latestStateRef.current === previous
        ) {
          applyBrowserState(next);
        }
      },
      () => {
        // Keep waiting for the watch's next state when the read fails.
      },
    );
  }, [applyBrowserState, client, sessionRef]);

  const requestFreshFrameBeforeInput = useCallback(() => {
    if (!control?.isSelf) return;
    awaitingSeqRef.current = displayedMetaRef.current?.sequence ?? -1;
    setAwaitingFreshFrame(true);
    readCurrentBrowserState();
  }, [control?.isSelf, readCurrentBrowserState]);

  // ADR 0023 §2: on mobile rotation/resize, wait for a fresh frame before accepting taps.
  useEffect(() => {
    if (!control?.isSelf) return;
    const onOrient = () => requestFreshFrameBeforeInput();
    window.addEventListener("orientationchange", onOrient);
    const stage = stageRef.current;
    let ro: ResizeObserver | null = null;
    if (stage && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (!rect) return;
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        const prev = lastStageSizeRef.current;
        lastStageSizeRef.current = { w, h };
        if (prev && (Math.abs(prev.w - w) > 8 || Math.abs(prev.h - h) > 8)) {
          requestFreshFrameBeforeInput();
        }
      });
      ro.observe(stage);
    }
    return () => {
      window.removeEventListener("orientationchange", onOrient);
      ro?.disconnect();
    };
  }, [control?.isSelf, requestFreshFrameBeforeInput]);

  const handleHandoffError = useCallback(
    (error: unknown) => {
      if (mountedBindingRef.current !== bindingKey || !watchIdRef.current)
        return;
      const { kind } = classifySessionBrowserHandoffError(error);
      if (kind === "stale_frame" || kind === "origin_mismatch") {
        tapOriginRef.current = null;
        setRefreshAfter({
          binding: sessionBinding,
          watchId: watchIdRef.current,
          state: latestStateRef.current,
          frame: lastSeqRef.current,
        });
        readCurrentBrowserState();
      } else if (kind === "control_not_held") {
        leaseIdRef.current = null;
      }
      setHandoffError(t(browserHandoffErrorMessageKey(kind)));
    },
    [bindingKey, readCurrentBrowserState, sessionBinding, t],
  );

  const handleTakeControl = useCallback(
    (opts: { private: boolean; confirmedOrigin: string | null }) => {
      if (!client.takeSessionBrowserControl) return;
      if (
        opts.private &&
        (!confirmableOrigin || opts.confirmedOrigin !== confirmableOrigin)
      )
        return;
      setHandoffBusy(true);
      setHandoffError(null);
      void client
        .takeSessionBrowserControl(sessionRef, opts)
        .then((res) => {
          leaseIdRef.current = res.leaseId;
          applyBrowserState(res.state);
        })
        .catch(handleHandoffError)
        .finally(() => setHandoffBusy(false));
    },
    [
      applyBrowserState,
      client,
      confirmableOrigin,
      handleHandoffError,
      sessionRef,
    ],
  );

  const handleReturnControl = useCallback(
    (opts: { resume: boolean; confirmedOrigin: string | null }) => {
      const leaseId = leaseIdRef.current;
      if (!leaseId || !client.returnSessionBrowserControl) return;
      if (
        opts.resume &&
        (!confirmableOrigin || opts.confirmedOrigin !== confirmableOrigin)
      )
        return;
      setHandoffBusy(true);
      setHandoffError(null);
      void client
        .returnSessionBrowserControl(sessionRef, leaseId, opts)
        .then((res) => {
          leaseIdRef.current = null;
          applyBrowserState(res.state);
        })
        .catch(handleHandoffError)
        .finally(() => setHandoffBusy(false));
    },
    [
      applyBrowserState,
      client,
      confirmableOrigin,
      handleHandoffError,
      sessionRef,
    ],
  );

  const handleResumeControl = useCallback(
    (confirmedOrigin: string | null) => {
      if (
        !client.resumeSessionBrowserControl ||
        !confirmableOrigin ||
        confirmedOrigin !== confirmableOrigin
      )
        return;
      setHandoffBusy(true);
      setHandoffError(null);
      void client
        .resumeSessionBrowserControl(sessionRef, { confirmedOrigin })
        .then((res) => applyBrowserState(res.state))
        .catch(handleHandoffError)
        .finally(() => setHandoffBusy(false));
    },
    [
      applyBrowserState,
      client,
      confirmableOrigin,
      handleHandoffError,
      sessionRef,
    ],
  );

  const handleSendInput = useCallback(
    (event: SessionBrowserInputEvent) => {
      const leaseId = leaseIdRef.current;
      if (
        !leaseId ||
        !frame ||
        !canSendInput ||
        !client.sendSessionBrowserInput
      ) {
        return;
      }
      setHandoffError(null);
      void client
        .sendSessionBrowserInput({
          sessionRef,
          leaseId,
          browserGeneration: frame.browserGeneration,
          pageGeneration: frame.pageGeneration,
          viewport: frame.viewport,
          event,
        })
        .catch(handleHandoffError);
    },
    [canSendInput, client, frame, handleHandoffError, sessionRef],
  );

  const handleToggleRemember = useCallback(
    (remember: boolean) => {
      if (!client.setSessionBrowserRememberLogin) return;
      setHandoffBusy(true);
      setHandoffError(null);
      void client
        .setSessionBrowserRememberLogin(sessionRef, remember)
        .then((res) => applyBrowserState(res.state))
        .catch(handleHandoffError)
        .finally(() => setHandoffBusy(false));
    },
    [applyBrowserState, client, handleHandoffError, sessionRef],
  );

  const handleForget = useCallback(() => {
    if (!client.forgetSessionBrowser) return;
    setHandoffBusy(true);
    setHandoffError(null);
    void client
      .forgetSessionBrowser(sessionRef)
      .then((res) => {
        leaseIdRef.current = null;
        clearPicture();
        applyBrowserState(res.state);
      })
      .catch(handleHandoffError)
      .finally(() => setHandoffBusy(false));
  }, [applyBrowserState, clearPicture, client, handleHandoffError, sessionRef]);

  const handleCheckEffect = useCallback(() => {
    if (!client.checkSessionBrowserEffect) return;
    setHandoffBusy(true);
    setHandoffError(null);
    void client
      .checkSessionBrowserEffect(sessionRef)
      .then((res) => applyBrowserState(res.state))
      .catch(handleHandoffError)
      .finally(() => setHandoffBusy(false));
  }, [applyBrowserState, client, handleHandoffError, sessionRef]);

  const handleZoom = (direction: "in" | "out") => {
    setView((current) => stepLightboxZoom(current, direction, readBounds()));
    requestFreshFrameBeforeInput();
  };

  const handleResetView = () => {
    setView(DEFAULT_LIGHTBOX_VIEW);
    requestFreshFrameBeforeInput();
  };

  const handleStageKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!frame) return;
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      handleZoom("in");
    } else if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      handleZoom("out");
    } else if (event.key === "0") {
      event.preventDefault();
      handleResetView();
    } else if (view.scale > MIN_ZOOM + 0.001) {
      const dx =
        event.key === "ArrowLeft"
          ? KEYBOARD_PAN_STEP
          : event.key === "ArrowRight"
            ? -KEYBOARD_PAN_STEP
            : 0;
      const dy =
        event.key === "ArrowUp"
          ? KEYBOARD_PAN_STEP
          : event.key === "ArrowDown"
            ? -KEYBOARD_PAN_STEP
            : 0;
      if (dx || dy) {
        event.preventDefault();
        setView((current) => panLightboxView(current, dx, dy, readBounds()));
      }
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!frame) return;
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    if (canSendInput && pointersRef.current.size === 1) {
      tapOriginRef.current = { x: event.clientX, y: event.clientY };
    } else {
      tapOriginRef.current = null;
    }
    if (pointersRef.current.size === 1 && view.scale > MIN_ZOOM + 0.001) {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragOriginRef.current = { x: event.clientX, y: event.clientY };
      setDragging(true);
    } else if (pointersRef.current.size === 2) {
      dragOriginRef.current = null;
      setDragging(false);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const prev = pointersRef.current.get(event.pointerId);
    if (!prev) return;
    const nextPoint = { x: event.clientX, y: event.clientY };
    if (pointersRef.current.size === 2) {
      const entries = [...pointersRef.current.entries()];
      const other = entries.find(([id]) => id !== event.pointerId);
      if (other) {
        const rect = stageRef.current?.getBoundingClientRect();
        const cx = rect ? rect.left + rect.width / 2 : 0;
        const cy = rect ? rect.top + rect.height / 2 : 0;
        const rel = (p: Point): Point => ({ x: p.x - cx, y: p.y - cy });
        setView((current) =>
          pinchLightboxView(
            current,
            rel(prev),
            rel(other[1]),
            rel(nextPoint),
            rel(other[1]),
            readBounds(),
          ),
        );
      }
    } else if (dragOriginRef.current && view.scale > MIN_ZOOM + 0.001) {
      const dx = event.clientX - dragOriginRef.current.x;
      const dy = event.clientY - dragOriginRef.current.y;
      dragOriginRef.current = nextPoint;
      setView((current) => panLightboxView(current, dx, dy, readBounds()));
    }
    pointersRef.current.set(event.pointerId, nextPoint);
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const startTap = tapOriginRef.current;
    tapOriginRef.current = null;
    pointersRef.current.delete(event.pointerId);
    if (
      event.type === "pointerup" &&
      startTap &&
      canSendInput &&
      frame &&
      !dragging &&
      Math.hypot(event.clientX - startTap.x, event.clientY - startTap.y) < 10
    ) {
      const rect = imageRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        const x =
          ((event.clientX - rect.left) / rect.width) * frame.viewport.width;
        const y =
          ((event.clientY - rect.top) / rect.height) * frame.viewport.height;
        if (
          x >= 0 &&
          y >= 0 &&
          x <= frame.viewport.width &&
          y <= frame.viewport.height
        ) {
          handleSendInput({
            kind: "click",
            x: Math.round(x),
            y: Math.round(y),
          });
        }
      }
    }
    if (pointersRef.current.size === 0) {
      dragOriginRef.current = null;
      setDragging(false);
      setView((current) => clampLightboxView(current, readBounds()));
    }
  };

  const frameAlt = displayOrigin
    ? t("Read-only live browser view of {origin}", { origin: displayOrigin })
    : t("Read-only live browser view");

  const canRetryEnded =
    endedReason === "replaced" || endedReason === "server_stopping";

  // A site, lease or error change discards the open confirmation and IME draft.
  const controlBarKey = JSON.stringify([
    bindingKey,
    browserState?.browserGeneration,
    browserState?.pageGeneration,
    confirmableOrigin,
    Boolean(refreshAfter),
    control?.mode,
    control?.isSelf,
  ]);

  return (
    <div className={styles.root}>
      <div className={styles.summary}>
        <div className={styles.statusRow}>
          <div className={styles.badgeGroup} role="status" aria-live="polite">
            <span
              className={styles.dot}
              data-tone={statusTone}
              aria-hidden="true"
            />
            <span className={styles.statusLabel}>{statusHeadline}</span>
          </div>
          <span className={styles.readOnlyTag} data-testid="browser-mode-tag">
            {control?.available
              ? control.isSelf
                ? control.private
                  ? t("Private sign-in")
                  : t("You have control")
                : control.mode === "paused"
                  ? t("Paused")
                  : control.mode === "private"
                    ? t("Private sign-in")
                    : t("Read-only")
              : t("Read-only")}
          </span>
        </div>
        {effectiveState === "running" && displayOrigin ? (
          <p className={styles.origin} data-testid="browser-origin">
            {displayOrigin}
          </p>
        ) : null}
      </div>

      {effectiveState === "running" && control?.available ? (
        <BrowserControlBar
          key={controlBarKey}
          control={control}
          displayOrigin={confirmableOrigin}
          busy={handoffBusy}
          canSendInput={canSendInput}
          awaitingFreshFrame={awaitingFreshFrame}
          errorMessage={handoffError}
          onTake={handleTakeControl}
          onReturn={handleReturnControl}
          onResume={handleResumeControl}
          onInput={handleSendInput}
          onToggleRemember={handleToggleRemember}
          onForget={handleForget}
        />
      ) : null}

      {effectiveState === "running" &&
      browserState?.agentAction?.available &&
      browserState.agentAction.status === "paused" &&
      control?.mode === "paused" ? (
        <div
          className={styles.notice}
          role="status"
          data-testid="browser-agent-step-paused"
        >
          <p className={styles.noticeTitle}>
            {t("Agent paused after reaching the step limit ({used}/{max})", {
              used: browserState.agentAction.stepsUsed,
              max: browserState.agentAction.maxSteps,
            })}
          </p>
          <p>
            {t(
              "Review the page, then take control or resume the task to continue.",
            )}
          </p>
        </div>
      ) : null}

      {effectsSupported && browserState?.effect?.available ? (
        browserState.effect.outcome === "unknown" ? (
          <div
            className={styles.notice}
            data-tone="error"
            role="alert"
            data-testid="browser-effect-unknown"
          >
            <p className={styles.noticeTitle}>{t("Outcome unknown")}</p>
            <p>
              {browserState.effect.unknownOutcomeSummary
                ? t(
                    "The previous browser action may have been sent ({summary}). Check the page before retrying.",
                    { summary: browserState.effect.unknownOutcomeSummary },
                  )
                : t(
                    "The previous browser action may have been sent. Check the page before retrying.",
                  )}
            </p>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={handoffBusy}
              data-testid="browser-effect-check-btn"
              onClick={handleCheckEffect}
            >
              {t("Check page state")}
            </button>
          </div>
        ) : browserState.effect.downloading ? (
          <div
            className={styles.notice}
            role="status"
            data-testid="browser-effect-downloading"
          >
            <p className={styles.noticeTitle}>
              {browserState.effect.downloadFilename
                ? t("Downloading {name}…", {
                    name: browserState.effect.downloadFilename,
                  })
                : t("Downloading file…")}
            </p>
            <p className={styles.meta}>
              {browserState.effect.downloadTotalBytes != null
                ? `${browserState.effect.downloadReceivedBytes} / ${browserState.effect.downloadTotalBytes} B`
                : `${browserState.effect.downloadReceivedBytes} B`}
            </p>
          </div>
        ) : browserState.effect.pendingKind ? (
          <div
            className={styles.notice}
            role="status"
            data-testid="browser-effect-pending"
          >
            <p className={styles.noticeTitle}>
              {browserState.effect.pendingKind === "download"
                ? t("Awaiting approval for file download")
                : t("Awaiting approval for form submission")}
            </p>
          </div>
        ) : null
      ) : null}

      {effectiveState === "disconnected" ? (
        <div className={styles.notice} data-tone="error" role="status">
          <p className={styles.noticeTitle}>
            {t("Disconnected — live view cleared.")}
          </p>
          <p>
            {t(
              "Reconnecting will request fresh authorization and a new frame.",
            )}
          </p>
        </div>
      ) : effectiveState === "connecting" ? (
        <div className={styles.notice} role="status">
          <p>{t("Connecting to session browser…")}</p>
        </div>
      ) : effectiveState === "error" ? (
        <div className={styles.notice} data-tone="error" role="alert">
          <p className={styles.noticeTitle}>
            {t("Could not attach to the session browser.")}
          </p>
          <button
            type="button"
            className={styles.toolButton}
            onClick={() => setAttempt((n) => n + 1)}
          >
            {t("Retry")}
          </button>
        </div>
      ) : effectiveState === "ended" && endedReason ? (
        <div
          className={styles.notice}
          data-tone="error"
          role="alert"
          data-testid="browser-ended-notice"
        >
          <p className={styles.noticeTitle}>
            {t(browserWatchEndMessageKey(endedReason))}
          </p>
          {deniedDetail ? (
            <p className={styles.meta} data-testid="browser-denied-detail">
              {deniedDetail}
            </p>
          ) : null}
          {canRetryEnded ? (
            <button
              type="button"
              className={styles.toolButton}
              onClick={() => setAttempt((n) => n + 1)}
            >
              {t("Retry")}
            </button>
          ) : null}
        </div>
      ) : effectiveState === "unavailable" ||
        effectiveState === "viewer_limit" ||
        effectiveState === "decode_failed" ? (
        <div
          className={styles.notice}
          data-tone={statusTone === "error" ? "error" : "neutral"}
          role={statusTone === "error" ? "alert" : "status"}
        >
          <p className={styles.noticeTitle}>
            {t(browserUnavailableMessageKey(unavailableReason))}
          </p>
          <button
            type="button"
            className={styles.toolButton}
            onClick={() => setAttempt((n) => n + 1)}
          >
            {t("Retry")}
          </button>
        </div>
      ) : effectiveState === "idle" ? (
        <div className={styles.notice} role="status">
          <p className={styles.noticeTitle}>
            {t("No browser running in this session")}
          </p>
          <p>
            {t(
              "When a task opens a page in this session, its read-only view appears here. Opening this tab never starts a browser.",
            )}
          </p>
        </div>
      ) : effectiveState === "running" && hideForPrivacy ? (
        <div
          className={styles.notice}
          role="status"
          data-testid="browser-privacy-shield"
        >
          <p className={styles.noticeTitle}>
            {control?.mode === "paused"
              ? t("Task paused — take control or explicitly resume when ready.")
              : t(
                  "Private sign-in in progress — frames are hidden from other viewers.",
                )}
          </p>
        </div>
      ) : frame ? (
        <figure className={styles.figure}>
          <div
            ref={stageRef}
            className={styles.stage}
            tabIndex={0}
            role="region"
            aria-label={t("Browser viewport (local zoom and pan only)")}
            data-zoomed={view.scale > MIN_ZOOM + 0.001 ? "true" : "false"}
            data-dragging={dragging ? "true" : "false"}
            data-interactive={canSendInput ? "true" : "false"}
            onKeyDown={handleStageKeyDown}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
          >
            <img
              ref={imageRef}
              className={styles.frame}
              src={frame.url}
              alt={frameAlt}
              aria-describedby={statusDescId}
              draggable={false}
            />
            <BrowserAgentActionOverlay
              action={browserState?.agentAction}
              viewport={browserState?.viewport ?? frame.viewport}
              controlMode={control?.mode}
            />
          </div>

          <div
            className={styles.controls}
            role="toolbar"
            aria-label={t("Local view controls")}
          >
            <div className={styles.zoomGroup}>
              <button
                type="button"
                className={styles.toolButton}
                aria-label={t("Zoom out")}
                disabled={view.scale <= MIN_ZOOM + 0.001}
                onClick={() => handleZoom("out")}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 8h10"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
              <span className={styles.zoomValue} data-testid="browser-zoom">
                {zoomPercent}%
              </span>
              <button
                type="button"
                className={styles.toolButton}
                aria-label={t("Zoom in")}
                disabled={view.scale >= MAX_ZOOM - 0.001}
                onClick={() => handleZoom("in")}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M8 3v10M3 8h10"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
              <button
                type="button"
                className={styles.toolButton}
                disabled={
                  view.scale <= MIN_ZOOM + 0.001 && view.x === 0 && view.y === 0
                }
                onClick={handleResetView}
              >
                {t("Reset view")}
              </button>
            </div>
          </div>

          <figcaption id={statusDescId} className={styles.meta}>
            {freshnessLabel ? (
              <span
                className={isStale ? styles.staleWarning : undefined}
                data-testid="browser-freshness"
              >
                {freshnessLabel}
              </span>
            ) : null}
            {viewport ? (
              <span>
                {viewport.width} × {viewport.height}
              </span>
            ) : null}
            {droppedCount > 0 ? (
              <span>
                {t("{count} skipped frames", { count: droppedCount })}
              </span>
            ) : null}
          </figcaption>
          <p className={styles.subnote}>
            {isController
              ? t("Interactive view. Tap or type to control the browser.")
              : t("Read-only view. Zoom and pan affect only this screen.")}
          </p>
        </figure>
      ) : (
        <div className={styles.notice} role="status">
          <p>{t("Waiting for a fresh frame…")}</p>
        </div>
      )}
    </div>
  );
}

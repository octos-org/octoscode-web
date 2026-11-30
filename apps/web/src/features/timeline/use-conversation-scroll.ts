import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type SyntheticEvent,
} from "react";

export interface ConversationViewState {
  firstVisibleId: string | null;
  following: boolean;
  scrollTop: number;
  anchor: { id: string; offset: number } | null;
}

/**
 * Follow new output while at the tail; never pull a reader out of history.
 * `holdTop` keeps a Session's empty-state home at the top instead of
 * following its tail; output still follows once the transcript starts.
 */
export function useConversationScroll(
  identity: object | null,
  sessionKey: string | null,
  view: string,
  holdTop = false,
) {
  // Reading positions live only for this authenticated browser identity.
  const positions = useMemo(
    () => new Map<string, ConversationViewState>(),
    [identity],
  );
  const viewState = useMemo(() => {
    if (!identity || !sessionKey || view !== "chat") return null;
    let state = positions.get(sessionKey);
    if (!state) {
      state = {
        firstVisibleId: null,
        following: true,
        scrollTop: 0,
        anchor: null,
      };
      positions.set(sessionKey, state);
    }
    return state;
  }, [identity, positions, sessionKey, view]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const holdTopRef = useRef(holdTop);
  holdTopRef.current = holdTop;
  const previousTop = useRef(0);
  const restoreAfterLayout = useRef(false);
  const [showJumpLatest, setShowJumpLatest] = useState(false);

  const rememberPosition = useCallback(
    (element: HTMLDivElement) => {
      if (!viewState) return;
      viewState.following = following.current;
      viewState.scrollTop = element.scrollTop;
      const top = element.getBoundingClientRect().top;
      const anchor = [
        ...element.querySelectorAll<HTMLElement>("[data-timeline-entry]"),
      ].find((entry) => entry.getBoundingClientRect().bottom > top);
      viewState.anchor = anchor
        ? {
            id: anchor.dataset.timelineEntry!,
            offset: anchor.getBoundingClientRect().top - top,
          }
        : null;
    },
    [viewState],
  );

  const onScroll = useCallback(() => {
    if (restoreAfterLayout.current) return;
    const element = scrollRef.current;
    if (!element || !element.clientHeight) return;
    const atBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight < 48;
    if (atBottom) following.current = true;
    else if (element.scrollTop < previousTop.current - 1)
      following.current = false;
    // Content growth and scroll anchoring also dispatch scroll. A larger
    // distance alone is not evidence that the reader scrolled away.
    previousTop.current = element.scrollTop;
    setShowJumpLatest(!following.current && !atBottom);
    rememberPosition(element);
  }, [rememberPosition]);

  const jumpToLatest = useCallback(() => {
    restoreAfterLayout.current = false;
    following.current = true;
    setShowJumpLatest(false);
    // One atomic jump avoids a second stream update cancelling a smooth scroll.
    const element = scrollRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
      previousTop.current = element.scrollTop;
      rememberPosition(element);
    }
  }, [rememberPosition]);

  /** Puts a turn at the top and stays there; false until the turn has rendered. */
  const revealTurn = useCallback(
    (turnId: string) => {
      const element = scrollRef.current;
      const first = element?.querySelector(
        `[data-turn-id="${CSS.escape(turnId)}"]`,
      );
      if (!element || !first) return false;
      restoreAfterLayout.current = false;
      following.current = false;
      first.scrollIntoView({ block: "start" });
      previousTop.current = element.scrollTop;
      const atBottom =
        element.scrollHeight - element.scrollTop - element.clientHeight < 48;
      if (atBottom) following.current = true;
      setShowJumpLatest(!atBottom);
      rememberPosition(element);
      return true;
    },
    [rememberPosition],
  );

  /** Scrolls a specific timeline entry into view and disengages tail-follow. */
  const revealEntry = useCallback(
    (entryId: string) => {
      const element = scrollRef.current;
      const target = element?.querySelector<HTMLElement>(
        `[data-timeline-entry="${CSS.escape(entryId)}"]`,
      );
      if (!element || !target) return false;
      restoreAfterLayout.current = false;
      following.current = false;
      // Atomic jump prevents rapid prev/next clicks or newly mounted earlier
      // entries from cancelling a smooth scroll mid-flight.
      target.scrollIntoView({ block: "start", behavior: "auto" });
      previousTop.current = element.scrollTop;
      const atBottom =
        element.scrollHeight - element.scrollTop - element.clientHeight < 48;
      if (atBottom) following.current = true;
      setShowJumpLatest(!atBottom);
      rememberPosition(element);
      // Correct once after content-visibility replaces offscreen height estimates.
      requestAnimationFrame(() => {
        if (!target.isConnected) return;
        const rect = target.getBoundingClientRect();
        const box = element.getBoundingClientRect();
        if (rect.top < box.top - 4 || rect.top > box.bottom - 40) {
          target.scrollIntoView({ block: "start", behavior: "auto" });
          previousTop.current = element.scrollTop;
          rememberPosition(element);
        }
      });
      return true;
    },
    [rememberPosition],
  );

  const onDisclosureInteraction = useCallback(
    (event: SyntheticEvent) => {
      if (
        event.nativeEvent instanceof KeyboardEvent &&
        event.nativeEvent.key !== "Enter" &&
        event.nativeEvent.key !== " "
      )
        return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-toc-jump]")) {
        following.current = false;
        if (scrollRef.current) rememberPosition(scrollRef.current);
        return;
      }
      const attachmentPreview = target.closest("[data-attachment-preview]");
      if (attachmentPreview?.getAttribute("aria-expanded") === "false") {
        // Preview contents can grow substantially after the click. Do not let
        // the transcript's follow-tail behavior pull the clicked card away.
        following.current = false;
        if (scrollRef.current) rememberPosition(scrollRef.current);
        return;
      }
      const details = target.closest("summary")?.parentElement;
      if (details instanceof HTMLDetailsElement && !details.open) {
        // User intent comes before the native toggle and its resize. Keep the
        // summary in place instead of following the newly revealed output.
        following.current = false;
        if (scrollRef.current) rememberPosition(scrollRef.current);
      }
    },
    [rememberPosition],
  );

  const restorePosition = useCallback(() => {
    const element = scrollRef.current;
    if (!element || !element.clientHeight) return;
    if (following.current)
      element.scrollTop = holdTopRef.current ? 0 : element.scrollHeight;
    else if (viewState) {
      const anchor = viewState.anchor;
      const entry = anchor
        ? element.querySelector<HTMLElement>(
            `[data-timeline-entry="${CSS.escape(anchor.id)}"]`,
          )
        : null;
      element.scrollTop =
        entry && anchor
          ? element.scrollTop +
            entry.getBoundingClientRect().top -
            element.getBoundingClientRect().top -
            anchor.offset
          : viewState.scrollTop;
    }
    previousTop.current = element.scrollTop;
    setShowJumpLatest(
      !following.current &&
        element.scrollHeight - element.scrollTop - element.clientHeight >= 48,
    );
  }, [viewState]);

  useLayoutEffect(() => {
    following.current = viewState?.following ?? true;
    restoreAfterLayout.current = Boolean(
      viewState?.anchor && !following.current,
    );
    restorePosition();
  }, [sessionKey, view, viewState, restorePosition]);

  useEffect(() => {
    const element = scrollRef.current;
    const content = contentRef.current;
    if (!element || !content) return;
    // Markdown/code can grow after the projection render; observe actual size.
    const observer = new ResizeObserver(() => {
      if (!element.clientHeight) return;
      if (restoreAfterLayout.current) {
        // content-visibility replaces offscreen estimates after the first layout.
        restorePosition();
        restoreAfterLayout.current = false;
        return;
      }
      if (following.current) {
        if (holdTopRef.current) return;
        element.scrollTop = element.scrollHeight;
        previousTop.current = element.scrollTop;
      } else
        setShowJumpLatest(
          element.scrollHeight - element.scrollTop - element.clientHeight >= 48,
        );
    });
    observer.observe(element);
    observer.observe(content);
    return () => observer.disconnect();
  }, [sessionKey, view, restorePosition]);

  return {
    viewState,
    scrollRef,
    contentRef,
    onScroll,
    onDisclosureInteraction,
    showJumpLatest,
    jumpToLatest,
    revealTurn,
    revealEntry,
  };
}

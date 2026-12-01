import { collectMatchOffsets } from "./search-matches.ts";
import { prefersReducedMotion } from "../preferences/motion.ts";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

const SEARCH_CASE_KEY = "octoscode-web:search-case-sensitive";

/**
 * Conversation text search backed by the CSS Custom Highlights API.
 *
 * Walks the timeline DOM for text nodes matching the query, registers
 * match ranges as a named highlight, and exposes active-match
 * navigation. Requires no DOM mutation — ranges stay valid as long as
 * the underlying text nodes do.
 */
export function useConversationSearch(
  containerRef: RefObject<HTMLElement | null>,
) {
  const [query, setQuery] = useState("");
  // Display preference: remembered per device across reloads (no
  // credentials — AGENTS.md browser-state boundary).
  const [caseSensitive, setCaseSensitive] = useState(() => {
    try {
      return window.localStorage.getItem(SEARCH_CASE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const rangesRef = useRef<Range[]>([]);
  const [matchCount, setMatchCount] = useState(0);
  const activeRangeRef = useRef<Range | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(SEARCH_CASE_KEY, caseSensitive ? "1" : "0");
    } catch {
      // Denied/private storage must not break the toggle.
    }
  }, [caseSensitive]);

  const clearHighlights = useCallback(() => {
    CSS.highlights.delete("conversation-search");
    CSS.highlights.delete("conversation-search-active");
    rangesRef.current = [];
    activeRangeRef.current = null;
  }, []);

  /** Collect text nodes, skipping script/style/hidden content. */
  const collectTextNodes = useCallback((root: HTMLElement): Text[] => {
    const nodes: Text[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = (node as Text).parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        const tag = parent.tagName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA")
          return NodeFilter.FILTER_REJECT;
        if (parent.closest("[aria-hidden='true']")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let current = walker.nextNode();
    while (current !== null) {
      nodes.push(current as Text);
      current = walker.nextNode();
    }
    return nodes;
  }, []);

  /** Re-run the search whenever the query or DOM content changes. */
  const search = useCallback(() => {
    const container = containerRef.current;
    if (container === null || query.trim().length === 0) {
      clearHighlights();
      return;
    }
    const ranges: Range[] = [];
    for (const node of collectTextNodes(container)) {
      const text = node.textContent ?? "";
      for (const [start, end] of collectMatchOffsets(
        text,
        query,
        caseSensitive,
      )) {
        const range = new Range();
        range.setStart(node, start);
        range.setEnd(node, end);
        ranges.push(range);
      }
    }
    rangesRef.current = ranges;
    setMatchCount(ranges.length);
    setActiveIndex((current) =>
      ranges.length === 0 ? 0 : Math.min(current, ranges.length - 1),
    );
    applyHighlight();
  }, [caseSensitive, clearHighlights, collectTextNodes, containerRef, query]);

  const applyHighlight = useCallback(() => {
    const ranges = rangesRef.current;
    if (ranges.length === 0) {
      clearHighlights();
      return;
    }
    const active = ranges[activeIndex] ?? null;
    activeRangeRef.current = active;
    const others = ranges.filter((_, index) => index !== activeIndex);
    CSS.highlights.set("conversation-search", new Highlight(...others));
    if (active !== null) {
      CSS.highlights.set("conversation-search-active", new Highlight(active));
    } else {
      CSS.highlights.delete("conversation-search-active");
    }
  }, [activeIndex, clearHighlights]);

  // Re-search when query changes.
  useEffect(() => {
    search();
  }, [search]);

  // Re-search when the DOM content changes (new messages stream in).
  // Debounced: streaming deltas mutate the DOM many times per second and
  // each re-search walks every text node in the timeline.
  useEffect(() => {
    const container = containerRef.current;
    if (container === null || query.trim().length === 0) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => search(), 250);
    });
    observer.observe(container, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [containerRef, query, search]);

  // Clean up highlights on unmount.
  useEffect(() => clearHighlights, [clearHighlights]);

  const goTo = useCallback((index: number) => {
    const ranges = rangesRef.current;
    if (ranges.length === 0) return;
    const next = ((index % ranges.length) + ranges.length) % ranges.length;
    setActiveIndex(next);
  }, []);

  const nextMatch = useCallback(() => {
    goTo(activeIndex + 1);
    scrollToActive();
  }, [activeIndex, goTo]);

  const previousMatch = useCallback(() => {
    goTo(activeIndex - 1);
    scrollToActive();
  }, [activeIndex, goTo]);

  const scrollToActive = useCallback(() => {
    // Defer one frame so applyHighlight ran for the new active index.
    requestAnimationFrame(() => {
      const range = activeRangeRef.current;
      if (range === null) return;
      // N93: a match inside a folded tool step opens its closed <details>
      // ancestors first, or the highlight would scroll to invisible content.
      let host =
        range.startContainer.parentElement ?? (range.startContainer as Element);
      let details = host.closest<HTMLDetailsElement>("details:not([open])");
      while (details) {
        details.open = true;
        details =
          details.parentElement?.closest<HTMLDetailsElement>(
            "details:not([open])",
          ) ?? null;
      }
      const element =
        range.startContainer.parentElement ?? (range.startContainer as Element);
      // 反-8: the CSS reduced-motion rule cannot reach a scripted smooth
      // scroll, so check both the in-app override and the system media query.
      const reduce = prefersReducedMotion();
      element.scrollIntoView({
        block: "center",
        behavior: reduce ? "auto" : "smooth",
      });
    });
  }, []);

  return useMemo(
    () => ({
      query,
      setQuery,
      caseSensitive,
      setCaseSensitive,
      matchCount,
      activeIndex,
      nextMatch,
      previousMatch,
    }),
    [caseSensitive, matchCount, query, activeIndex, nextMatch, previousMatch],
  );
}

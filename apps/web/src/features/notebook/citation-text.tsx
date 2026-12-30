import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import type { CitationRef } from "@octos-org/octoscode-client/protocol";
import { CitationChip } from "./CitationChip.tsx";

const CITATION_GROUP_RE =
  /(\[\d+(?:\s*[-–—]\s*\d+)?(?:\s*,\s*\d+(?:\s*[-–—]\s*\d+)?)*\]|【\d+(?:\s*[-–—]\s*\d+)?(?:\s*[,，]\s*\d+(?:\s*[-–—]\s*\d+)?)*】)/g;

const SKIP_TAGS = new Set(["code", "pre", "a", "script", "style", "kbd"]);

function expandGroupItems(
  inner: string,
  byIndex: Map<number, CitationRef>,
): Array<
  { kind: "chip"; citation: CitationRef } | { kind: "raw"; text: string }
> {
  const out: Array<
    { kind: "chip"; citation: CitationRef } | { kind: "raw"; text: string }
  > = [];
  let matchedAny = false;
  for (const piece of inner.split(/[,，]/)) {
    const token = piece.trim();
    if (!token) continue;
    const rangeMatch = /^(\d+)\s*[-–—]\s*(\d+)$/.exec(token);
    if (rangeMatch) {
      const lo = Number(rangeMatch[1]);
      const hi = Number(rangeMatch[2]);
      if (
        Number.isSafeInteger(lo) &&
        Number.isSafeInteger(hi) &&
        lo <= hi &&
        hi - lo <= 20
      ) {
        const rangeRefs: CitationRef[] = [];
        for (let n = lo; n <= hi; n += 1) {
          const hit = byIndex.get(n);
          if (hit) rangeRefs.push(hit);
        }
        if (rangeRefs.length === hi - lo + 1) {
          matchedAny = true;
          for (const hit of rangeRefs)
            out.push({ kind: "chip", citation: hit });
          continue;
        }
      }
      out.push({ kind: "raw", text: `[${token}]` });
      continue;
    }
    const num = Number(token);
    const hit = Number.isSafeInteger(num) ? byIndex.get(num) : undefined;
    if (hit) {
      matchedAny = true;
      out.push({ kind: "chip", citation: hit });
    } else {
      out.push({ kind: "raw", text: `[${token}]` });
    }
  }
  return matchedAny ? out : [];
}

function decorateString(
  text: string,
  byIndex: Map<number, CitationRef>,
  onSelect: ((citation: CitationRef) => void) | undefined,
  keyPrefix: string,
): ReactNode {
  if (!text.includes("[") && !text.includes("【")) return text;
  const parts = text.split(CITATION_GROUP_RE);
  if (parts.length === 1) return text;
  return parts.map((part, partIndex) => {
    const isAscii = part.startsWith("[") && part.endsWith("]");
    const isCjk = part.startsWith("【") && part.endsWith("】");
    if (!isAscii && !isCjk) {
      return <Fragment key={`${keyPrefix}-${partIndex}`}>{part}</Fragment>;
    }
    const inner = part.slice(1, -1);
    const items = expandGroupItems(inner, byIndex);
    if (!items.length) {
      return <Fragment key={`${keyPrefix}-${partIndex}`}>{part}</Fragment>;
    }
    return (
      <Fragment key={`${keyPrefix}-${partIndex}`}>
        {items.map((item, idx) =>
          item.kind === "chip" ? (
            <CitationChip
              key={`${item.citation.index}-${idx}`}
              citation={item.citation}
              onSelect={onSelect}
            />
          ) : (
            <Fragment key={`raw-${idx}`}>{item.text}</Fragment>
          ),
        )}
      </Fragment>
    );
  });
}

/**
 * Recursively replace inline `[1]`, `[1, 2]`, `[1-3]`, and `【1】` markers inside
 * prose (including inside `<strong>`, `<em>`, `<del>`, headings, and table cells)
 * while skipping code blocks, links, KaTeX math trees, and preserving unknown indices.
 */
export function decorateCitationChildren(
  children: ReactNode,
  citations: readonly CitationRef[],
  onSelect?: (citation: CitationRef) => void,
): ReactNode {
  if (!citations.length) return children;
  const byIndex = new Map(citations.map((item) => [item.index, item]));

  const visit = (node: ReactNode, prefix: string): ReactNode =>
    Children.map(node, (child, childIndex) => {
      const key = `${prefix}-${childIndex}`;
      if (typeof child === "string") {
        return decorateString(child, byIndex, onSelect, key);
      }
      if (!isValidElement(child)) return child;
      const el = child as ReactElement<{
        children?: ReactNode;
        className?: string;
        node?: { tagName?: string };
      }>;
      if (el.type === CitationChip) return el;
      const tagName =
        typeof el.type === "string"
          ? el.type
          : typeof el.props.node?.tagName === "string"
            ? el.props.node.tagName
            : typeof el.type === "function"
              ? el.type.name
              : "";
      if (SKIP_TAGS.has(tagName)) return el;
      if (
        typeof el.props.className === "string" &&
        (el.props.className.includes("katex") ||
          el.props.className.includes("language-"))
      ) {
        return el;
      }
      if (el.props.children === undefined) return el;
      return cloneElement(el, undefined, visit(el.props.children, key));
    });

  return visit(children, "c");
}

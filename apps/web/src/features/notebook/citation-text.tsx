import { Children, Fragment, type ReactNode } from "react";
import type { CitationRef } from "@octos-org/octoscode-client/protocol";
import { CitationChip } from "./CitationChip.tsx";

const CITATION_GROUP_RE = /(\[\d+(?:\s*,\s*\d+)*\])/g;

/**
 * Replace inline `[1]` or `[1, 2]` markers inside direct string children with
 * interactive `CitationChip` buttons when matching `CitationRef`s exist.
 */
export function decorateCitationChildren(
  children: ReactNode,
  citations: readonly CitationRef[],
  onSelect?: (citation: CitationRef) => void,
): ReactNode {
  if (!citations.length) return children;
  const byIndex = new Map(citations.map((item) => [item.index, item]));
  return Children.map(children, (child, childIndex) => {
    if (typeof child !== "string" || !child.includes("[")) return child;
    const parts = child.split(CITATION_GROUP_RE);
    if (parts.length === 1) return child;
    return parts.map((part, partIndex) => {
      if (!part.startsWith("[") || !part.endsWith("]")) {
        return <Fragment key={`${childIndex}-${partIndex}`}>{part}</Fragment>;
      }
      const nums = part
        .slice(1, -1)
        .split(",")
        .map((piece) => Number(piece.trim()))
        .filter((num) => Number.isSafeInteger(num) && byIndex.has(num));
      if (!nums.length) {
        return <Fragment key={`${childIndex}-${partIndex}`}>{part}</Fragment>;
      }
      return (
        <Fragment key={`${childIndex}-${partIndex}`}>
          {nums.map((num, idx) => (
            <CitationChip
              key={`${num}-${idx}`}
              citation={byIndex.get(num)!}
              onSelect={onSelect}
            />
          ))}
        </Fragment>
      );
    });
  });
}

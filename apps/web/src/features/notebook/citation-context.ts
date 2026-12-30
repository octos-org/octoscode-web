import { createContext } from "react";
import type { CitationRef } from "@octos-org/octospace-client/protocol";

export interface CitationContextValue {
  citations: readonly CitationRef[];
  onSelectCitation?: ((citation: CitationRef) => void) | undefined;
}

export const CitationContext = createContext<CitationContextValue>({
  citations: [],
});

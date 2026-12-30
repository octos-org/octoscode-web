import { sources } from "../../../../test-fixtures/notebook.ts";
import type { NotebookController } from "../features/notebook/use-notebook.ts";

/** Common notebook state used by the guide, grounding bar and source preview. */
export function notebookState(items = sources, canWrite = true) {
  return {
    sources: items,
    canWrite,
    busy: false,
    groundingMode: "strict_sources",
    addFiles: async () => undefined,
    readSourceChunks: async () => null,
    updateSource: async () => undefined,
    removeSource: async () => undefined,
  } satisfies Partial<NotebookController>;
}

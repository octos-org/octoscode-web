import type { ComponentProps } from "react";
import type { GroundingBar } from "../features/notebook/GroundingBar.tsx";
import { sources } from "../../../../test-fixtures/notebook.ts";
import type { NotebookController } from "../features/notebook/use-notebook.ts";

/** Common notebook state used by the guide, grounding bar and source preview. */
export function notebookState(
  items: NotebookController["sources"] = sources,
  canWrite = true,
) {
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

const noop = () => undefined;
export const actions = {
  onOpenSources: noop,
  onOpenNotes: noop,
  onModeChange: noop,
  onAskQuestion: noop,
  onGeneratePreset: noop,
  onOpenWorkspaceFile: noop,
  onClose: noop,
};
export function grounding(
  props: Partial<ComponentProps<typeof GroundingBar>> = {},
) {
  const notebook = notebookState(props.sources);
  const count = notebook.sources.length;
  return {
    ...actions,
    mode: notebook.groundingMode,
    sources: notebook.sources,
    selectedCount: count,
    totalCount: count,
    noteCount: 0,
    ...props,
  };
}

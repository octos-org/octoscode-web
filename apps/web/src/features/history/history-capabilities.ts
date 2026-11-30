import {
  CORE_UI_METHODS,
  supportsMethod,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { APPUI_SNAPSHOT_METHODS } from "@octos-org/octoscode-client/history";

export type HistoryMode = "undo" | "rewind" | "fork";

export function historySupported(
  capabilities: UiProtocolCapabilities,
  mode: HistoryMode,
): boolean {
  // Every mutation ends in the engine's canonical hydrate, including file undo.
  if (!supportsMethod(capabilities, CORE_UI_METHODS.SESSION_HYDRATE))
    return false;
  return mode === "undo"
    ? supportsMethod(capabilities, APPUI_SNAPSHOT_METHODS.LIST) &&
        supportsMethod(capabilities, APPUI_SNAPSHOT_METHODS.RESTORE)
    : mode === "rewind"
      ? supportsMethod(capabilities, CORE_UI_METHODS.SESSION_ROLLBACK)
      : supportsMethod(capabilities, CORE_UI_METHODS.SESSION_FORK) &&
        supportsMethod(capabilities, CORE_UI_METHODS.SESSION_OPEN);
}

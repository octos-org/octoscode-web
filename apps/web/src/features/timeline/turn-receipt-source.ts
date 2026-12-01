import { supportsTurnStateGet } from "@octos-org/octoscode-client";
import {
  CORE_UI_METHODS,
  supportsMethod,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";

/** Read a single historical snapshot or lifecycle record only when requested. */
export function turnReceiptSource(
  client: OctosUiClient | null,
  sessionId: string | undefined,
  capabilities: UiProtocolCapabilities | undefined,
) {
  if (!client || !sessionId) return undefined;
  return {
    toolOutput: supportsMethod(capabilities, CORE_UI_METHODS.SESSION_HYDRATE)
      ? async (turnId: string, entryId: string) => {
          const result = await client.hydrateSession({
            session_id: sessionId,
            include: ["messages", "turns"],
          });
          if (result.session_id !== sessionId)
            throw new Error("Mismatched session");
          const { savedToolOutput } = await import("./model.ts");
          return savedToolOutput(result, turnId, entryId);
        }
      : undefined,
    preview: supportsMethod(capabilities, CORE_UI_METHODS.DIFF_PREVIEW_GET)
      ? async (previewId: string) => {
          const { preview } = await client.getDiffPreview({
            session_id: sessionId,
            preview_id: previewId,
          });
          if (
            preview.session_id !== sessionId ||
            preview.preview_id !== previewId
          )
            throw new Error("Mismatched diff preview");
          return preview.files;
        }
      : undefined,
    seconds: supportsTurnStateGet(capabilities)
      ? async (turnId: string) => {
          const turn = await client.getTurnState({
            session_id: sessionId,
            turn_id: turnId,
          });
          if (
            !turn.completed_at_durable ||
            !turn.started_at ||
            !turn.completed_at
          )
            return undefined;
          return turnSeconds(
            Date.parse(turn.started_at),
            Date.parse(turn.completed_at),
          );
        }
      : undefined,
  };
}
export function turnSeconds(
  start: number | undefined,
  end: number | undefined,
) {
  if (
    start === undefined ||
    end === undefined ||
    !Number.isFinite(end - start) ||
    end < start
  )
    return undefined;
  return Math.round((end - start) / 1000);
}
export type TurnReceiptSource = ReturnType<typeof turnReceiptSource>;

import { createBtwCommands, SESSION_BTW_METHOD } from "./btw.ts";
import { isRecord } from "./rpc.ts";
import type { UiProtocolCapabilities } from "./types.ts";

// UPCR-2026-R36BA863C. Both methods and the opt-in feature must be present.
export const DELIVERED_TEXT_EDIT_FEATURE = "session.delivered_text.edit.v1";
export const DELIVERED_HTML_FEATURE = "session.delivered_text.html.v1";
const OPEN = "session/delivered_text/open";
const SAVE = "session/delivered_text/save";
export const MAX_EDIT_BYTES = 256 * 1024;

export interface DeliveredTextSnapshot {
  format: "markdown" | "csv" | "html";
  revision: string;
  text: string;
}
export interface DeliveredTextChange {
  expectedRevision: string;
  operationId: string;
  contentBase64: string;
}
export interface DeliveredTextCommands {
  sessionId: string;
  supportsHtml: boolean;
  ask?: (question: string) => Promise<string>;
  open(reference: string): Promise<DeliveredTextSnapshot>;
  save(reference: string, change: DeliveredTextChange): Promise<string>;
}

export function bindDeliveredText(
  request: (method: string, params: unknown) => Promise<unknown>,
  sessionId: string,
  caps: UiProtocolCapabilities,
): DeliveredTextCommands | null {
  if (
    !caps.supported_features?.includes(DELIVERED_TEXT_EDIT_FEATURE) ||
    !caps.supported_methods.includes(OPEN) ||
    !caps.supported_methods.includes(SAVE)
  )
    return null;

  const supportsHtml = caps.supported_features.includes(DELIVERED_HTML_FEATURE);
  const aside = caps.supported_methods.includes(SESSION_BTW_METHOD)
    ? createBtwCommands({ request }, sessionId, caps)
    : null;
  return {
    sessionId,
    supportsHtml,
    ...(aside
      ? { ask: async (question: string) => (await aside.ask(question)).answer }
      : {}),
    async open(reference) {
      const result = await request(OPEN, { session_id: sessionId, reference });
      if (
        !isRecord(result) ||
        result.session_id !== sessionId ||
        result.reference !== reference ||
        (result.format !== "markdown" &&
          result.format !== "csv" &&
          !(supportsHtml && result.format === "html")) ||
        typeof result.revision !== "string" ||
        !result.revision ||
        typeof result.content_base64 !== "string" ||
        result.content_base64.length > 4 * Math.ceil(MAX_EDIT_BYTES / 3)
      )
        throw new Error("Invalid delivered text snapshot");
      const bytes = Uint8Array.from(atob(result.content_base64), (c) =>
        c.charCodeAt(0),
      );
      if (bytes.length > MAX_EDIT_BYTES || bytes.includes(0))
        throw new Error("Invalid delivered text bytes");
      const text = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      }).decode(bytes);
      return { format: result.format, revision: result.revision, text };
    },
    async save(reference, change) {
      const result = await request(SAVE, {
        session_id: sessionId,
        reference,
        expected_revision: change.expectedRevision,
        operation_id: change.operationId,
        content_base64: change.contentBase64,
      });
      if (
        !isRecord(result) ||
        result.session_id !== sessionId ||
        result.reference !== reference ||
        result.operation_id !== change.operationId ||
        typeof result.revision !== "string" ||
        !result.revision ||
        typeof result.message_seq !== "number" ||
        !Number.isSafeInteger(result.message_seq) ||
        result.message_seq < 0
      )
        throw new Error("Invalid delivered text receipt");
      return result.revision;
    },
  };
}

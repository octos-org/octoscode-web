import { errorMessage } from "../../shared/errors.ts";
import { redactSecrets, type FailureFacts } from "./diagnostics.tsx";

/**
 * N90: the facts an error carries, read by shape so no client class is
 * imported: a protocol error's code, method and request id, a close code or
 * HTTP status, Core's typed `data.kind` / `data.reason` and `data.turn_id`.
 * The message is redacted like the diagnostics report.
 */
export function failureFacts(
  reason: unknown,
  extra: Partial<FailureFacts> = {},
): FailureFacts {
  const error = isRecord(reason) ? reason : {};
  const data = isRecord(error.data) ? error.data : {};
  const facts: FailureFacts = {
    message: redactSecrets(errorMessage(reason)),
  };
  const fields: [keyof FailureFacts, unknown][] = [
    ["code", error.code ?? error.status],
    ["kind", data.kind ?? data.reason],
    ["method", error.method],
    ["requestId", error.requestId],
    ["turnId", data.turn_id],
  ];
  for (const [key, value] of fields) {
    if (typeof value === "string" && value) facts[key] = value;
    else if (typeof value === "number") facts[key] = String(value);
  }
  return { ...facts, ...extra };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * A row action's failure (rename, delete, a batch): either our own sentence,
 * or our sentence with the raw failure kept for its details.
 */
export type RowError = string | { message: string; failure: FailureFacts };

export function rowErrorText(error: RowError): string {
  return typeof error === "string" ? error : error.message;
}

export function rowErrorFacts(error: RowError): FailureFacts | undefined {
  return typeof error === "string" ? undefined : error.failure;
}

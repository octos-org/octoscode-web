/** Shared error formatting helpers. */

export function errorMessage(reason: unknown, fallback?: string): string {
  return reason instanceof Error
    ? reason.message
    : (fallback ?? String(reason));
}

export function boundedErrorMessage(
  reason: unknown,
  fallback = "The request failed.",
): string {
  return errorMessage(reason, fallback).slice(0, 512);
}

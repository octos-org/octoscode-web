/** Shared error formatting helpers. */

export function errorMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

export function boundedErrorMessage(cause: unknown, fallback: string): string {
  return (cause instanceof Error ? cause.message : fallback).slice(0, 512);
}

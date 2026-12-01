export function turnNotification(
  method: string,
  sessionId: string,
  turnId: string,
  details: Record<string, unknown> = {},
) {
  return {
    jsonrpc: "2.0" as const,
    method,
    params: { session_id: sessionId, turn_id: turnId, ...details },
  };
}

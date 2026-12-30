/**
 * Identifies internal Podcast/Video Studio agent sessions so they participate in
 * the main `SessionRecordManager` (for reconnect recovery, binding, and
 * cancellation) while staying hidden from main chat session sidebars.
 */
export function isStudioAgentSessionId(sessionId: string): boolean {
  return (
    sessionId.startsWith("studio-podcast-") ||
    sessionId.startsWith("studio-video-")
  );
}

export const gatherHeading = "Peer results gathered from the blackboard:";

/** Both plain /gather and expert-team merges put the same heading on its own
 * line. Keep the optional synthesis instruction visible outside the disclosure. */
export function gatherInstruction(text: string): string | null {
  const marker = gatherHeading + "\n\n## peer ";
  if (text.startsWith(marker)) return "";
  const start = text.indexOf("\n\n" + marker);
  return start < 0 ? null : text.slice(0, start);
}

/** Core may use the flattened, truncated gather prompt as a session title. */
export function isGatherTitle(title: string): boolean {
  if (!title.startsWith(gatherHeading)) return false;
  const tail = title.slice(gatherHeading.length).trimStart().replace(/…$/u, "");
  return "## peer ".startsWith(tail) || tail.startsWith("## peer ");
}

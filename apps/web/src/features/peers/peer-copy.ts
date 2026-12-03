export function peerClearAnnouncement(count: number): string {
  return count > 0
    ? `${count} finished peer${count === 1 ? "" : "s"} cleared`
    : "no finished peers";
}

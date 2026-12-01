import { expect, type Page } from "@playwright/test";
import { type observeFrames } from "./turn-observers";

export async function preparePeers(page: Page, brief: string, count?: number) {
  const dialog = page.getByRole("dialog", {
    name: "Session peers",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Peer brief", { exact: true }).fill(brief);
  if (count !== undefined) {
    await dialog
      .getByRole("spinbutton", { name: "Peers", exact: true })
      .fill(String(count));
  }
  return {
    dialog,
    start: dialog.getByRole("button", { name: "Start peers", exact: true }),
    close: dialog.getByRole("button", { name: "Close peers", exact: true }),
  };
}

// The fixture replays peer/staged. A replay does not create another peer.
export function stagedSlugs(frames: ReturnType<typeof observeFrames>) {
  return [
    ...new Set(
      frames.events("peer/staged").map((frame) => String(frame.params?.slug)),
    ),
  ];
}

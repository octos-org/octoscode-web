import { useEffect } from "react";
import { isAppWindow } from "./DesktopFrame.tsx";

// Report the same waiting sessions that appear in the sidebar. Keys remain
// in this origin's live windows and are never stored or sent to Core.
export function useAppBadge(keys: readonly string[]) {
  const snapshot = JSON.stringify(keys);
  useEffect(() => {
    if (
      !isAppWindow() ||
      !navigator.setAppBadge ||
      !navigator.clearAppBadge ||
      !navigator.serviceWorker
    )
      return;
    const workers = navigator.serviceWorker;
    const workerUrl = new URL(
      import.meta.env.BASE_URL + "notification-worker.js",
      document.baseURI,
    ).href;
    const reply = (event: MessageEvent) => {
      if (
        event.data === "desktop-badge-read" &&
        event.source instanceof ServiceWorker &&
        event.source.scriptURL === workerUrl
      )
        event.ports[0]?.postMessage(JSON.parse(snapshot));
    };
    workers.addEventListener("message", reply);
    let live = true;
    let activeWorker: ServiceWorker | null = null;
    const update = async () => {
      const registration = await workers.register(workerUrl);
      if (!registration.active) await workers.ready;
      if (live) {
        activeWorker = registration.active;
        activeWorker?.postMessage("desktop-badge-update");
      }
    };
    void update().catch(() => {});
    return () => {
      live = false;
      workers.removeEventListener("message", reply);
      activeWorker?.postMessage("desktop-badge-update");
    };
  }, [snapshot]);
}

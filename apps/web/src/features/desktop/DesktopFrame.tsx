import { useEffect, useState, type ReactNode } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./Desktop.module.css";

interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}
const installed =
  "(display-mode: standalone), (display-mode: window-controls-overlay)";
export const isAppWindow = () => window.matchMedia(installed).matches;
const seenKey = "octos.desktop-install-guide.seen";
let offered: InstallEvent | null = null;
const offerChanged = new EventTarget();

window.addEventListener("beforeinstallprompt", (event) => {
  if (
    isAppWindow() ||
    !matchMedia("(min-width: 800px) and (pointer: fine)").matches
  )
    return;
  try {
    if (localStorage.getItem(seenKey)) return;
  } catch {
    return;
  }
  event.preventDefault();
  offered = event as InstallEvent;
  offerChanged.dispatchEvent(new Event("change"));
});
function clearOffer() {
  offered = null;
  offerChanged.dispatchEvent(new Event("change"));
}
window.addEventListener("appinstalled", clearOffer);

export function DesktopFrame({ children }: { children: ReactNode }) {
  const t = useUiText();
  const [offer, setOffer] = useState(offered);
  useEffect(() => {
    const update = () => setOffer(offered);
    offerChanged.addEventListener("change", update);
    update();
    return () => offerChanged.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (offer) {
      try {
        localStorage.setItem(seenKey, "1");
      } catch {
        /* Private mode. */
      }
    }
  }, [offer]);
  return (
    <div className={styles.frame}>
      <div className={styles.titlebar} aria-hidden="true">
        Octoscode
      </div>
      {offer && (
        <aside className={styles.install}>
          <span>{t("Open Octoscode in its own desktop window.")}</span>
          <button
            type="button"
            onClick={() => {
              clearOffer();
              void offer.prompt().catch(() => {});
            }}
          >
            {t("Install app")}
          </button>
          <button type="button" onClick={clearOffer}>
            {t("Dismiss")}
          </button>
        </aside>
      )}
      <div className={styles.content}>{children}</div>
    </div>
  );
}

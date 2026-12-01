import scriptPath from "./dispatch-window.js?url&no-inline";
import type { UiText } from "../preferences/ui-text.tsx";

export class DispatchWindowBlocked extends Error {}

// The Fetch keepalive quota is 64 KiB. For larger contracts Core still
// requires the POST to stay open until it has indexed the dispatch.
export function submitInWindow(url: URL, init: RequestInit, t: UiText) {
  const popup = window.open("about:blank", "_blank", "popup");
  if (!popup) throw new DispatchWindowBlocked();
  popup.opener = null;
  // A new same-origin window may inherit a copy of the opening tab's storage.
  // The submitting window only needs the single request in memory.
  popup.sessionStorage.clear();
  popup.document.title = t("Swarm orchestration");
  popup.document.documentElement.lang = document.documentElement.lang;
  popup.document.body.textContent = t(
    "Keep this window open until Core finishes the dispatch. You can refresh the workspace.",
  );
  return new Promise<Response>((resolve, reject) => {
    const script = popup.document.createElement("script");
    const unavailable = () =>
      reject(new Error("Dispatch window closed or request interrupted"));
    const closed = window.setInterval(() => {
      if (popup.closed) {
        clearInterval(closed);
        unavailable();
      }
    }, 1000);
    Object.assign(script, {
      submission: {
        url: url.href,
        init,
        complete: t("Core finished the dispatch. You can close this window."),
        failed: t(
          "The dispatch response could not be confirmed. Return to the workspace to check the result.",
        ),
        finish(status: number, body: string) {
          clearInterval(closed);
          resolve(new Response(body, { status }));
        },
        unavailable() {
          clearInterval(closed);
          unavailable();
        },
      },
    });
    script.onerror = () => {
      clearInterval(closed);
      popup.close();
      unavailable();
    };
    script.src = new URL(scriptPath, window.location.href).href;
    popup.document.body.append(script);
  });
}

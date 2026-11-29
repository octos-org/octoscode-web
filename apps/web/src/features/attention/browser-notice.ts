import { randomUUID } from "../../shared/uuid.ts";

export async function showBrowserNotice(
  browser: Window & typeof globalThis,
  body: string,
  onOpen: () => void,
  signal: AbortSignal,
): Promise<void> {
  const tag = randomUUID();
  try {
    const notice = new browser.Notification("Octoscode", { body, tag });
    notice.onclick = () => {
      onOpen();
      browser.focus();
    };
    signal.addEventListener("abort", () => notice.close(), { once: true });
    return;
  } catch (error) {
    // Mobile browsers can expose Notification but reject its constructor.
    if (!(error instanceof TypeError) || !browser.navigator.serviceWorker)
      throw error;
  }

  const workers = browser.navigator.serviceWorker;
  await workers.register(import.meta.env.BASE_URL + "notification-worker.js");
  const registration = await workers.ready;
  if (signal.aborted) return;
  // A persistent notification can outlive its tab. Only that tab owns the
  // session callback, even when several tabs have the same URL.
  const channel = new MessageChannel();
  let clientId: string;
  try {
    clientId = await new Promise<string>((resolve, reject) => {
      const timer = browser.setTimeout(
        () => reject(new Error("No notification worker response.")),
        10000,
      );
      channel.port1.onmessage = (event) => {
        browser.clearTimeout(timer);
        resolve(event.data);
      };
      registration.active!.postMessage("notification-client-id", [
        channel.port2,
      ]);
    });
  } finally {
    channel.port1.close();
  }
  if (signal.aborted) return;
  workers.addEventListener(
    "message",
    (event) => {
      if (
        event.source !== registration.active ||
        event.data?.tag !== tag ||
        event.data.type !== "open-notification"
      )
        return;
      onOpen();
      event.ports[0]?.postMessage(true);
    },
    { signal },
  );
  await registration.showNotification("Octoscode", {
    body,
    tag,
    data: { clientId },
  });
  const close = async () => {
    for (const notice of await registration.getNotifications({ tag }))
      notice.close();
  };
  if (signal.aborted) await close();
  else
    signal.addEventListener("abort", () => void close().catch(() => {}), {
      once: true,
    });
}

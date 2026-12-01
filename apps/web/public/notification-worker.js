// A notification stores only its originating tab id and an opaque tag.
self.addEventListener("message", (event) => {
  if (event.data === "notification-client-id" && event.source?.id)
    event.ports[0]?.postMessage(event.source.id);
});

self.addEventListener("notificationclick", (event) => {
  const notice = event.notification;
  notice.close();
  event.waitUntil(
    self.clients.get(notice.data.clientId).then(async (client) => {
      if (!client) return;
      // Becoming visible acknowledges notifications. Let the page open the
      // session first, then focus the tab that handled this click.
      const channel = new MessageChannel();
      try {
        const opened = await new Promise((resolve) => {
          const timer = setTimeout(() => resolve(false), 3000);
          channel.port1.onmessage = () => {
            clearTimeout(timer);
            resolve(true);
          };
          client.postMessage({ type: "open-notification", tag: notice.tag }, [
            channel.port2,
          ]);
        });
        if (opened) await client.focus();
      } finally {
        channel.port1.close();
      }
    }),
  );
});

// An OS badge belongs to the installed app, even when several windows are open.
let badgeRevision = 0;
self.addEventListener("message", (event) => {
  if (event.data !== "desktop-badge-update" || !navigator.setAppBadge) return;
  const revision = ++badgeRevision;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const snapshots = await Promise.all(
        windows
          .filter((client) => client.url.startsWith(self.registration.scope))
          .map(
            (client) =>
              new Promise((resolve) => {
                const channel = new MessageChannel();
                const done = (keys) => {
                  clearTimeout(timer);
                  channel.port1.close();
                  resolve(keys);
                };
                const timer = setTimeout(() => done([]), 1500);
                channel.port1.onmessage = ({ data }) =>
                  done(Array.isArray(data) ? data : []);
                client.postMessage("desktop-badge-read", [channel.port2]);
              }),
          ),
      );
      if (revision !== badgeRevision) return;
      const count = new Set(snapshots.flat()).size;
      if (count) await navigator.setAppBadge(count);
      else await navigator.clearAppBadge();
    })().catch(() => {}),
  );
});

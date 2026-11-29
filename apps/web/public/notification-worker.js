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

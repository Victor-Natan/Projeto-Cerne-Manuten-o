self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const title =
    typeof payload.title === "string" ? payload.title : "Novo chamado";
  const body =
    typeof payload.body === "string"
      ? payload.body
      : "Há uma atualização nos chamados.";
  const url =
    typeof payload.url === "string" &&
    /^\/chamados(?:\/[0-9a-f-]{36})?$/i.test(payload.url)
      ? payload.url
      : "/chamados";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/app-icon-192.png",
      badge: "/app-icon-192.png",
      tag: typeof payload.tag === "string" ? payload.tag : undefined,
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path =
    typeof event.notification.data?.url === "string" &&
    /^\/chamados(?:\/[0-9a-f-]{36})?$/i.test(event.notification.data.url)
      ? event.notification.data.url
      : "/chamados";
  const target = new URL(path, self.location.origin);

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(
      (windowClients) => {
        for (const client of windowClients) {
          if (new URL(client.url).origin === self.location.origin) {
            return client.navigate(target.href).then(() => client.focus());
          }
        }
        return self.clients.openWindow(target.href);
      },
    ),
  );
});

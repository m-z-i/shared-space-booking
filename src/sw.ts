/// <reference lib="webworker" />
// Service worker: precaching (Workbox) + Web Push (ADR-0009, FR-PWA-001..004).
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
  type PrecacheEntry,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { clickTarget, notificationClickMessage, toNotification, type PushPayload } from './lib/push-notification';

declare let self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (PrecacheEntry | string)[] };

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// SPA navigation fallback (offline app shell); never intercept Supabase or auth callbacks.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/auth\//, /^\/api\//] }));

self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting();
});

self.addEventListener('push', (event) => {
  let payload: PushPayload = {};
  try {
    payload = (event.data?.json() ?? {}) as PushPayload;
  } catch {
    payload = { body: event.data?.text() };
  }

  const shown = toNotification(payload, 'Booking');
  // `actions` (e.g. "Check in") are shown where the platform supports them (FR-PWA-004).
  const options: NotificationOptions & { actions?: { action: string; title: string }[] } = {
    body: shown.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: shown.data,
    ...(shown.tag ? { tag: shown.tag } : {}),
    ...(shown.actions.length ? { actions: shown.actions } : {}),
  };
  event.waitUntil(self.registration.showNotification(shown.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(clickTarget(event.notification.data, event.action), self.location.origin);

  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) {
        if (new URL(client.url).origin === target.origin && 'focus' in client) {
          await client.focus();
          // The open page refreshes its data and shows the target: the tap means something changed
          // (e.g. a waitlist offer, FR-NOTIF-008). navigate() reloads where it is allowed; it
          // rejects for a window this worker does not control yet, then the message alone serves.
          client.postMessage(notificationClickMessage(target.pathname + target.search));
          if ('navigate' in client) await client.navigate(target.href).catch(() => null);
          return;
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});

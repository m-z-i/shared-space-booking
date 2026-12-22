/// <reference lib="webworker" />
// Service worker: precaching (Workbox) + Web Push (ADR-0009, FR-PWA-001..004).
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
  type PrecacheEntry,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare let self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (PrecacheEntry | string)[] };

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// SPA navigation fallback (offline app shell); never intercept Supabase or auth callbacks.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/auth\//, /^\/api\//] }));

self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting();
});

type PushPayload = {
  type?: string;
  title?: string;
  body?: string;
  url?: string;
  reservationId?: string;
  /** Replaces an earlier notification about the same thing (e.g. `reminder:<id>`). */
  tag?: string;
};

/** Only same-origin relative paths are allowed as click targets. */
function safeUrl(url: unknown): string {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/';
}

self.addEventListener('push', (event) => {
  let payload: PushPayload = {};
  try {
    payload = (event.data?.json() ?? {}) as PushPayload;
  } catch {
    payload = { body: event.data?.text() };
  }

  const title = typeof payload.title === 'string' && payload.title ? payload.title : 'Booking';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof payload.body === 'string' ? payload.body : '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag:
        typeof payload.tag === 'string' && payload.tag
          ? payload.tag
          : payload.reservationId
            ? `${payload.type ?? 'info'}:${payload.reservationId}`
            : undefined,
      data: { url: safeUrl(payload.url) },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(safeUrl((event.notification.data as { url?: unknown } | null)?.url), self.location.origin);

  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) {
        if (new URL(client.url).origin === target.origin && 'focus' in client) {
          await client.focus();
          if ('navigate' in client) await client.navigate(target.href);
          return;
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});

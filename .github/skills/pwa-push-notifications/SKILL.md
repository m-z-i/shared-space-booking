---
name: pwa-push-notifications
description: 'Web Push and PWA service worker implementation: VAPID keys, subscription storage, sending from Supabase Edge Functions via the notification outbox, iOS home-screen requirements, notification click handling. Use when working on push, the service worker, install prompts or notification delivery bugs.'
---

# PWA & Web Push

## Architecture (ADR-0009)

1. Client asks permission **only after a user gesture** (profile toggle / post-booking prompt).
2. `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VITE_VAPID_PUBLIC_KEY })`.
3. Subscription (`endpoint`, `keys.p256dh`, `keys.auth`) saved via RPC `save_push_subscription`.
4. Business functions insert rows into `notification_outbox` (`channel = 'push'`).
5. pg_cron (SQL) detects due rows → `pg_net` POST to Edge Function `dispatch-notifications`.
6. Function sends with `npm:web-push` (VAPID private key from secrets), deletes subscriptions on 404/410.
7. `src/sw.ts` `push` handler shows the notification; `notificationclick` focuses/opens `/reservations/<id>`.

## Payload

Minimal JSON: `{ "type": "reminder", "reservationId": "…", "title": "…", "body": "…", "url": "/reservations/…" }`
(title/body already localized server-side in the user's locale). No e-mails, names or coordinates.

## Platform notes

| Platform          | Notes                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| iOS/iPadOS ≥ 16.4 | Push only for apps **added to Home Screen**; permission must be requested from a tap; show install guide first. |
| Android Chrome    | Works in browser and installed; respect quiet notification UI.                                                  |
| Desktop           | Works in Chrome/Edge/Firefox/Safari 16+.                                                                        |

## Generating VAPID keys

`npx web-push generate-vapid-keys` → public key to Cloudflare env `VITE_VAPID_PUBLIC_KEY`, private key to
Supabase secrets `VAPID_PRIVATE_KEY` (+ `VAPID_SUBJECT=mailto:…`). Never commit the private key.

## Service worker (vite-plugin-pwa `injectManifest`)

- Source: `src/sw.ts`; Workbox `precacheAndRoute(self.__WB_MANIFEST)`.
- Update flow: `registerType: 'prompt'` → UI shows "New version available" (FR-PWA-003).
- Test push locally: DevTools → Application → Service Workers → "Push" with a JSON payload.

## Testing

- Unit: subscription helper with mocked `PushManager`.
- E2E: Chromium only – grant `notifications` permission; assert subscription saved (MSW/network).

// Fake browser push stack and notification API for component tests (FR-NOTIF-005, FR-NOTIF-006).
import { http, HttpResponse } from 'msw/http';
import { vi } from 'vitest';
import { server } from '@/test/msw/server';

type Row = Record<string, unknown>;

export const ENDPOINT = 'https://push.example.com/this-device';

/** A fake browser push stack: permission prompt, service worker registration and subscription. */
export function fakePush({
  permission = 'granted',
  subscribed = false,
  current = 'default',
}: { permission?: NotificationPermission; subscribed?: boolean; current?: NotificationPermission } = {}) {
  let subscription: { endpoint: string; toJSON: () => Row; unsubscribe: () => Promise<boolean> } | null = null;
  const makeSubscription = () => ({
    endpoint: ENDPOINT,
    toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'p256dh-key', auth: 'auth-key' } }),
    unsubscribe: vi.fn(() => {
      subscription = null;
      return Promise.resolve(true);
    }),
  });
  if (subscribed) subscription = makeSubscription();
  const pushManager = {
    getSubscription: vi.fn(() => Promise.resolve(subscription)),
    subscribe: vi.fn(() => {
      subscription = makeSubscription();
      return Promise.resolve(subscription);
    }),
  };
  const registration = { pushManager };
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    // An EventTarget like the real container: the app listens for its messages.
    value: Object.assign(new EventTarget(), {
      ready: Promise.resolve(registration),
      getRegistration: () => Promise.resolve(registration),
    }),
  });
  vi.stubGlobal('PushManager', vi.fn());
  const requestPermission = vi.fn(() => Promise.resolve(permission));
  vi.stubGlobal('Notification', { permission: current, requestPermission });
  return { pushManager, requestPermission, current: () => subscription };
}

/** Profile preferences and devices that keep what was saved, like the real server. */
export function notificationApi(initial: { notify_push?: boolean; devices?: string[] } = {}) {
  const profile: Row = { notify_push: true, notify_email_confirmation: true, reminder_minutes: 30, ...initial };
  let devices = (initial.devices ?? []).map((endpoint) => ({ endpoint }));
  const calls = { patches: [] as Row[], rpc: [] as Row[], deleted: [] as string[] };
  server.use(
    http.get('*/rest/v1/profiles', () => HttpResponse.json(profile)),
    http.patch('*/rest/v1/profiles', async ({ request }) => {
      const patch = (await request.json()) as Row;
      calls.patches.push(patch);
      Object.assign(profile, patch);
      return new HttpResponse(null, { status: 204 });
    }),
    http.get('*/rest/v1/push_subscriptions', () => HttpResponse.json(devices)),
    http.delete('*/rest/v1/push_subscriptions', ({ request }) => {
      const endpoint = new URL(request.url).searchParams.get('endpoint')?.replace('eq.', '') ?? '';
      calls.deleted.push(endpoint);
      devices = devices.filter((d) => d.endpoint !== endpoint);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post('*/rest/v1/rpc/save_push_subscription', async ({ request }) => {
      const body = (await request.json()) as Row;
      calls.rpc.push(body);
      devices = [...devices, { endpoint: String(body.p_endpoint) }];
      return HttpResponse.json(null);
    }),
  );
  return calls;
}

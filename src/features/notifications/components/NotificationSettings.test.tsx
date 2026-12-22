import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/test/msw/server';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';

type Row = Record<string, unknown>;

const ENDPOINT = 'https://push.example.com/this-device';

/** A fake browser push stack: permission prompt, service worker registration and subscription. */
function fakePush({
  permission = 'granted',
  subscribed = false,
}: { permission?: NotificationPermission; subscribed?: boolean } = {}) {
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
    value: { ready: Promise.resolve(registration), getRegistration: () => Promise.resolve(registration) },
  });
  vi.stubGlobal('PushManager', vi.fn());
  const requestPermission = vi.fn(() => Promise.resolve(permission));
  vi.stubGlobal('Notification', { permission: 'default', requestPermission });
  return { pushManager, requestPermission, current: () => subscription };
}

/** Profile preferences and devices that keep what was saved, like the real server. */
function notificationApi(initial: { notify_push?: boolean; devices?: string[] } = {}) {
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

async function notificationsRegion() {
  renderApp('/profile');
  return screen.findByRole('region', { name: 'Notifications' });
}

describe('Notification settings', () => {
  beforeAll(async () => {
    await import('@/features/profile/components/ProfilePage');
  });

  beforeEach(() => signInAs());

  afterEach(() => {
    signOutTestUser();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('[FR-NOTIF-005] turns push on for this device after the user taps, and saves the device', async () => {
    const push = fakePush();
    const calls = notificationApi({ notify_push: false });
    const region = await notificationsRegion();

    const toggle = await within(region).findByRole('switch', { name: /Notifications on this device/ });
    expect(toggle).not.toBeChecked();
    expect(within(region).getByLabelText('Reminder before the start')).toBeDisabled();
    expect(push.requestPermission).not.toHaveBeenCalled();

    await userEvent.click(toggle);

    await waitFor(() => expect(toggle).toBeChecked());
    expect(push.requestPermission).toHaveBeenCalledOnce();
    expect(push.pushManager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    expect(calls.rpc).toEqual([
      expect.objectContaining({ p_endpoint: ENDPOINT, p_p256dh: 'p256dh-key', p_auth: 'auth-key' }),
    ]);
    expect(calls.patches).toEqual([{ notify_push: true }]);
    expect(within(region).getByLabelText('Reminder before the start')).toBeEnabled();
  });

  it('[FR-NOTIF-005] explains when notifications are blocked in the browser', async () => {
    fakePush({ permission: 'denied' });
    const calls = notificationApi({ notify_push: false });
    const region = await notificationsRegion();

    await userEvent.click(await within(region).findByRole('switch', { name: /Notifications on this device/ }));

    expect(await within(region).findByText(/Notifications are blocked for this site/)).toBeInTheDocument();
    expect(within(region).getByRole('switch', { name: /Notifications on this device/ })).toBeDisabled();
    expect(calls.rpc).toEqual([]);
  });

  it('[FR-NOTIF-005] on iPhone Safari asks to add the app to the Home Screen first', async () => {
    fakePush();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1',
    );
    notificationApi({ notify_push: false });
    const region = await notificationsRegion();

    const toggle = await within(region).findByRole('switch', { name: /Notifications on this device/ });
    expect(toggle).toBeDisabled();
    expect(within(region).getByText(/add the app to the Home Screen/)).toBeInTheDocument();
  });

  it('[FR-NOTIF-006] turning off the last device turns push off; other devices keep it on', async () => {
    const push = fakePush({ subscribed: true });
    const calls = notificationApi({ devices: [ENDPOINT, 'https://push.example.com/laptop'] });
    const region = await notificationsRegion();

    const toggle = await within(region).findByRole('switch', { name: /Notifications on this device/ });
    await waitFor(() => expect(toggle).toBeChecked());
    expect(within(region).getByText('Also on for 1 other device.')).toBeInTheDocument();

    await userEvent.click(toggle);

    await waitFor(() => expect(toggle).not.toBeChecked());
    expect(calls.deleted).toEqual([ENDPOINT]);
    expect(push.current()).toBeNull();
    expect(calls.patches).toEqual([]);
  });

  it('[FR-NOTIF-006] removing the only device turns push off', async () => {
    fakePush({ subscribed: true });
    const calls = notificationApi({ devices: [ENDPOINT] });
    const region = await notificationsRegion();

    const toggle = await within(region).findByRole('switch', { name: /Notifications on this device/ });
    await waitFor(() => expect(toggle).toBeChecked());
    await userEvent.click(toggle);

    await waitFor(() => expect(calls.patches).toEqual([{ notify_push: false }]));
    await waitFor(() => expect(within(region).getByLabelText('Reminder before the start')).toBeDisabled());
  });

  it('[FR-NOTIF-006] saves the reminder lead time and the confirmation e-mail setting', async () => {
    fakePush({ subscribed: true });
    const calls = notificationApi({ devices: [ENDPOINT] });
    const region = await notificationsRegion();

    const reminder = await within(region).findByLabelText('Reminder before the start');
    expect(reminder).toHaveValue('30');
    await userEvent.selectOptions(reminder, '60 minutes');
    await waitFor(() => expect(calls.patches).toContainEqual({ reminder_minutes: 60 }));

    const email = within(region).getByRole('switch', { name: /Confirmation by e-mail/ });
    expect(email).toBeChecked();
    await userEvent.click(email);
    await waitFor(() => expect(calls.patches).toContainEqual({ notify_email_confirmation: false }));
    await waitFor(() => expect(email).not.toBeChecked());
  });
});

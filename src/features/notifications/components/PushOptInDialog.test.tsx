import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENDPOINT, fakePush, notificationApi } from '@/test/fake-push';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';

/** Running as the installed app (home screen / desktop install), or in a browser tab. */
function displayMode(standalone: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: standalone && query === '(display-mode: standalone)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

async function home() {
  renderApp('/');
  // The modal prompt may already hide the page from assistive tech.
  await screen.findByRole('navigation', { name: 'Main navigation', hidden: true });
}

describe('Push after installing the app', () => {
  beforeAll(async () => {
    await import('@/features/booking/components/HomePage');
    await import('./PushOptInDialog');
  });

  beforeEach(() => signInAs());

  afterEach(() => {
    signOutTestUser();
    localStorage.removeItem('ssb.push-prompt.v1');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('[FR-NOTIF-005] the first launch of the installed app offers push; "Turn on" subscribes this device', async () => {
    displayMode(true);
    const push = fakePush();
    const calls = notificationApi();
    await home();

    const dialog = await screen.findByRole('dialog', { name: 'Turn on notifications?' });
    expect(within(dialog).getByRole('button', { name: 'Not now' })).toHaveFocus();
    expect(push.requestPermission).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn on' }));

    await waitFor(() => expect(calls.rpc).toEqual([expect.objectContaining({ p_endpoint: ENDPOINT })]));
    expect(push.requestPermission).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('[FR-NOTIF-005] "Not now" closes the prompt for good on this device', async () => {
    displayMode(true);
    const push = fakePush();
    notificationApi();
    await home();

    const dialog = await screen.findByRole('dialog', { name: 'Turn on notifications?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(push.requestPermission).not.toHaveBeenCalled();
    expect(localStorage.getItem('ssb.push-prompt.v1')).toBe('asked');
  });

  it('[FR-NOTIF-005] no prompt in a browser tab (not installed)', async () => {
    displayMode(false);
    fakePush();
    notificationApi();
    await home();
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('[FR-NOTIF-005] a re-installed app with permission granted subscribes again without asking', async () => {
    displayMode(true);
    const push = fakePush({ current: 'granted' });
    const calls = notificationApi();
    await home();

    await waitFor(() => expect(calls.rpc).toEqual([expect.objectContaining({ p_endpoint: ENDPOINT })]));
    expect(push.requestPermission).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('[FR-NOTIF-005] a user who turned push off is not subscribed again', async () => {
    displayMode(true);
    const push = fakePush({ current: 'granted' });
    const calls = notificationApi({ notify_push: false });
    await home();

    await screen.findByRole('navigation', { name: 'Main navigation' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls.rpc).toEqual([]);
    expect(push.pushManager.subscribe).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

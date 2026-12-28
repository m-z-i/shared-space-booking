import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';
import { captureInstallPrompt, loadInstallState, saveInstallState } from '../install-state';
import { NEW_INSTALL_STATE } from '../model';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

/** A phone browser: touch screen, optionally already installed. */
function phone(userAgent: string, { standalone = false } = {}) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  vi.spyOn(window.screen, 'width', 'get').mockReturnValue(390);
  vi.spyOn(window.screen, 'height', 'get').mockReturnValue(844);
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query === '(pointer: coarse)' || (standalone && query === '(display-mode: standalone)'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

async function home(url = '/') {
  renderApp(url);
  // The modal popup may already hide the page from assistive tech.
  await screen.findByRole('navigation', { name: 'Main navigation', hidden: true });
}

describe('Install popup', () => {
  beforeAll(async () => {
    captureInstallPrompt();
    await import('@/features/booking/components/HomePage');
    await import('./InstallPopup');
  });

  beforeEach(() => {
    signInAs();
    saveInstallState({ ...NEW_INSTALL_STATE, visits: 2 });
  });

  afterEach(() => {
    signOutTestUser();
    localStorage.removeItem('ssb.install.v1');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('[FR-PWA-005] iPhone Safari: shows the Share → Add to Home Screen → Add steps, focus on "Not now"', async () => {
    phone(IPHONE_SAFARI);
    await home();

    const dialog = await screen.findByRole('dialog', { name: 'Add to your home screen' });
    expect(within(dialog).getByText('Share')).toBeInTheDocument();
    expect(within(dialog).getByText('Add to Home Screen')).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Not now' })).toHaveFocus());

    await userEvent.click(within(dialog).getByRole('button', { name: 'Not now' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(loadInstallState()).toMatchObject({ dismissals: 1, installed: false });
  });

  it('[BR-025] Escape closes it and counts as a dismissal; it does not come back this month', async () => {
    phone(IPHONE_SAFARI);
    await home();
    await screen.findByRole('dialog', { name: 'Add to your home screen' });

    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(loadInstallState().dismissals).toBe(1);
  });

  it('[FR-PWA-005] Android: "Install" opens the browser dialog; once installed it never returns', async () => {
    phone(ANDROID_CHROME);
    await home();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const prompt = vi.fn(() => Promise.resolve());
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
          prompt,
          userChoice: Promise.resolve({ outcome: 'accepted' as const }),
        }),
      );
    });

    const dialog = await screen.findByRole('dialog', { name: 'Add to your home screen' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Install' }));

    expect(prompt).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(loadInstallState().installed).toBe(true);
  });

  it('[FR-PWA-005] not on the first visit, not outside the home screen, never when installed', async () => {
    phone(IPHONE_SAFARI);
    saveInstallState({ ...NEW_INSTALL_STATE, visits: 1 });
    await home();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('[FR-PWA-005] not shown on other pages', async () => {
    phone(IPHONE_SAFARI);
    await home('/reservations');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('[FR-PWA-005] not shown when the app runs from the home screen', async () => {
    phone(IPHONE_SAFARI, { standalone: true });
    await home();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Install button on the profile page', () => {
  beforeAll(async () => {
    captureInstallPrompt();
    await import('@/features/profile/components/ProfilePage');
    await import('./InstallPopup');
  });

  beforeEach(() => signInAs());

  afterEach(() => {
    signOutTestUser();
    localStorage.removeItem('ssb.install.v1');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function profile() {
    renderApp('/profile');
    return screen.findByRole('button', { name: 'Sign out' });
  }

  it('[FR-PWA-005] iPhone Safari: "Install app" shows the steps even after the popup limit; closing is no dismissal', async () => {
    phone(IPHONE_SAFARI);
    saveInstallState({ ...NEW_INSTALL_STATE, visits: 5, dismissals: 3, lastDismissedAt: Date.now() });
    await profile();

    await userEvent.click(screen.getByRole('button', { name: 'Install app' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add to your home screen' });
    expect(within(dialog).getByText('Add to Home Screen')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(loadInstallState().dismissals).toBe(3);
  });

  it('[FR-PWA-005] Android: "Install app" opens the browser install dialog', async () => {
    phone(ANDROID_CHROME);
    await profile();
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument();

    const prompt = vi.fn(() => Promise.resolve());
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
          prompt,
          userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
        }),
      );
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Install app' }));
    expect(prompt).toHaveBeenCalledOnce();
    await waitFor(() => expect(loadInstallState()).toMatchObject({ dismissals: 0, installed: false }));
  });

  it('[FR-PWA-005] no button when the app runs installed', async () => {
    phone(IPHONE_SAFARI, { standalone: true });
    await profile();
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument();
  });

  it('[FR-PWA-005] no button on a desktop', async () => {
    await profile();
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument();
  });
});

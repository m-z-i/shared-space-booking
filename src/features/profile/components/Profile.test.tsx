import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { applyTheme } from '@/lib/theme';
import { accountFixture } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';

type Patch = Record<string, unknown>;

/** A profile that keeps what was saved, so refetches return the new values like the real server. */
function useStatefulProfile() {
  const account: Record<string, unknown> = { ...accountFixture };
  const patches: Patch[] = [];
  server.use(
    http.post('*/rest/v1/rpc/get_my_account', () => HttpResponse.json([account])),
    http.patch('*/rest/v1/profiles', async ({ request }) => {
      const patch = (await request.json()) as Patch;
      patches.push(patch);
      Object.assign(account, patch);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return patches;
}

async function renderProfile() {
  renderApp('/profile');
  return screen.findByRole('heading', { name: 'Profile', level: 1 });
}

describe('ProfilePage', () => {
  beforeAll(async () => {
    await import('./ProfilePage');
    await import('@/features/auth/components/LoginPage');
  });

  beforeEach(() => signInAs());

  afterEach(async () => {
    signOutTestUser();
    applyTheme('light');
    await i18n.changeLanguage('en');
  });

  it('[FR-PROF-001] edits name and phone; e-mail and apartment code are read-only', async () => {
    const patches = useStatefulProfile();
    await renderProfile();

    const details = screen.getByRole('region', { name: 'My details' });
    expect(within(details).getByText('tenant1@example.com')).toBeInTheDocument();
    expect(within(details).getByText('A12')).toBeInTheDocument();
    expect(within(details).queryByRole('textbox', { name: /e-mail/i })).not.toBeInTheDocument();

    const save = within(details).getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    const name = within(details).getByLabelText('Full name');
    await waitFor(() => expect(name).toHaveValue('Anna'));
    await userEvent.clear(name);
    await userEvent.type(name, 'Anna Kovács');
    await userEvent.type(within(details).getByLabelText('Phone number (optional)'), '+36 30 123 4567');
    await userEvent.click(save);

    expect(await within(details).findByRole('status')).toHaveTextContent('Saved.');
    expect(patches).toEqual([{ full_name: 'Anna Kovács', phone: '+36 30 123 4567' }]);
  });

  it('[FR-PROF-005] the profile is private by default and can be made public', async () => {
    const patches = useStatefulProfile();
    await renderProfile();

    const visibility = screen.getByRole('region', { name: 'Visibility' });
    const toggle = within(visibility).getByRole('switch', { name: /Public profile/ });
    expect(toggle).not.toBeChecked();
    expect(visibility).toHaveTextContent('only your apartment code');

    await userEvent.click(toggle);

    await waitFor(() => expect(toggle).toBeChecked());
    expect(visibility).toHaveTextContent('your name, phone and e-mail');
    expect(patches).toEqual([{ profile_public: true }]);
  });

  it('[FR-PROF-002] changing the language switches the UI and saves it in the profile', async () => {
    const patches = useStatefulProfile();
    await renderProfile();

    const appearance = screen.getByRole('region', { name: 'Appearance' });
    await userEvent.selectOptions(within(appearance).getByLabelText('Language'), 'de');

    expect(await screen.findByRole('heading', { name: 'Darstellung' })).toBeInTheDocument();
    await waitFor(() => expect(patches).toContainEqual({ locale: 'de' }));
  });

  it('[FR-PROF-003] dark mode applies at once and is saved; turning on "follow device" goes back', async () => {
    const patches = useStatefulProfile();
    await renderProfile();

    const appearance = screen.getByRole('region', { name: 'Appearance' });
    const follow = within(appearance).getByRole('switch', { name: 'Follow the device setting' });
    expect(follow).toBeChecked();

    await userEvent.click(within(appearance).getByRole('switch', { name: 'Dark mode' }));

    expect(document.documentElement).toHaveClass('dark');
    expect(follow).not.toBeChecked();
    await waitFor(() => expect(patches).toEqual([{ theme: 'dark' }]));

    await userEvent.click(follow);
    expect(follow).toBeChecked();
    await waitFor(() => expect(patches).toEqual([{ theme: 'dark' }, { theme: 'system' }]));
  });

  it('[FR-PROF-004] downloads own data as JSON', async () => {
    // jsdom has no object URLs: capture the blob instead, restore afterwards.
    const original = Object.getOwnPropertyDescriptors(URL);
    const blobs: Blob[] = [];
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      blobs.push(blob as Blob);
      return 'blob:test';
    };
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    server.use(
      http.get('*/rest/v1/profiles', () => HttpResponse.json({ email: 'tenant1@example.com', full_name: 'Anna' })),
      http.get('*/rest/v1/push_subscriptions', () => HttpResponse.json([])),
    );
    await renderProfile();

    await userEvent.click(screen.getByRole('button', { name: 'Download my data' }));

    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    const data = JSON.parse(await blobs[0]!.text()) as Record<string, unknown>;
    expect(data).toMatchObject({
      account: { apartmentCode: 'A12', role: 'tenant' },
      profile: { email: 'tenant1@example.com', full_name: 'Anna' },
      reservations: [],
      waitlistEntries: [],
      pushSubscriptions: [],
    });
    click.mockRestore();
    Object.defineProperties(URL, original);
  });

  it('[FR-PROF-004] deleting asks for confirmation; keeping the account deletes nothing', async () => {
    const deleted = vi.fn();
    server.use(
      http.post('*/rest/v1/rpc/delete_my_account', () => (deleted(), new HttpResponse(null, { status: 204 }))),
    );
    await renderProfile();

    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete your account?' });
    expect(dialog).toHaveTextContent('This cannot be undone.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(deleted).not.toHaveBeenCalled();
  });

  it('[FR-PROF-004] deleting the account signs out and explains it on the sign-in page', async () => {
    const deleted = vi.fn();
    server.use(
      http.post('*/rest/v1/rpc/delete_my_account', () => (deleted(), new HttpResponse(null, { status: 204 }))),
    );
    const { router } = renderApp('/profile');

    await userEvent.click(await screen.findByRole('button', { name: 'Delete account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete your account?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Your account has been deleted.');
    expect(deleted).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe('/login');
  });
});

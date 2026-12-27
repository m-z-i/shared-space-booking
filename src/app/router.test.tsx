import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, expect, it } from 'vitest';
import { accountFixture } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';

const account = (changes: Partial<typeof accountFixture>) =>
  server.use(http.post('*/rest/v1/rpc/get_my_account', () => HttpResponse.json([{ ...accountFixture, ...changes }])));

describe('route guards and navigation', () => {
  afterEach(signOutTestUser);

  it('[FR-AUTH-003] sends visitors without a session to the login page', async () => {
    const { router } = renderApp('/');

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();
  });

  it('[FR-AUTH-004] keeps a stored session and shows the resident navigation', async () => {
    signInAs();
    renderApp('/');

    const nav = await screen.findByRole('navigation', { name: 'Main navigation' });
    expect(nav).toHaveTextContent('Home');
    expect(nav).toHaveTextContent('My reservations');
    expect(nav).toHaveTextContent('Profile');
    expect(nav).not.toHaveTextContent('Admin');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });

  it('[FR-WL-002] [FR-ADM-001] shows the admin entry to admins only, starting on the overview', async () => {
    signInAs('admin@example.com');
    account({ email: 'admin@example.com', role: 'admin', apartment_code: null });
    const { router } = renderApp('/admin');

    expect(await screen.findByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page');
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(await screen.findByRole('heading', { name: 'Overview', level: 1 })).toBeInTheDocument();
  });

  it('[FR-WL-002] sends residents away from the admin area', async () => {
    signInAs();
    const { router } = renderApp('/admin');

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('[FR-AUTH-003] signs out when the whitelist entry is gone', async () => {
    signInAs();
    server.use(http.post('*/rest/v1/rpc/get_my_account', () => HttpResponse.json([])));
    const { router } = renderApp('/');

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toEqual({ reason: 'revoked' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Your access has ended.');
  });

  it('[FR-PROF-001] [FR-PROF-002] asks for the name at first sign-in before the app can be used', async () => {
    signInAs();
    account({ full_name: null });
    let saved: unknown;
    server.use(
      http.patch('*/rest/v1/profiles', async ({ request }) => {
        saved = await request.json();
        account({});
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { router } = renderApp('/');

    expect(await screen.findByRole('heading', { name: "What's your name?" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/welcome');

    await userEvent.click(screen.getByRole('button', { name: "Let's start" }));
    expect(await screen.findByText('Enter your name (at most 80 characters).')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Full name'), '  Anna Kovács ');
    await userEvent.click(screen.getByRole('button', { name: "Let's start" }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(saved).toEqual({ full_name: 'Anna Kovács', phone: null, locale: 'en' });
  });

  it('[FR-AUTH-004] signs out from the profile', async () => {
    signInAs();
    const { router } = renderApp('/profile');

    expect(await screen.findByText('A12')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });

  it('[FR-AUTH-006] legal pages are public', async () => {
    const { router } = renderApp('/privacy');

    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy policy' })).toBeInTheDocument();
    expect(screen.getByText('The app never asks for or stores your location.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/privacy');
  });

  it('[FR-AUTH-008] the terms of use are public and linked in the footer', async () => {
    const { router } = renderApp('/terms');

    expect(await screen.findByRole('heading', { level: 1, name: 'Terms of use' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Fair use' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terms of use' })).toHaveAttribute('href', '/terms');
    expect(router.state.location.pathname).toBe('/terms');
  });

  it('[FR-PWA-004] a link to one reservation opens it highlighted on My reservations', async () => {
    signInAs();
    const id = '22222222-2222-4222-8222-222222222201';
    const { router } = renderApp(`/reservations/${id}`);

    await waitFor(() => expect(router.state.location.pathname).toBe('/reservations'));
    expect(router.state.location.search).toEqual({ highlight: id });
  });
});

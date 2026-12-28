import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';
import { renderWithProviders } from '@/test/render';
import { MaintenancePage } from './MaintenancePage';

const NOW = new Date('2027-01-05T10:00:00Z');

describe('MaintenancePage', () => {
  it('[NFR-AVAIL-002] says the site is not available right now', () => {
    renderWithProviders(<MaintenancePage maintenance={{}} now={NOW} />);

    expect(screen.getByRole('heading', { name: 'Under maintenance', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/not available right now/)).toBeInTheDocument();
    expect(screen.queryByText(/Expected back/)).not.toBeInTheDocument();
  });

  it('[NFR-AVAIL-002] shows the expected end in the complex timezone', () => {
    renderWithProviders(<MaintenancePage maintenance={{ until: new Date('2027-01-05T17:00:00Z') }} now={NOW} />);

    expect(screen.getByText(/^Expected back: .*06:00 PM/)).toBeInTheDocument();
  });

  it('[NFR-AVAIL-002] hides an expected end that has already passed', () => {
    renderWithProviders(<MaintenancePage maintenance={{ until: new Date('2027-01-05T09:00:00Z') }} now={NOW} />);

    expect(screen.queryByText(/Expected back/)).not.toBeInTheDocument();
  });
});

describe('maintenance mode routing', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    signOutTestUser();
  });

  it('[NFR-AVAIL-002] shows the maintenance page instead of the app, also to signed-in users', async () => {
    vi.stubEnv('VITE_MAINTENANCE_MODE', 'true');
    signInAs();
    const { router } = renderApp('/reservations');

    expect(await screen.findByRole('heading', { name: 'Under maintenance', level: 1 })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/maintenance');
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();
  });

  it('[NFR-AVAIL-002] blocks the sign-in page too', async () => {
    vi.stubEnv('VITE_MAINTENANCE_MODE', 'true');
    const { router } = renderApp('/login');

    await waitFor(() => expect(router.state.location.pathname).toBe('/maintenance'));
  });

  it('[NFR-AVAIL-002] [FR-AUTH-006] keeps the legal pages reachable', async () => {
    vi.stubEnv('VITE_MAINTENANCE_MODE', 'true');
    const { router } = renderApp('/imprint');

    expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('Under maintenance');
    expect(router.state.location.pathname).toBe('/imprint');
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toBeInTheDocument();
  });

  it('[NFR-AVAIL-002] sends the maintenance page back to the app when maintenance is off', async () => {
    const { router } = renderApp('/maintenance');

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });
});

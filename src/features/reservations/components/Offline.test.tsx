import { onlineManager } from '@tanstack/react-query';
import { cleanup, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resourcesFixture } from '@/test/fixtures';
import { server } from '@/test/msw/server';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';

const [, gym] = resourcesFixture;

// An upcoming gym reservation in two hours.
const start = new Date(Math.ceil((Date.now() + 2 * 3_600_000) / 300_000) * 300_000);
const end = new Date(start.getTime() + 3_600_000);
const reservation = {
  id: 'up-1',
  resource_id: gym?.id,
  period: `["${start.toISOString()}","${end.toISOString()}")`,
  party_size: 1,
  exclusive: false,
  status: 'booked',
  checked_in_at: null,
};

async function showReservations() {
  renderApp('/reservations');
  return screen.findByRole('region', { name: 'Current and upcoming' });
}

describe('My reservations offline', () => {
  beforeAll(async () => {
    await import('./ReservationsPage');
  });

  beforeEach(() => signInAs());

  afterEach(() => {
    onlineManager.setOnline(true);
    signOutTestUser();
  });

  it('[FR-PWA-002] shows the last fetched reservations after a reload without connection', async () => {
    server.use(http.get('*/rest/v1/reservations', () => HttpResponse.json([reservation])));
    expect(await within(await showReservations()).findByText('Gym space')).toBeInTheDocument();
    cleanup();

    // Reload while offline: the network is gone and queries pause.
    onlineManager.setOnline(false);
    server.use(http.get('*/rest/v1/*', () => HttpResponse.error()));
    const current = await showReservations();

    expect(within(current).getByText('Gym space')).toBeInTheDocument();
    expect(screen.getByText(/You are offline/)).toBeInTheDocument();
  });

  it('[FR-PWA-002] booking, cancelling and changing are disabled offline; the calendar still works', async () => {
    server.use(http.get('*/rest/v1/reservations', () => HttpResponse.json([reservation])));
    const current = await showReservations();
    const card = current;
    expect(await within(card).findByRole('button', { name: 'Cancel: Gym space' })).toBeEnabled();

    onlineManager.setOnline(false);

    expect(await within(card).findByRole('button', { name: 'Cancel: Gym space' })).toBeDisabled();
    expect(within(card).getByRole('button', { name: 'Change: Gym space' })).toBeDisabled();
    expect(within(card).getByRole('button', { name: 'Add to calendar: Gym space' })).toBeEnabled();
    expect(screen.getByText(/booking, cancelling and check-in need a connection/)).toBeInTheDocument();

    onlineManager.setOnline(true);
    expect(await within(card).findByRole('button', { name: 'Cancel: Gym space' })).toBeEnabled();
  });

  it('[FR-PWA-002] another user on the same device never sees the saved data', async () => {
    server.use(http.get('*/rest/v1/reservations', () => HttpResponse.json([reservation])));
    expect(await within(await showReservations()).findByText('Gym space')).toBeInTheDocument();
    cleanup();

    signInAs('tenant2@example.com', '00000000-0000-4000-8000-000000000003');
    onlineManager.setOnline(false);
    server.use(http.get('*/rest/v1/*', () => HttpResponse.error()));
    renderApp('/reservations');

    expect(await screen.findByRole('heading', { name: 'My reservations', level: 1 })).toBeInTheDocument();
    expect(screen.queryByText('Gym space')).not.toBeInTheDocument();
  });
});

import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resourcesFixture } from '@/test/fixtures';
import { server } from '@/test/msw/server';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';

const [treadmill, gym] = resourcesFixture;
const RUNNING = '20000000-0000-4000-8000-000000000001';
const UPCOMING = '20000000-0000-4000-8000-000000000002';

const range = (fromMinutes: number, toMinutes: number) => {
  const at = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
  return `["${at(fromMinutes)}","${at(toMinutes)}")`;
};
const rows = [
  { id: RUNNING, resource_id: treadmill?.id, period: range(-5, 25) },
  { id: UPCOMING, resource_id: gym?.id, period: range(120, 180) },
].map((r) => ({ ...r, party_size: 1, exclusive: true, status: 'booked', checked_in_at: null }));

function api() {
  const checkIns: unknown[] = [];
  server.use(
    http.get('*/rest/v1/reservations', () => HttpResponse.json(rows)),
    http.post('*/rest/v1/rpc/check_in', async ({ request }) => {
      checkIns.push(await request.json());
      return HttpResponse.json({ ...rows[0], status: 'checked_in' });
    }),
  );
  return checkIns;
}

describe('"Check in" from a notification', () => {
  beforeAll(async () => {
    await import('./ReservationsPage');
  });
  beforeEach(() => signInAs());
  afterEach(signOutTestUser);

  it('[FR-PWA-004] checks in the running reservation once and clears the link', async () => {
    const checkIns = api();
    const { router } = renderApp(`/reservations?checkin=${RUNNING}`);

    expect(await screen.findByText(/Checked in/)).toBeInTheDocument();
    expect(checkIns).toEqual([{ p_reservation_id: RUNNING }]);
    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it('[FR-PWA-004] does nothing for a reservation that has not started', async () => {
    const checkIns = api();
    const { router } = renderApp(`/reservations?checkin=${UPCOMING}`);

    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(await screen.findByRole('region', { name: 'Current and upcoming' })).toBeInTheDocument();
    expect(checkIns).toEqual([]);
  });
});

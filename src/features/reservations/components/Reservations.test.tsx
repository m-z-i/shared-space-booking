import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resourcesFixture } from '@/test/fixtures';
import { server } from '@/test/msw/server';
import { renderApp, signInAs } from '@/test/render-app';

// Tuesday 2026-12-22, 15:12 in Budapest.
const NOW = new Date('2026-12-22T14:12:00Z');
const [treadmill, gym, sauna] = resourcesFixture as [
  (typeof resourcesFixture)[number],
  (typeof resourcesFixture)[number],
  (typeof resourcesFixture)[number],
];

const row = (id: string, resourceId: string, from: string, to: string, changes: Record<string, unknown> = {}) => ({
  id,
  resource_id: resourceId,
  period: `["2026-${from}:00+00","2026-${to}:00+00")`,
  party_size: 1,
  exclusive: false,
  status: 'booked',
  ...changes,
});

const RUNNING = row('run-1', treadmill.id, '12-22 14:00', '12-22 14:45', { status: 'checked_in', exclusive: true });
const UPCOMING = row('up-1', gym.id, '12-22 16:00', '12-22 17:00', { party_size: 2 });
const PAST = row('past-1', sauna.id, '12-20 16:00', '12-20 17:00', { status: 'completed', exclusive: true });
const CANCELLED = row('past-2', gym.id, '12-19 16:00', '12-19 17:00', { status: 'cancelled' });

/** Serves the user's reservations and records RPC calls. */
function mockReservations(rows: unknown[] = [RUNNING, UPCOMING, PAST, CANCELLED]) {
  const calls: { rpc: string; body: unknown }[] = [];
  const listRequests: URL[] = [];
  server.use(
    http.get('*/rest/v1/reservations', ({ request }) => {
      listRequests.push(new URL(request.url));
      return HttpResponse.json(rows);
    }),
    http.post('*/rest/v1/rpc/:name', async ({ params, request }) => {
      const name = String(params.name);
      if (!['cancel_reservation', 'check_out', 'modify_reservation'].includes(name)) return undefined;
      calls.push({ rpc: name, body: await request.json() });
      return HttpResponse.json({ id: 'x' });
    }),
  );
  return { calls, listRequests };
}

// Load the lazy route components once, so the first test does not time out while they compile.
beforeAll(async () => {
  await Promise.all([import('./ReservationsPage'), import('@/features/booking/components/HomePage')]);
});

const user = () => userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });

describe('my reservations', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    signInAs();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('[FR-BOOK-003] lists running and upcoming reservations, past 30 days collapsed with status', async () => {
    const { listRequests } = mockReservations();
    renderApp('/reservations');

    const current = await screen.findByRole('region', { name: 'Current and upcoming' });
    const cards = within(current).getAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent('Treadmill 1');
    expect(cards[0]).toHaveTextContent('Now, until 03:45 PM');
    expect(cards[0]).toHaveTextContent('Checked in');
    expect(cards[1]).toHaveTextContent('Gym space');
    expect(cards[1]).toHaveTextContent('Today 05:00 PM–06:00 PM');
    expect(cards[1]).toHaveTextContent('2 places: you and your guests');

    const past = screen.getByText('Past 30 days').closest('details');
    expect(past).not.toHaveAttribute('open');
    expect(past).toHaveTextContent(/Sauna.*Completed/);
    expect(past).toHaveTextContent(/Gym space.*Cancelled/);

    // Only the user's own rows, from 30 days back (RLS would also return all rows to an admin).
    expect(listRequests[0]?.searchParams.get('user_id')).toMatch(/^eq\./);
    expect(listRequests[0]?.searchParams.get('period')).toBe('ov.[2026-11-22T14:12:00.000Z,)');
  });

  it('[FR-BOOK-003] says when there is nothing upcoming', async () => {
    mockReservations([PAST]);
    renderApp('/reservations');

    expect(await screen.findByText('You have no upcoming reservations.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Book something' })).toHaveAttribute('href', '/');
  });

  it('[FR-BOOK-004] cancelling asks first, then frees the time', async () => {
    const { calls } = mockReservations();
    renderApp('/reservations');

    await user().click(await screen.findByRole('button', { name: 'Cancel: Gym space' }));
    let dialog = screen.getByRole('dialog', { name: 'Cancel this reservation?' });
    expect(dialog).toHaveTextContent('Gym space, Today 05:00 PM–06:00 PM');
    await user().click(within(dialog).getByRole('button', { name: 'Keep it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls).toEqual([]);

    await user().click(screen.getByRole('button', { name: 'Cancel: Gym space' }));
    dialog = screen.getByRole('dialog', { name: 'Cancel this reservation?' });
    await user().click(within(dialog).getByRole('button', { name: 'Cancel it' }));

    expect(await screen.findByText(/Reservation cancelled/)).toBeInTheDocument();
    expect(calls).toEqual([{ rpc: 'cancel_reservation', body: { p_reservation_id: 'up-1' } }]);
  });

  it('[FR-CHK-004] a running reservation can be ended early after confirming', async () => {
    const { calls } = mockReservations();
    renderApp('/reservations');

    await user().click(await screen.findByRole('button', { name: 'End now: Treadmill 1' }));
    const dialog = screen.getByRole('dialog', { name: 'End it now?' });
    expect(dialog).toHaveTextContent('Treadmill 1: others can book the rest of the time until 03:45 PM.');
    await user().click(within(dialog).getByRole('button', { name: 'End now' }));

    expect(await screen.findByText(/Reservation ended/)).toBeInTheDocument();
    expect(calls).toEqual([{ rpc: 'check_out', body: { p_reservation_id: 'run-1' } }]);
    expect(screen.queryByRole('button', { name: 'Change: Treadmill 1' })).not.toBeInTheDocument();
  });

  it('[FR-BOOK-004] shows the server reason when cancelling fails', async () => {
    mockReservations();
    server.use(
      http.post('*/rest/v1/rpc/cancel_reservation', () =>
        HttpResponse.json({ code: 'SSB21', message: 'invalid_state' }, { status: 400 }),
      ),
    );
    renderApp('/reservations');

    await user().click(await screen.findByRole('button', { name: 'Cancel: Gym space' }));
    await user().click(screen.getByRole('button', { name: 'Cancel it' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "This action is not possible in the reservation's current state.",
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('[FR-BOOK-005] Save stays disabled until the period changes, then moves the same reservation', async () => {
    const { calls } = mockReservations();
    renderApp('/reservations');

    await user().click(await screen.findByRole('button', { name: 'Change: Gym space' }));
    const dialog = screen.getByRole('dialog', { name: 'Change this reservation?' });
    const start = await within(dialog).findByLabelText('Start');
    expect(start).toHaveDisplayValue('05:00 PM');
    expect(within(dialog).getByLabelText('End')).toHaveDisplayValue('06:00 PM');
    expect(within(dialog).getByRole('status')).toHaveTextContent('No change yet.');
    const save = within(dialog).getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();

    await user().selectOptions(start, '06:00 PM');
    expect(within(dialog).getByRole('status')).toHaveTextContent('New time: Today 06:00 PM–07:00 PM.');
    expect(save).toBeEnabled();
    await user().click(save);

    expect(await screen.findByText('Reservation changed.')).toBeInTheDocument();
    expect(calls).toEqual([
      {
        rpc: 'modify_reservation',
        body: {
          p_reservation_id: 'up-1',
          p_starts_at: '2026-12-22T17:00:00.000Z',
          p_ends_at: '2026-12-22T18:00:00.000Z',
        },
      },
    ]);
  });

  it('[FR-BOOK-005] the own period never blocks the new one; other bookings do', async () => {
    mockReservations();
    server.use(
      http.post('*/rest/v1/rpc/get_occupancy', () =>
        HttpResponse.json(
          [
            { id: 'up-1', places: 2, from: '16:00', to: '17:00', own: true },
            { id: 'other', places: 4, from: '17:00', to: '18:00', own: false },
          ].map((r) => ({
            kind: 'reservation',
            resource_id: gym.id,
            period: `["2026-12-22 ${r.from}:00+00","2026-12-22 ${r.to}:00+00")`,
            reservation_id: r.id,
            is_own: r.own,
            exclusive: false,
            party_size: r.places,
            checked_in: false,
            owner_apartment_code: null,
            owner_full_name: null,
            owner_phone: null,
            owner_email: null,
            reason: null,
          })),
        ),
      ),
    );
    renderApp('/reservations');

    await user().click(await screen.findByRole('button', { name: 'Change: Gym space' }));
    const dialog = screen.getByRole('dialog', { name: 'Change this reservation?' });
    const start = await within(dialog).findByLabelText('Start');
    const options = within(start)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(options).toContain('05:00 PM');
    expect(options).not.toContain('06:00 PM');
    const ends = within(within(dialog).getByLabelText('End'))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(ends.at(-1)).toBe('06:00 PM');
  });

  it('[FR-BOOK-006] each upcoming reservation can be added to Google or Apple Calendar', async () => {
    mockReservations();
    renderApp('/reservations');

    await user().click(await screen.findByRole('button', { name: 'Add to calendar: Gym space' }));
    const dialog = screen.getByRole('dialog', { name: 'Add to calendar' });
    const google = within(dialog).getByRole('link', { name: /Google Calendar/ });
    const url = new URL(google.getAttribute('href') ?? '');
    expect(url.searchParams.get('text')).toBe('Gym space');
    expect(url.searchParams.get('dates')).toBe('20261222T160000Z/20261222T170000Z');
    expect(google).toHaveAttribute('rel', 'noopener noreferrer');

    const blobs: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:test';
    });
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await user().click(within(dialog).getByRole('button', { name: 'Apple Calendar (.ics)' }));

    expect(click).toHaveBeenCalledOnce();
    expect(blobs[0]?.type).toBe('text/calendar;charset=utf-8');
    const ics = await blobs[0]?.text();
    expect(ics).toContain('UID:up-1@shared-space-booking');
    expect(ics).toContain('SUMMARY:Gym space');
    click.mockRestore();
  });
});

describe('book again', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    signInAs();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('[FR-BOOK-007] home shows own frequent bookings collapsed; a shortcut pre-fills the form', async () => {
    mockReservations([
      row('a', gym.id, '12-15 17:00', '12-15 18:00', { status: 'completed', party_size: 2 }),
      row('b', gym.id, '12-08 17:00', '12-08 18:00', { status: 'completed', party_size: 2 }),
    ]);
    renderApp('/');

    const summary = await screen.findByText('Book again');
    expect(summary.closest('details')).not.toHaveAttribute('open');
    const shortcut = screen.getByRole('link', { name: /Gym space.*06:00 PM, 1 hour.*2 places/ });
    expect(shortcut).toHaveTextContent('Free on this day');

    await user().click(shortcut);

    expect(await screen.findByText(/Pre-filled from your earlier bookings/)).toBeInTheDocument();
    expect(screen.getByLabelText('Start')).toHaveDisplayValue('06:00 PM');
    expect(screen.getByLabelText('End')).toHaveDisplayValue('07:00 PM');
    expect(screen.getByLabelText('Guests')).toHaveDisplayValue('1 guest');
  });

  it('[FR-BOOK-007] says so when the pre-filled time is not free on the selected day', async () => {
    mockReservations();
    renderApp(`/book/${gym.id}?day=2026-12-22&start=600&minutes=60&guests=0`);

    expect(await screen.findByText(/pre-filled time is not free on this day/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Book' })).toBeEnabled();
  });

  it('[FR-BOOK-007] shows no shortcuts without past reservations', async () => {
    mockReservations([]);
    renderApp('/');

    expect(await screen.findByRole('link', { name: /Gym space/ })).toBeInTheDocument();
    expect(screen.queryByText('Book again')).not.toBeInTheDocument();
  });
});

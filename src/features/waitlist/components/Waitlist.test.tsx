import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resourcesFixture } from '@/test/fixtures';
import { server } from '@/test/msw/server';
import { renderApp, signInAs } from '@/test/render-app';

// Tuesday 2026-12-22, 15:12 in Budapest.
const NOW = new Date('2026-12-22T14:12:00Z');
const [treadmill, gym] = resourcesFixture as [(typeof resourcesFixture)[number], (typeof resourcesFixture)[number]];

const entry = (changes: Record<string, unknown>) => ({
  id: 'w-1',
  resource_id: treadmill.id,
  period: '["2026-12-22 17:00:00+00","2026-12-22 17:30:00+00")',
  party_size: 1,
  exclusive: true,
  status: 'waiting',
  offer_expires_at: null,
  queue_no: 1,
  ...changes,
});

/** The treadmill is taken by someone else, 17:00–18:00 local unless given. */
function takenTreadmill(period = '["2026-12-22 16:00:00+00","2026-12-22 17:00:00+00")') {
  server.use(
    http.post('*/rest/v1/rpc/get_occupancy', () =>
      HttpResponse.json([
        {
          kind: 'reservation',
          resource_id: treadmill.id,
          period,
          reservation_id: 'other',
          is_own: false,
          exclusive: true,
          party_size: 1,
          checked_in: false,
          owner_apartment_code: 'E23',
          owner_full_name: null,
          owner_phone: null,
          owner_email: null,
          reason: null,
        },
      ]),
    ),
  );
}

function captureRpc(name: string, response: Record<string, unknown>, status = 200) {
  const bodies: unknown[] = [];
  server.use(
    http.post(`*/rest/v1/rpc/${name}`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(response, { status });
    }),
  );
  return bodies;
}

beforeAll(async () => {
  await Promise.all([
    import('@/features/reservations/components/ReservationsPage'),
    import('@/features/booking/components/HomePage'),
    import('@/features/booking/components/BookingPanel'),
  ]);
});

const user = () => userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });

describe('waitlist', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    signInAs();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('[FR-BOOK-008] after "just taken", joins the waitlist for exactly that period', async () => {
    server.use(
      http.post('*/rest/v1/rpc/create_reservation', () => {
        // Someone else was faster: the refreshed occupancy shows the period taken.
        takenTreadmill('["2026-12-22 17:00:00+00","2026-12-22 17:30:00+00")');
        return HttpResponse.json({ code: 'SSB10', message: 'slot_taken' }, { status: 400 });
      }),
    );
    const joins = captureRpc('join_waitlist', entry({}));
    renderApp(`/book/${treadmill.id}`);

    await user().click(await screen.findByRole('radio', { name: 'Pick a time' }));
    await user().selectOptions(screen.getByLabelText('Start'), '06:00 PM');
    await user().selectOptions(screen.getByLabelText('End'), '06:30 PM');
    await user().click(screen.getByRole('button', { name: 'Book' }));
    await user().click(await screen.findByRole('button', { name: 'Join the waitlist for this time' }));

    const form = screen.getByRole('form', { name: 'Join the waitlist' });
    expect(within(form).getByLabelText('Start')).toHaveDisplayValue('06:00 PM');
    expect(within(form).getByLabelText('End')).toHaveDisplayValue('06:30 PM');
    await user().click(within(form).getByRole('button', { name: 'Join the waitlist' }));

    expect(await screen.findByText(/You are on the waitlist/)).toBeInTheDocument();
    expect(joins).toEqual([
      {
        p_resource_id: treadmill.id,
        p_starts_at: '2026-12-22T17:00:00.000Z',
        p_ends_at: '2026-12-22T17:30:00.000Z',
        p_party_size: 1,
        p_exclusive: true,
      },
    ]);
  });

  it('[FR-BOOK-008] a taken time can be chosen to wait for; a free time should be booked instead', async () => {
    takenTreadmill();
    renderApp(`/book/${treadmill.id}`);

    await user().click(await screen.findByRole('radio', { name: 'Pick a time' }));
    await user().click(screen.getByRole('button', { name: 'Time you want is taken? Join the waitlist' }));
    const form = screen.getByRole('form', { name: 'Join the waitlist' });
    expect(within(form).getByRole('status')).toHaveTextContent('This time is free – book it instead.');
    expect(within(form).getByRole('button', { name: 'Join the waitlist' })).toBeDisabled();

    await user().selectOptions(within(form).getByLabelText('Start'), '05:00 PM');
    expect(within(form).getByRole('status')).toHaveTextContent('Today 05:00 PM–06:00 PM, 1 place');
    expect(within(form).getByRole('button', { name: 'Join the waitlist' })).toBeEnabled();

    await user().click(within(form).getByRole('button', { name: 'Back to booking' }));
    expect(screen.getByRole('button', { name: 'Book' })).toBeInTheDocument();
  });

  it('[BR-018] the waitlist limit is named', async () => {
    takenTreadmill();
    captureRpc('join_waitlist', { code: 'SSB27', message: 'waitlist_limit' }, 400);
    renderApp(`/book/${treadmill.id}`);

    await user().click(await screen.findByRole('radio', { name: 'Pick a time' }));
    await user().click(screen.getByRole('button', { name: 'Time you want is taken? Join the waitlist' }));
    const form = screen.getByRole('form', { name: 'Join the waitlist' });
    await user().selectOptions(within(form).getByLabelText('Start'), '05:00 PM');
    await user().click(within(form).getByRole('button', { name: 'Join the waitlist' }));

    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'You can wait for at most 3 times at once. Leave another waitlist first.',
    );
  });

  it('[FR-BOOK-008] my reservations shows the offer first and the waiting entries; only own entries are read', async () => {
    const requests: URL[] = [];
    server.use(
      http.get('*/rest/v1/waitlist_entries', ({ request }) => {
        requests.push(new URL(request.url));
        return HttpResponse.json([
          entry({ id: 'w-wait', resource_id: gym.id, party_size: 2, exclusive: false }),
          entry({ id: 'w-offer', status: 'offered', offer_expires_at: '2026-12-22T14:40:00Z' }),
        ]);
      }),
    );
    renderApp('/reservations');

    const regions = await screen.findAllByRole('region');
    expect(regions.map((r) => r.getAttribute('aria-labelledby'))).toEqual([
      'offers-heading',
      'current-heading',
      'waiting-heading',
    ]);
    const offer = screen.getByRole('region', { name: 'A place opened up' });
    expect(offer).toHaveTextContent('Treadmill 1');
    expect(offer).toHaveTextContent('Today 06:00 PM–06:30 PM');
    expect(offer).toHaveTextContent('Answer by 03:40 PM, then the next person in line gets it.');
    const waiting = screen.getByRole('region', { name: 'Waitlist' });
    expect(waiting).toHaveTextContent('Gym space');
    expect(waiting).toHaveTextContent('2 places: you and your guests');

    expect(requests[0]?.searchParams.get('user_id')).toMatch(/^eq\./);
    expect(requests[0]?.searchParams.get('status')).toBe('in.(waiting,offered)');
  });

  it('[FR-BOOK-008] accepting an offer creates the reservation and shows the confirmation', async () => {
    server.use(
      http.get('*/rest/v1/waitlist_entries', () =>
        HttpResponse.json([entry({ status: 'offered', offer_expires_at: '2026-12-22T14:40:00Z' })]),
      ),
      http.get('*/rest/v1/reservations', ({ request }) =>
        new URL(request.url).searchParams.get('id')
          ? HttpResponse.json({
              id: 'r-9',
              resource_id: treadmill.id,
              period: '["2026-12-22 17:00:00+00","2026-12-22 17:30:00+00")',
              party_size: 1,
              exclusive: true,
            })
          : HttpResponse.json([]),
      ),
    );
    const accepts = captureRpc('accept_waitlist_offer', entry({ status: 'accepted', reservation_id: 'r-9' }));
    const { router } = renderApp('/reservations');

    await user().click(await screen.findByRole('button', { name: 'Accept: Treadmill 1' }));

    expect(await screen.findByRole('heading', { name: 'Booked for you' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/booked/r-9');
    expect(accepts).toEqual([{ p_entry_id: 'w-1' }]);
  });

  it('[BR-018] when accepting breaks a rule, the rule is named and the offer passes on', async () => {
    server.use(
      http.get('*/rest/v1/waitlist_entries', () =>
        HttpResponse.json([entry({ status: 'offered', offer_expires_at: '2026-12-22T14:40:00Z' })]),
      ),
    );
    captureRpc('accept_waitlist_offer', entry({ status: 'declined', decline_reason: 'SSB13' }));
    renderApp('/reservations');

    await user().click(await screen.findByRole('button', { name: 'Accept: Treadmill 1' }));

    expect(await screen.findByText(/The offer for Treadmill 1 went to the next person\./)).toBeInTheDocument();
  });

  it('[FR-BOOK-008] an offer can be declined and a waiting entry left', async () => {
    let rows = [
      entry({ id: 'w-offer', status: 'offered', offer_expires_at: '2026-12-22T14:40:00Z' }),
      entry({ id: 'w-wait', resource_id: gym.id, exclusive: false }),
    ];
    server.use(http.get('*/rest/v1/waitlist_entries', () => HttpResponse.json(rows)));
    const declines = captureRpc('decline_waitlist_offer', {});
    const leaves = captureRpc('leave_waitlist', {});
    renderApp('/reservations');

    const decline = await screen.findByRole('button', { name: 'No thanks: Treadmill 1' });
    rows = rows.filter((r) => r.id !== 'w-offer');
    await user().click(decline);
    expect(
      await screen.findByText('You declined Treadmill 1. The next person in line gets the offer.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'A place opened up' })).not.toBeInTheDocument());

    rows = [];
    await user().click(screen.getByRole('button', { name: 'Leave the waitlist: Gym space' }));
    expect(await screen.findByText('You left the waitlist for Gym space.')).toBeInTheDocument();
    expect(declines).toEqual([{ p_entry_id: 'w-offer' }]);
    expect(leaves).toEqual([{ p_entry_id: 'w-wait' }]);
  });

  it('[FR-NOTIF-008] home shows an open offer with a link to answer it', async () => {
    server.use(
      http.get('*/rest/v1/waitlist_entries', () =>
        HttpResponse.json([entry({ status: 'offered', offer_expires_at: '2026-12-22T14:40:00Z' })]),
      ),
    );
    renderApp('/');

    const banner = await screen.findByRole('region', { name: 'A place opened up' });
    expect(banner).toHaveTextContent('Treadmill 1, Today 06:00 PM–06:30 PM');
    expect(within(banner).getByRole('link', { name: 'See the offer' })).toHaveAttribute('href', '/reservations');
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const occupancyRow = (changes: Record<string, unknown>) => ({
  kind: 'reservation',
  resource_id: gym.id,
  period: '["2026-12-22 14:00:00+00","2026-12-22 15:00:00+00")',
  reservation_id: crypto.randomUUID(),
  is_own: false,
  exclusive: false,
  party_size: 1,
  checked_in: false,
  owner_apartment_code: 'E23',
  owner_full_name: null,
  owner_phone: null,
  owner_email: null,
  reason: null,
  ...changes,
});

function captureBooking(id = 'r-1') {
  const requests: unknown[] = [];
  server.use(
    http.post('*/rest/v1/rpc/create_reservation', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      requests.push(body);
      return HttpResponse.json({ id, resource_id: body.p_resource_id });
    }),
    http.get('*/rest/v1/reservations', () =>
      HttpResponse.json({
        id,
        resource_id: treadmill.id,
        period: '["2026-12-22 16:00:00+00","2026-12-22 16:30:00+00")',
        party_size: 1,
        exclusive: true,
      }),
    ),
  );
  return requests;
}

/** The booking form's summary line (home also has a live region for its banner). */
const bookingStatus = () => within(screen.getByRole('region', { name: /^Book: / })).getByRole('status');

const user = () => userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });

describe('home and booking', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    signInAs();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('[FR-BOOK-001] shows every resource with its state today', async () => {
    renderApp('/');

    const treadmillCard = await screen.findByRole('link', { name: /Treadmill 1/ });
    expect(treadmillCard).toHaveTextContent('Free until 10:00 PM');
    expect(screen.getByRole('link', { name: /Gym/ })).toHaveTextContent('Now 5 / 5 places free');
    expect(screen.getByRole('link', { name: /Sauna/ })).toHaveTextContent('Bookable from 04:15 PM');
    expect(screen.getByRole('link', { name: /Swimming pool/ })).toHaveTextContent('Out of season');
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent('Partly booked');
  });

  it('[BR-020] an out-of-season amenity is dimmed but still opens the booking panel', async () => {
    renderApp('/');

    const pool = await screen.findByRole('link', { name: /Swimming pool/ });
    expect(pool).toHaveAttribute('data-dimmed');
    // The status line is dimmed too, with the AA-contrast muted colour rather than opacity.
    const status = within(pool).getByText('Out of season');
    expect(status).toHaveClass('text-muted-foreground');
    expect(status.className).not.toMatch(/opacity/);
    expect(within(screen.getByRole('link', { name: /Treadmill 1/ })).getByText(/Free until/)).not.toHaveClass(
      'text-muted-foreground',
    );
    expect(pool).toHaveAttribute('href', expect.stringMatching(/^\/book\//) as string);
    expect(screen.getByRole('link', { name: /Treadmill 1/ })).not.toHaveAttribute('data-dimmed');
  });

  it('[FR-BOOK-001] the legend comes after the last amenity', async () => {
    renderApp('/');

    await screen.findByRole('link', { name: /Treadmill 1/ });
    const legend = screen.getByRole('list', { name: 'Legend' });
    const lastCard = screen
      .getAllByRole('link', { name: /./ })
      .filter((link) => link.closest('section'))
      .at(-1);
    expect(lastCard).toBeDefined();
    expect(lastCard?.compareDocumentPosition(legend)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('[BR-005] the day picker covers the advance window', async () => {
    renderApp('/');

    const days = await screen.findByRole('navigation', { name: 'Choose a day' });
    const links = within(days).getAllByRole('link');
    expect(links).toHaveLength(31);
    expect(links[0]).toHaveAttribute('aria-current', 'date');
    expect(links[0]).toHaveTextContent('Today');
  });

  it('[FR-BOOK-001] another day keeps the chosen day and the Home menu item highlighted', async () => {
    renderApp('/?day=2026-12-24');

    const days = await screen.findByRole('navigation', { name: 'Choose a day' });
    const selected = within(days)
      .getAllByRole('link')
      .filter((link) => link.dataset.selected === 'true');
    expect(selected).toHaveLength(1);
    expect(selected[0]).toHaveTextContent('24');
    const menu = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(menu).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });

  it('[FR-BOOK-001] shows owners as their visibility allows and who checked in', async () => {
    server.use(
      http.post('*/rest/v1/rpc/get_occupancy', () =>
        HttpResponse.json([
          occupancyRow({ owner_apartment_code: 'B12', party_size: 3, checked_in: true }),
          occupancyRow({ owner_apartment_code: 'A34', owner_full_name: 'Anna Kovács', owner_phone: '+36 30 123 4567' }),
        ]),
      ),
    );
    renderApp(`/book/${gym.id}`);

    const occupancy = await screen.findByRole('list', { name: 'Occupancy on this day' });
    expect(occupancy).toHaveTextContent('03:00 PM–04:00 PM1 / 5 places free');
    expect(occupancy).toHaveTextContent('B12 · 3 people');
    expect(occupancy).toHaveTextContent('checked in');
    expect(occupancy).toHaveTextContent('A34 · Anna Kovács');
    expect(within(occupancy).getByRole('link', { name: '+36 30 123 4567' })).toHaveAttribute(
      'href',
      'tel:+36 30 123 4567',
    );
  });

  it('[BR-026] an owner without an apartment code shows as "Someone" unless their name is public', async () => {
    server.use(
      http.post('*/rest/v1/rpc/get_occupancy', () =>
        HttpResponse.json([
          occupancyRow({ owner_apartment_code: null, party_size: 2 }),
          occupancyRow({ owner_apartment_code: null, owner_full_name: 'Joe Outsider' }),
        ]),
      ),
    );
    renderApp(`/book/${gym.id}`);

    const occupancy = await screen.findByRole('list', { name: 'Occupancy on this day' });
    expect(occupancy).toHaveTextContent('Someone · 2 people');
    expect(occupancy).toHaveTextContent('Joe Outsider');
    expect(occupancy).not.toHaveTextContent('Someone · Joe Outsider');
  });

  it('[FR-BOOK-002] books a chosen period and shows the confirmation', async () => {
    const requests = captureBooking();
    const { router } = renderApp(`/book/${treadmill.id}`);

    await user().click(await screen.findByRole('radio', { name: 'Pick a time' }));
    const start = screen.getByLabelText('Start');
    expect(start).toHaveDisplayValue('03:15 PM'); // first step after now (FR-BOOK-001)
    await user().selectOptions(start, '05:00 PM');
    await user().selectOptions(screen.getByLabelText('End'), '05:30 PM');
    expect(bookingStatus()).toHaveTextContent('Today 05:00 PM–05:30 PM, 1 place');
    await user().click(screen.getByRole('button', { name: 'Book' }));

    expect(await screen.findByRole('heading', { name: 'Booked for you' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/booked/r-1');
    expect(requests).toEqual([
      {
        p_resource_id: treadmill.id,
        p_starts_at: '2026-12-22T16:00:00.000Z',
        p_ends_at: '2026-12-22T16:30:00.000Z',
        p_party_size: 1,
        p_exclusive: true,
      },
    ]);
    expect(screen.getByText('Today 05:00 PM–05:30 PM')).toBeInTheDocument();
  });

  it('[FR-BOOK-006] the confirmation offers Google and Apple calendar export', async () => {
    captureBooking();
    renderApp('/booked/r-1');

    const google = await screen.findByRole('link', { name: /Google Calendar/ });
    expect(new URL(google.getAttribute('href') ?? '').searchParams.get('dates')).toBe(
      '20261222T160000Z/20261222T163000Z',
    );
    expect(screen.getByRole('button', { name: 'Apple Calendar (.ics)' })).toBeInTheDocument();
  });

  it('[FR-BOOK-002] shows "just taken" when someone else was faster', async () => {
    server.use(
      http.post('*/rest/v1/rpc/create_reservation', () =>
        HttpResponse.json({ code: 'SSB10', message: 'slot_taken', details: null, hint: null }, { status: 400 }),
      ),
    );
    renderApp(`/book/${treadmill.id}`);

    await user().click(await screen.findByRole('radio', { name: 'Pick a time' }));
    await user().click(screen.getByRole('button', { name: 'Book' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sorry, someone just booked this time.');
  });

  it('[BR-017] shared bookings include guests in the party size', async () => {
    const requests = captureBooking();
    renderApp(`/book/${gym.id}`);

    await user().click(await screen.findByRole('radio', { name: 'Pick a time' }));
    await user().selectOptions(screen.getByLabelText('Guests'), '2 guests');
    expect(bookingStatus()).toHaveTextContent('3 places');
    await user().click(screen.getByRole('button', { name: 'Book' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({ p_party_size: 3, p_exclusive: false });
  });

  it('[FR-BOOK-009] "Start now" is preselected and starts for the chosen duration', async () => {
    const requests: unknown[] = [];
    server.use(
      http.post('*/rest/v1/rpc/quick_start', async ({ request }) => {
        requests.push(await request.json());
        return HttpResponse.json({ id: 'q-1', resource_id: treadmill.id });
      }),
    );
    const { router } = renderApp(`/book/${treadmill.id}`);

    expect(await screen.findByRole('radio', { name: 'Start now' })).toBeChecked();
    expect(screen.getByText('Now, 03:10 PM')).toBeInTheDocument();
    const duration = screen.getByLabelText('Duration');
    expect(duration).toHaveDisplayValue('1 hour');
    await user().selectOptions(duration, '30 min');
    expect(bookingStatus()).toHaveTextContent('Today 03:10 PM–03:40 PM, 1 place');
    await user().click(screen.getByRole('button', { name: 'Start now' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/booked/q-1'));
    expect(requests).toEqual([{ p_resource_id: treadmill.id, p_minutes: 30, p_party_size: 1, p_exclusive: true }]);
  });

  it('[BR-021] names the busy time and offers the longest free duration, never shortening silently', async () => {
    server.use(
      http.post('*/rest/v1/rpc/get_occupancy', () =>
        HttpResponse.json([
          occupancyRow({
            resource_id: treadmill.id,
            period: '["2026-12-22 14:40:00+00","2026-12-22 15:00:00+00")',
          }),
        ]),
      ),
    );
    renderApp(`/book/${treadmill.id}`);

    const duration = await screen.findByLabelText('Duration');
    expect(duration).toHaveDisplayValue('30 min');
    await user().selectOptions(duration, '45 min');

    expect(bookingStatus()).toHaveTextContent('Not free from 03:40 PM, so it can’t start now for 45 min.');
    expect(screen.getByRole('button', { name: 'Start now' })).toBeDisabled();
    await user().click(screen.getByRole('button', { name: 'Start for 30 min (until 03:40 PM)' }));
    expect(duration).toHaveDisplayValue('30 min');
    expect(screen.getByRole('button', { name: 'Start now' })).toBeEnabled();
  });

  it('[BR-024] the sauna has no "Start now" because of its lead time', async () => {
    renderApp(`/book/${sauna.id}`);

    expect(await screen.findByLabelText('Start')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Start now' })).not.toBeInTheDocument();
  });

  it('[BR-014] the sauna can be booked privately, without guests', async () => {
    const requests = captureBooking();
    renderApp(`/book/${sauna.id}`);

    await user().click(await screen.findByRole('radio', { name: 'Private' }));
    expect(screen.queryByLabelText('Guests')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Start')).toHaveDisplayValue('04:15 PM');
    await user().click(screen.getByRole('button', { name: 'Book' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({ p_party_size: 1, p_exclusive: true });
  });

  it('[BR-020] a resource out of season cannot be booked', async () => {
    renderApp(`/book/${resourcesFixture[3]?.id ?? ''}`);

    const panel = await screen.findByRole('region', { name: 'Book: Swimming pool' });
    expect(await within(panel).findByText('Out of season. Season: May 1 – September 30.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Book' })).not.toBeInTheDocument();
  });
});

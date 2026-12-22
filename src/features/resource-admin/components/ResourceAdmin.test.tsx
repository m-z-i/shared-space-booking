import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fetchResources } from '@/features/resources/api';
import { localDay, minutesIntoDay } from '@/lib/datetime';
import { openingHoursFixture, resourcesFixture } from '@/test/fixtures';
import { accountFixture } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';

type Row = Record<string, unknown>;

const [treadmill, gym, sauna, pool] = resourcesFixture.map((r) => ({ ...r, active: true }));
const resources = [treadmill, gym, sauna, { ...pool, active: false }] as Row[];

// A sauna reservation starting in two hours, owned by Éva.
const start = new Date(Math.ceil((Date.now() + 2 * 3_600_000) / 300_000) * 300_000);
const end = new Date(start.getTime() + 3_600_000);
const reservation = {
  id: 'r-eva',
  period: `["${start.toISOString()}","${end.toISOString()}")`,
  profiles: { full_name: 'Éva Szabó', email: 'eva@example.com' },
};

/** `YYYY-MM-DDTHH:mm` in complex time, as a datetime-local input holds it. */
function localInput(date: Date): string {
  const day = localDay(date);
  const minutes = minutesIntoDay(date, day);
  return `${day}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function adminApi() {
  const calls = {
    patches: [] as Row[],
    inserts: [] as Row[],
    rpc: [] as { name: string; body: Row }[],
    maintenance: [] as Row[],
    cleaning: [] as Row[],
  };
  server.use(
    http.post('*/rest/v1/rpc/get_my_account', () =>
      HttpResponse.json([{ ...accountFixture, email: 'admin@example.com', role: 'admin', apartment_code: null }]),
    ),
    http.get('*/rest/v1/resources', ({ request }) => {
      const id = new URL(request.url).searchParams.get('id')?.replace('eq.', '');
      return HttpResponse.json(id ? resources.find((r) => r.id === id) : resources);
    }),
    http.patch('*/rest/v1/resources', async ({ request }) => {
      calls.patches.push((await request.json()) as Row);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post('*/rest/v1/resources', async ({ request }) => {
      calls.inserts.push((await request.json()) as Row);
      return HttpResponse.json({ id: 'new-resource-id' }, { status: 201 });
    }),
    http.get('*/rest/v1/resource_opening_hours', ({ request }) => {
      const id = new URL(request.url).searchParams.get('resource_id')?.replace('eq.', '');
      return HttpResponse.json(id ? openingHoursFixture.filter((h) => h.resource_id === id) : openingHoursFixture);
    }),
    http.get('*/rest/v1/resource_cleaning_windows', () => HttpResponse.json([])),
    http.get('*/rest/v1/maintenance_windows', () => HttpResponse.json([])),
    http.get('*/rest/v1/reservations', ({ request }) =>
      HttpResponse.json(
        new URL(request.url).searchParams.get('resource_id') === `eq.${sauna?.id}` ? [reservation] : [],
      ),
    ),
    http.post('*/rest/v1/maintenance_windows', async ({ request }) => {
      calls.maintenance.push((await request.json()) as Row);
      return new HttpResponse(null, { status: 201 });
    }),
    http.post('*/rest/v1/resource_cleaning_windows', async ({ request }) => {
      calls.cleaning.push((await request.json()) as Row);
      return new HttpResponse(null, { status: 201 });
    }),
    http.post('*/rest/v1/rpc/:name', async ({ params, request }) => {
      const name = String(params.name);
      if (name === 'get_my_account') return undefined;
      calls.rpc.push({ name, body: (await request.json()) as Row });
      return HttpResponse.json(name === 'admin_cancel_reservations' ? 1 : null);
    }),
  );
  return calls;
}

async function openEditor(name: string) {
  renderApp('/admin/resources');
  await userEvent.click(await screen.findByRole('link', { name }));
  return screen.findByRole('heading', { name, level: 1 });
}

describe('Resources (admin)', () => {
  beforeAll(async () => {
    await import('./ResourcesAdminPage');
    await import('./ResourceEditorPage');
    await import('@/features/admin/components/AdminLayout');
  });

  beforeEach(() => signInAs('admin@example.com'));
  afterEach(signOutTestUser);

  it('[FR-RES-002] residents get only active resources', async () => {
    let query = '';
    server.use(
      http.get('*/rest/v1/resources', ({ request }) => {
        query = new URL(request.url).search;
        return HttpResponse.json([]);
      }),
    );

    await fetchResources();

    expect(new URLSearchParams(query).get('active')).toBe('eq.true');
  });

  it('[FR-RES-001] lists all resources, marks inactive ones and reorders them', async () => {
    const calls = adminApi();
    renderApp('/admin/resources');

    const pool = (await screen.findByRole('link', { name: 'Swimming pool' })).closest('li');
    expect(pool).toHaveTextContent('Not bookable');
    expect(pool).toHaveTextContent('Seasonal');
    expect(screen.getByRole('button', { name: 'Move up: Treadmill 1' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Move up: Swimming pool' }));

    await waitFor(() =>
      expect(calls.rpc).toEqual([
        { name: 'reorder_resources', body: { p_ids: [treadmill?.id, gym?.id, pool && resources[3]?.id, sauna?.id] } },
      ]),
    );
  });

  it('[FR-RES-003] changes rules and opening hours; new rules apply to new bookings', async () => {
    const calls = adminApi();
    await openEditor('Sauna');

    const longest = screen.getByLabelText('Longest booking (minutes)');
    await userEvent.clear(longest);
    await userEvent.type(longest, '90');
    await userEvent.click(screen.getByRole('switch', { name: 'Same hours every day' }));
    await userEvent.click(screen.getByRole('switch', { name: /^Sunday/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved. New rules apply to new bookings only.')).toBeInTheDocument();
    expect(calls.patches[0]).toMatchObject({ max_minutes: 90, capacity: 4, booking_mode: 'exclusive_or_shared' });
    const hours = calls.rpc.find((c) => c.name === 'set_opening_hours')?.body;
    expect(hours?.p_resource_id).toBe(sauna?.id);
    expect((hours?.p_hours as Row[]).map((h) => h.iso_weekday)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('[FR-RES-001] validates like the database before saving', async () => {
    const calls = adminApi();
    await openEditor('Sauna');

    const places = screen.getByLabelText('Places');
    await userEvent.clear(places);
    await userEvent.type(places, '1');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Enter at least 2 places.')).toBeInTheDocument();
    expect(calls.patches).toEqual([]);
  });

  it('[FR-RES-002] deactivating asks what happens to upcoming reservations', async () => {
    const calls = adminApi();
    await openEditor('Sauna');

    await userEvent.click(screen.getByRole('switch', { name: /^Bookable(?! only)/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog', { name: 'What about the existing reservations?' });
    expect(dialog).toHaveTextContent('There is 1 upcoming reservation.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel and notify' }));

    await waitFor(() =>
      expect(calls.rpc).toContainEqual({
        name: 'admin_cancel_reservations',
        body: { p_ids: ['r-eva'], p_reason: 'resource_deactivated' },
      }),
    );
    expect(calls.patches[0]).toMatchObject({ active: false });
  });

  it('[FR-RES-004] maintenance lists the reservations it hits and can cancel them', async () => {
    const calls = adminApi();
    await openEditor('Sauna');

    await userEvent.click(screen.getByRole('button', { name: 'Add maintenance' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add maintenance' });
    // datetime-local cannot be typed character by character in jsdom.
    fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: localInput(start) } });
    fireEvent.change(within(dialog).getByLabelText('End'), { target: { value: localInput(end) } });
    await userEvent.type(within(dialog).getByLabelText('Reason (optional)'), 'Repair');

    expect(dialog).toHaveTextContent('Affects 1 reservation:');
    expect(dialog).toHaveTextContent('Éva Szabó');
    expect(within(dialog).getByRole('switch', { name: /Cancel affected reservations/ })).toBeChecked();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(calls.rpc).toContainEqual({
        name: 'admin_cancel_reservations',
        body: { p_ids: ['r-eva'], p_reason: 'Repair' },
      }),
    );
    expect(calls.maintenance).toEqual([
      { resource_id: sauna?.id, period: `[${start.toISOString()},${end.toISOString()})`, reason: 'Repair' },
    ]);
  });

  it('[FR-RES-006] adds a weekly cleaning window', async () => {
    const calls = adminApi();
    await openEditor('Gym space');

    await userEvent.click(screen.getByRole('button', { name: 'Add cleaning' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add cleaning' });
    await userEvent.selectOptions(within(dialog).getByLabelText('Day'), '3');
    expect(dialog).toHaveTextContent('No reservations are affected.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(calls.cleaning).toEqual([{ resource_id: gym?.id, iso_weekday: 3, starts_at: '08:00', ends_at: '09:00' }]),
    );
  });

  it('[FR-RES-001] creates a new resource and opens it', async () => {
    const calls = adminApi();
    const { router } = renderApp('/admin/resources/new');

    await screen.findByRole('heading', { name: 'New amenity', level: 1 });
    await userEvent.type(screen.getByLabelText('Key'), 'sauna-2');
    await userEvent.type(screen.getByLabelText('Name in Hungarian'), 'Szauna 2');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/resources/new-resource-id'));
    expect(calls.inserts[0]).toMatchObject({
      key: 'sauna-2',
      name: { hu: 'Szauna 2' },
      booking_mode: 'exclusive',
      capacity: 1,
      active: true,
    });
    expect(calls.rpc[0]?.name).toBe('set_opening_hours');
  });
});

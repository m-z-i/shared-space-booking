import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resourcesFixture } from '@/test/fixtures';
import { accountFixture } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';

type Row = Record<string, unknown>;

const [treadmill, gym, sauna] = resourcesFixture;
const ADMIN_ID = '99999999-9999-4999-8999-999999999999';

const at = (minutes: number) => new Date(Math.floor(Date.now() / 60_000) * 60_000 + minutes * 60_000);
const period = (from: number, to: number) => `["${at(from).toISOString()}","${at(to).toISOString()}")`;

const eva = { full_name: 'Éva Szabó', email: 'eva@example.com' };
const gabor = { full_name: 'Gábor Kiss', email: 'gabor@example.com' };

function row(id: string, resource: typeof treadmill, from: number, to: number, overrides: Row = {}): Row {
  return {
    id,
    resource_id: resource?.id,
    period: period(from, to),
    status: 'booked',
    checked_in_at: null,
    party_size: 1,
    exclusive: false,
    cancel_reason: null,
    profiles: eva,
    ...overrides,
  };
}

const reservations = [
  row('r-treadmill', treadmill, -10, 20),
  row('r-gym', gym, -15, 45, { party_size: 2, status: 'checked_in', profiles: gabor }),
  row('r-sauna', sauna, 120, 180, { profiles: gabor }),
  row('r-cancelled', sauna, 200, 260, { status: 'cancelled', cancel_reason: 'Ill' }),
];

const settings = {
  timezone: 'Europe/Budapest',
  max_future_bookings: 3,
  max_per_resource_per_day: 2,
  waitlist_offer_minutes: 30,
  email_password_enabled: false,
  whitelist_enabled: true,
  email_daily_budget: 100,
};

const audit = [
  {
    id: 3,
    created_at: at(-5).toISOString(),
    actor_id: ADMIN_ID,
    action: 'update',
    entity: 'settings',
    entity_id: 'true',
    before: { max_future_bookings: 3, updated_at: 'a' },
    after: { max_future_bookings: 4, updated_at: 'b' },
  },
  {
    id: 2,
    created_at: at(-60).toISOString(),
    actor_id: null,
    action: 'insert',
    entity: 'allowed_emails',
    entity_id: 'eva@example.com',
    before: null,
    after: { email: 'eva@example.com' },
  },
];

function adminApi(overrides: { settings?: Row; preview?: Row } = {}) {
  const calls = { rpc: [] as { name: string; body: Row }[], patches: [] as { body: Row; query: string }[] };
  server.use(
    http.post('*/rest/v1/rpc/get_my_account', () =>
      HttpResponse.json([{ ...accountFixture, email: 'admin@example.com', role: 'admin', apartment_code: null }]),
    ),
    http.get('*/rest/v1/reservations', () => HttpResponse.json(reservations)),
    http.get('*/rest/v1/allowed_emails', () =>
      HttpResponse.json([
        { email: 'admin@example.com', apartment_code: null, label: null, note: null, role: 'admin', active: true },
        { email: 'eva@example.com', apartment_code: 'A-101', label: null, note: null, role: 'tenant', active: true },
        { email: 'gabor@example.com', apartment_code: 'B-204', label: null, note: null, role: 'tenant', active: true },
      ]),
    ),
    http.get('*/rest/v1/profiles', () =>
      HttpResponse.json([{ id: ADMIN_ID, email: 'admin@example.com', full_name: 'Admin' }]),
    ),
    http.get('*/rest/v1/maintenance_windows', () =>
      HttpResponse.json([{ id: 'm1', resource_id: sauna?.id, period: period(1440, 1500), reason: 'Heater repair' }]),
    ),
    http.get('*/rest/v1/settings', () => HttpResponse.json({ ...settings, ...overrides.settings })),
    http.patch('*/rest/v1/settings', async ({ request }) => {
      calls.patches.push({ body: (await request.json()) as Row, query: new URL(request.url).search });
      return new HttpResponse(null, { status: 204 });
    }),
    http.get('*/rest/v1/audit_log', () => HttpResponse.json(audit)),
    http.post('*/rest/v1/rpc/:name', async ({ params, request }) => {
      const name = String(params.name);
      if (name === 'get_my_account' || name === 'email_password_enabled') return undefined;
      calls.rpc.push({ name, body: (await request.json()) as Row });
      if (name === 'admin_overview')
        return HttpResponse.json({
          emailsSentToday: 7,
          emailDailyBudget: 100,
          lastBackup: { finishedAt: at(-300).toISOString(), success: true },
        });
      if (name === 'whitelist_purge_preview')
        return HttpResponse.json([overrides.preview ?? { accounts: 0, reservations: 0 }]);
      return HttpResponse.json(null);
    }),
  );
  return calls;
}

describe('Admin operations', () => {
  beforeAll(async () => {
    await import('./OverviewPage');
    await import('./ReservationsAdminPage');
    await import('./SettingsPage');
    await import('./AdminLayout');
  });

  beforeEach(() => signInAs('admin@example.com'));
  afterEach(signOutTestUser);

  it('[FR-ADM-001] shows what runs now, maintenance, e-mails and the last backup', async () => {
    adminApi();
    renderApp('/admin');

    const table = await screen.findByRole('table', { name: "Today's reservations per amenity" });
    const treadmillRow = await within(table).findByRole('row', { name: /Treadmill 1/ });
    await waitFor(() => expect(treadmillRow).toHaveTextContent(/A-101, until/));
    expect(within(table).getByRole('row', { name: /Gym space/ })).toHaveTextContent('3 / 5 places free');
    expect(within(table).getByRole('row', { name: /Sauna/ })).toHaveTextContent(/Free until .*1$/);

    expect(screen.getByRole('region', { name: 'Running now' })).toHaveTextContent('2 reservations');
    expect(screen.getByRole('region', { name: 'Running now' })).toHaveTextContent('1 checked in');
    expect(screen.getByRole('region', { name: 'Upcoming maintenance' })).toHaveTextContent('Heater repair');
    expect(await screen.findByText('7 / 100')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Last backup' })).toHaveTextContent(/Successful, /);
  });

  it('[FR-ADM-002] lists every reservation with its owner and filters them', async () => {
    adminApi();
    renderApp('/admin/reservations');

    const table = await screen.findByRole('table', { name: '4 reservations' });
    expect(await within(table).findAllByRole('rowheader', { name: /Éva Szabó, A-101/ })).toHaveLength(2);
    expect(within(table).getByText('Ill').closest('tr')).toHaveTextContent('Cancelled');

    await userEvent.type(screen.getByLabelText('Resident name, e-mail or apartment code'), 'b-204');
    expect(await screen.findByRole('table', { name: '2 reservations' })).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'checkedIn');
    const filtered = await screen.findByRole('table', { name: '1 reservation' });
    expect(filtered).toHaveTextContent('Gym space');
    expect(filtered).toHaveTextContent('Checked in');
  });

  it('[FR-ADM-002] cancelling needs a reason, which goes to the resident', async () => {
    const calls = adminApi();
    renderApp('/admin/reservations');

    const table = await screen.findByRole('table', { name: '4 reservations' });
    expect(within(table).getAllByRole('button', { name: /^Cancel:/ })).toHaveLength(3);
    const [sauna] = await within(table).findAllByRole('button', { name: /^Cancel: Gábor Kiss, B-204, Sauna/ });
    if (sauna) await userEvent.click(sauna);

    const dialog = await screen.findByRole('dialog', { name: "Cancel this resident's reservation?" });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel reservation' }));
    expect(within(dialog).getByText('Enter a reason.')).toBeInTheDocument();
    expect(calls.rpc.filter((c) => c.name === 'cancel_reservation')).toEqual([]);

    await userEvent.type(within(dialog).getByLabelText('Reason'), '  Pipe burst  ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel reservation' }));

    await waitFor(() =>
      expect(calls.rpc.filter((c) => c.name === 'cancel_reservation')).toEqual([
        { name: 'cancel_reservation', body: { p_reservation_id: 'r-sauna', p_reason: 'Pipe burst' } },
      ]),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('[FR-ADM-003] saves global limits, sign-in options and the timezone', async () => {
    const calls = adminApi();
    renderApp('/admin/settings');

    const upcoming = await screen.findByLabelText('Upcoming reservations per person, at most');
    expect(screen.getByLabelText('Timezone')).toHaveValue('Europe/Budapest');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await userEvent.clear(upcoming);
    await userEvent.type(upcoming, '99');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a whole number from 1 to 50.')).toBeInTheDocument();
    expect(calls.patches).toEqual([]);

    await userEvent.clear(upcoming);
    await userEvent.type(upcoming, '5');
    await userEvent.click(screen.getByRole('switch', { name: /^E-mail \+ password/ }));
    await userEvent.selectOptions(screen.getByLabelText('Timezone'), 'Europe/Lisbon');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(calls.patches).toHaveLength(1));
    expect(calls.patches[0]?.body).toEqual({
      max_future_bookings: 5,
      max_per_resource_per_day: 2,
      waitlist_offer_minutes: 30,
      email_daily_budget: 100,
      email_password_enabled: true,
      whitelist_enabled: true,
      timezone: 'Europe/Lisbon',
    });
    expect(new URLSearchParams(calls.patches[0]?.query).get('id')).toBe('eq.true');
    expect(await screen.findByRole('status')).toHaveTextContent('Saved.');
  });

  it('[FR-WL-007] switching the whitelist off saves without asking', async () => {
    const calls = adminApi();
    renderApp('/admin/settings');

    await userEvent.click(await screen.findByRole('switch', { name: /Only residents on the list/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(calls.patches).toHaveLength(1));
    expect(calls.patches[0]?.body).toMatchObject({ whitelist_enabled: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('[FR-WL-007] switching the whitelist on shows what is deleted and saves only after confirming', async () => {
    const calls = adminApi({ settings: { whitelist_enabled: false }, preview: { accounts: 3, reservations: 2 } });
    renderApp('/admin/settings');

    const toggle = await screen.findByRole('switch', { name: /Only residents on the list/ });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    const dialog = await screen.findByRole('dialog', { name: 'Limit access to the residents list?' });
    expect(
      await within(dialog).findByText(
        '3 accounts will be deleted. 2 upcoming or running reservations will be cancelled.',
      ),
    ).toBeInTheDocument();
    expect(calls.rpc.map((c) => c.name)).toContain('whitelist_purge_preview');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.patches).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const again = await screen.findByRole('dialog');
    await userEvent.click(await within(again).findByRole('button', { name: 'Limit access' }));

    await waitFor(() => expect(calls.patches).toHaveLength(1));
    expect(calls.patches[0]?.body).toMatchObject({ whitelist_enabled: true });
  });

  it('[FR-ADM-004] shows the audit log with who changed what', async () => {
    adminApi();
    renderApp('/admin/settings');

    const table = await screen.findByRole('table', { name: 'Audit log' });
    const settingsRow = await within(table).findByRole('row', { name: /Settings changed/ });
    await waitFor(() => expect(settingsRow).toHaveTextContent('admin@example.com'));
    expect(settingsRow).toHaveTextContent('upcoming per person: 3 → 4');
    expect(settingsRow).not.toHaveTextContent('updated_at');

    const residentRow = within(table).getByRole('row', { name: /Resident added/ });
    expect(residentRow).toHaveTextContent('System');
    expect(residentRow).toHaveTextContent('eva@example.com');
    expect(screen.queryByRole('button', { name: 'Show older entries' })).not.toBeInTheDocument();
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { accountFixture } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp, signInAs, signOutTestUser } from '@/test/render-app';

type Row = Record<string, unknown>;

const entries: Row[] = [
  { email: 'admin@example.com', apartment_code: null, label: 'Committee', note: null, role: 'admin', active: true },
  { email: 'anna@example.com', apartment_code: 'D12', label: null, note: null, role: 'tenant', active: true },
  { email: 'eva@example.com', apartment_code: 'E23', label: null, note: null, role: 'tenant', active: true },
  { email: 'new@example.com', apartment_code: 'C15', label: null, note: 'Moves in June', role: 'tenant', active: true },
  { email: 'gone@example.com', apartment_code: 'B22', label: null, note: null, role: 'tenant', active: false },
];
const profiles = [
  { id: 'u-admin', email: 'admin@example.com', full_name: 'Admin' },
  { id: 'u-anna', email: 'anna@example.com', full_name: 'Anna Kovács' },
  { id: 'u-eva', email: 'eva@example.com', full_name: 'Éva Szabó' },
  { id: 'u-gone', email: 'gone@example.com', full_name: 'Gone' },
];

const inAnHour = () => {
  const start = new Date(Date.now() + 60 * 60_000);
  const end = new Date(start.getTime() + 60 * 60_000);
  return `["${start.toISOString()}","${end.toISOString()}")`;
};

function adminApi() {
  const calls = { inserts: [] as unknown[], patches: [] as Row[], deactivations: [] as Row[] };
  server.use(
    http.post('*/rest/v1/rpc/get_my_account', () =>
      HttpResponse.json([{ ...accountFixture, email: 'admin@example.com', role: 'admin', apartment_code: null }]),
    ),
    http.get('*/rest/v1/allowed_emails', () => HttpResponse.json(entries)),
    http.get('*/rest/v1/profiles', () => HttpResponse.json(profiles)),
    http.post('*/rest/v1/allowed_emails', async ({ request }) => {
      const body = (await request.json()) as Row | Row[];
      const rows = Array.isArray(body) ? body : [body];
      if (rows.some((r) => entries.some((e) => e.email === r.email)))
        return HttpResponse.json({ code: '23505', message: 'duplicate key' }, { status: 409 });
      calls.inserts.push(body);
      return new HttpResponse(null, { status: 201 });
    }),
    http.patch('*/rest/v1/allowed_emails', async ({ request }) => {
      calls.patches.push({ url: new URL(request.url).search, ...((await request.json()) as Row) });
      return new HttpResponse(null, { status: 204 });
    }),
    http.get('*/rest/v1/reservations', ({ request }) =>
      HttpResponse.json(
        new URL(request.url).searchParams.get('user_id') === 'eq.u-anna'
          ? [{ period: inAnHour() }, { period: inAnHour() }]
          : [],
      ),
    ),
    http.post('*/rest/v1/rpc/deactivate_resident', async ({ request }) => {
      calls.deactivations.push((await request.json()) as Row);
      return HttpResponse.json(2);
    }),
  );
  return calls;
}

async function renderResidents() {
  renderApp('/admin/residents');
  await screen.findByRole('heading', { name: 'Residents', level: 1 });
  return screen.findByRole('table');
}

describe('Residents (admin)', () => {
  beforeAll(async () => {
    await import('./ResidentsPage');
    await import('@/features/admin/components/AdminLayout');
  });

  beforeEach(() => signInAs('admin@example.com'));
  afterEach(signOutTestUser);

  it('[FR-WL-003] lists residents with sign-in and status, and filters them', async () => {
    adminApi();
    const table = await renderResidents();

    const gone = within(table).getByRole('row', { name: /gone@example.com/ });
    expect(gone).toHaveTextContent('Inactive');
    expect(within(table).getByRole('row', { name: /new@example.com/ })).toHaveTextContent('No');

    await userEvent.type(screen.getByLabelText('E-mail, apartment code, name or note'), 'june');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByRole('row', { name: /new@example.com/ })).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('E-mail, apartment code, name or note'));
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'inactive');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
  });

  it('[FR-WL-001] adds a resident; a tenant needs a valid apartment code', async () => {
    const calls = adminApi();
    await renderResidents();

    await userEvent.click(screen.getByRole('button', { name: 'New resident' }));
    const dialog = await screen.findByRole('dialog', { name: 'New resident' });
    await userEvent.type(within(dialog).getByLabelText('E-mail address'), ' Peter@Example.com ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Residents need an apartment code.')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText('Apartment code'), 'b12');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.inserts).toEqual([
      { email: 'peter@example.com', active: true, apartment_code: 'B12', label: null, note: null, role: 'tenant' },
    ]);
  });

  it('[FR-WL-008] lists accounts not on the whitelist and adds one with its e-mail filled in', async () => {
    const calls = adminApi();
    server.use(
      http.get('*/rest/v1/profiles', () =>
        HttpResponse.json([...profiles, { id: 'u-joe', email: 'joe@example.com', full_name: 'Joe Outsider' }]),
      ),
    );
    await renderResidents();
    const section = (await screen.findByRole('heading', { name: 'Not on the list (1)' })).closest('section');
    if (!section) throw new Error('section missing');
    expect(within(section).getByText('Joe Outsider')).toBeInTheDocument();
    expect(within(section).queryByText('anna@example.com')).not.toBeInTheDocument();

    await userEvent.click(within(section).getByRole('button', { name: 'Add joe@example.com to the residents list' }));
    const dialog = await screen.findByRole('dialog', { name: 'New resident' });
    expect(within(dialog).getByLabelText('E-mail address')).toHaveValue('joe@example.com');
    await userEvent.type(within(dialog).getByLabelText('Apartment code'), 'F31');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.inserts).toEqual([
      { email: 'joe@example.com', active: true, apartment_code: 'F31', label: null, note: null, role: 'tenant' },
    ]);
  });

  it('[FR-WL-001] an e-mail already on the list is rejected', async () => {
    adminApi();
    await renderResidents();

    await userEvent.click(screen.getByRole('button', { name: 'New resident' }));
    const dialog = await screen.findByRole('dialog', { name: 'New resident' });
    await userEvent.type(within(dialog).getByLabelText('E-mail address'), 'ANNA@example.com');
    await userEvent.type(within(dialog).getByLabelText('Apartment code'), 'D12');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This e-mail address is already on the list.');
  });

  it('[FR-WL-006] deactivating offers to transfer running and future reservations', async () => {
    const calls = adminApi();
    await renderResidents();

    await userEvent.click(screen.getByRole('button', { name: 'Edit: anna@example.com' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit resident' });
    await userEvent.click(within(dialog).getByRole('switch', { name: /May sign in/ }));

    const choice = await within(dialog).findByRole('group', { name: 'What should happen to their 2 reservations?' });
    expect(within(choice).getByRole('radio', { name: 'Cancel them' })).toBeChecked();
    await userEvent.click(within(choice).getByRole('radio', { name: 'Transfer to another resident' }));

    const target = within(choice).getByLabelText('New owner');
    // Only active residents who signed in, not Anna herself.
    expect(
      within(target)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Choose a resident', 'E23 – Éva Szabó', 'Admin']);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Choose who gets the reservations.')).toBeInTheDocument();

    await userEvent.selectOptions(target, 'u-eva');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(calls.deactivations).toEqual([{ p_email: 'anna@example.com', p_transfer_to: 'u-eva' }]));
    expect(calls.patches[0]).not.toHaveProperty('active');
  });

  it('[FR-WL-004] the only active admin cannot lose the role or access', async () => {
    adminApi();
    await renderResidents();

    await userEvent.click(screen.getByRole('button', { name: 'Edit: admin@example.com' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit resident' });

    expect(within(dialog).getByLabelText('Role')).toBeDisabled();
    expect(within(dialog).getByRole('switch', { name: /May sign in/ })).toBeDisabled();
    expect(dialog).toHaveTextContent('This is the only active admin');
  });

  it('[FR-WL-002] imports pasted CSV after a preview of new, duplicate and invalid rows', async () => {
    const calls = adminApi();
    await renderResidents();

    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    const dialog = await screen.findByRole('dialog', { name: 'Import residents' });
    await userEvent.type(
      within(dialog).getByLabelText('Residents (CSV)'),
      'one@example.com,A11,,tenant{enter}anna@example.com,D12,,tenant{enter}broken,C33,,tenant',
    );

    expect(within(dialog).getByRole('status')).toHaveTextContent('New: 1 · Already on the list: 1 · Invalid: 1');
    expect(within(dialog).getByRole('status')).toHaveTextContent('Line 3 (broken): the e-mail address is invalid');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add 1 resident' }));

    expect(await screen.findByText('1 resident added.')).toBeInTheDocument();
    expect(calls.inserts).toEqual([[{ email: 'one@example.com', apartment_code: 'A11', label: null, role: 'tenant' }]]);
  });
});

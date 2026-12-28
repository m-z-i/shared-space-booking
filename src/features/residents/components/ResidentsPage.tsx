import { TableScroll } from '@/components/ui/table-scroll';
import { CircleCheck, CircleSlash, Plus, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormAlert } from '@/components/ui/form-alert';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useResidentsQuery, useUnlistedAccountsQuery } from '../api';
import { EMPTY_FILTER, filterResidents, type Resident, type ResidentFilter, type UnlistedAccount } from '../model';
import { ImportDialog } from './ImportDialog';
import { ResidentDialog } from './ResidentDialog';
import { Spinner } from '@/components/ui/spinner';

type Editing = { resident: Resident | null; email?: string } | null;

/** Admin list of allowed e-mails: search, filter, add, edit, import (FR-WL-001…004, FR-WL-006, FR-WL-008). */
export function ResidentsPage() {
  const { t } = useTranslation(['admin', 'common']);
  const residents = useResidentsQuery();
  const unlisted = useUnlistedAccountsQuery();
  const [filter, setFilter] = useState<ResidentFilter>(EMPTY_FILTER);
  const [editing, setEditing] = useState<Editing>(null);
  const [importing, setImporting] = useState(false);
  const [added, setAdded] = useState<number | null>(null);
  const list = residents.data ?? [];
  const shown = filterResidents(list, filter);
  const set = <K extends keyof ResidentFilter>(key: K, value: ResidentFilter[K]) =>
    setFilter((current) => ({ ...current, [key]: value }));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('admin:residents.title')}</h1>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => setImporting(true)}>
            <Upload aria-hidden />
            {t('admin:residents.import.open')}
          </Button>
          <Button type="button" onClick={() => setEditing({ resident: null })}>
            <Plus aria-hidden />
            {t('admin:residents.new')}
          </Button>
        </div>
      </div>

      <p role="status" className="empty:hidden">
        {added !== null ? t('admin:residents.import.added', { count: added }) : ''}
      </p>

      <Card>
        {/* items-end: inputs line up even when a label wraps to two lines. */}
        <div role="search" className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextField
            label={t('admin:residents.search')}
            type="search"
            value={filter.query}
            onChange={(event) => set('query', event.target.value)}
          />
          <SelectField
            label={t('admin:residents.role')}
            value={filter.role}
            onChange={(event) => set('role', event.target.value as ResidentFilter['role'])}
          >
            <option value="all">{t('admin:residents.filters.all')}</option>
            <option value="tenant">{t('admin:residents.roles.tenant')}</option>
            <option value="admin">{t('admin:residents.roles.admin')}</option>
          </SelectField>
          <SelectField
            label={t('admin:residents.state')}
            value={filter.state}
            onChange={(event) => set('state', event.target.value as ResidentFilter['state'])}
          >
            <option value="all">{t('admin:residents.filters.all')}</option>
            <option value="active">{t('admin:residents.states.active')}</option>
            <option value="inactive">{t('admin:residents.states.inactive')}</option>
          </SelectField>
          <SelectField
            label={t('admin:residents.signedIn')}
            value={filter.signedIn}
            onChange={(event) => set('signedIn', event.target.value as ResidentFilter['signedIn'])}
          >
            <option value="all">{t('admin:residents.filters.all')}</option>
            <option value="yes">{t('admin:residents.filters.yes')}</option>
            <option value="no">{t('admin:residents.filters.no')}</option>
          </SelectField>
        </div>
      </Card>

      {residents.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
      {residents.isPending ? <Spinner /> : null}

      {residents.isSuccess ? (
        <TableScroll>
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('admin:residents.caption', { count: shown.length })}</caption>
            <thead className="border-b text-muted-foreground">
              <tr>
                <th scope="col" className="p-3 font-medium">
                  {t('admin:residents.email')}
                </th>
                <th scope="col" className="p-3 font-medium">
                  {t('admin:residents.apartmentCode')}
                </th>
                <th scope="col" className="p-3 font-medium">
                  {t('admin:residents.role')}
                </th>
                <th scope="col" className="p-3 font-medium">
                  {t('admin:residents.signedIn')}
                </th>
                <th scope="col" className="p-3 font-medium">
                  {t('admin:residents.state')}
                </th>
                <th scope="col" className="p-3 font-medium">
                  <span className="sr-only">{t('admin:residents.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.email} className="border-b last:border-0">
                  <th scope="row" className="p-3 font-medium break-all">
                    {r.email}
                    {r.fullName || r.label ? (
                      <span className="block font-normal text-muted-foreground">
                        {[r.fullName, r.label].filter(Boolean).join(' · ')}
                      </span>
                    ) : null}
                  </th>
                  <td className="p-3">{r.apartmentCode ?? '–'}</td>
                  <td className="p-3">{t(`admin:residents.roles.${r.role}`)}</td>
                  <td className="p-3">
                    {r.userId ? t('admin:residents.filters.yes') : t('admin:residents.filters.no')}
                  </td>
                  <td className="p-3">
                    <span className="inline-flex items-center gap-1.5">
                      {r.active ? (
                        <CircleCheck aria-hidden className="size-4 text-primary" />
                      ) : (
                        <CircleSlash aria-hidden className="size-4 text-muted-foreground" />
                      )}
                      {r.active ? t('admin:residents.states.active') : t('admin:residents.states.inactive')}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={t('admin:residents.editOne', { email: r.email })}
                      onClick={() => setEditing({ resident: r })}
                    >
                      {t('admin:actions.edit')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 ? <p className="p-4 text-muted-foreground">{t('admin:residents.empty')}</p> : null}
        </TableScroll>
      ) : null}

      {unlisted.data && unlisted.data.length > 0 ? (
        <UnlistedAccounts accounts={unlisted.data} onAdd={(email) => setEditing({ resident: null, email })} />
      ) : null}

      {editing ? (
        <ResidentDialog
          resident={editing.resident}
          residents={list}
          initialEmail={editing.email}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {importing ? (
        <ImportDialog
          residents={list}
          onClose={(count) => {
            setImporting(false);
            if (count !== undefined) setAdded(count);
          }}
        />
      ) : null}
    </>
  );
}

/** Accounts that joined while the whitelist was off; switching it on deletes them (FR-WL-008, BR-026). */
function UnlistedAccounts({
  accounts,
  onAdd,
}: {
  accounts: readonly UnlistedAccount[];
  onAdd: (email: string) => void;
}) {
  const { t } = useTranslation('admin');
  return (
    <section aria-labelledby="unlisted-title" className="flex flex-col gap-3">
      <h2 id="unlisted-title" className="text-lg font-semibold">
        {t('residents.unlisted.title', { n: accounts.length })}
      </h2>
      <p className="text-sm text-muted-foreground">{t('residents.unlisted.info')}</p>
      <Card>
        <ul className="flex flex-col divide-y">
          {accounts.map((a) => (
            <li key={a.userId} className="flex flex-wrap items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="min-w-0 font-medium break-all">
                {a.email}
                {a.fullName ? <span className="block font-normal text-muted-foreground">{a.fullName}</span> : null}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={t('residents.unlisted.addOne', { email: a.email })}
                onClick={() => onAdd(a.email)}
              >
                <Plus aria-hidden />
                {t('residents.unlisted.add')}
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

import { TableScroll } from '@/components/ui/table-scroll';
import { Link } from '@tanstack/react-router';
import { CircleAlert, CircleCheck, CircleDashed } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { FormAlert } from '@/components/ui/form-alert';
import { useResidentsQuery } from '@/features/residents/api';
import { useResourcesQuery } from '@/features/resources/api';
import { localizedText } from '@/features/resources/model';
import { formatDateTime, formatLongDate, formatPeriod, formatTime } from '@/lib/datetime';
import { useAdminReservationsQuery, useOverviewQuery, useUpcomingMaintenanceQuery } from '../api';
import { adminState, dayRange, resourceNow, type ResourceNow } from '../model';

function Tile({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <section aria-label={title} className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
        {children}
      </section>
    </Card>
  );
}

/** Today per resource, what runs now, maintenance, e-mail budget and last backup (FR-ADM-001). */
export function OverviewPage() {
  const { t, i18n } = useTranslation(['admin', 'common']);
  const lng = i18n.language;
  const [now] = useState(() => new Date());
  const today = dayRange('today', now);
  const reservations = useAdminReservationsQuery(today);
  const resources = useResourcesQuery();
  const residents = useResidentsQuery();
  const overview = useOverviewQuery();
  const maintenance = useUpcomingMaintenanceQuery();

  const list = reservations.data ?? [];
  const running = list.filter((r) => ['running', 'checkedIn'].includes(adminState(r, now)));
  const checkedIn = running.filter((r) => adminState(r, now) === 'checkedIn').length;
  const apartmentOf = (email: string | null) => residents.data?.find((r) => r.email === email)?.apartmentCode ?? null;
  const nameOf = (id: string) => localizedText(resources.data?.find((r) => r.id === id)?.name, lng);

  const nowText = (state: ResourceNow) => {
    switch (state.kind) {
      case 'busy':
        return t('admin:overview.busyUntil', {
          who: apartmentOf(state.owner.ownerEmail) ?? state.owner.ownerName ?? t('admin:overview.someone'),
          time: formatTime(state.until, lng),
        });
      case 'places':
        return t('admin:overview.placesFree', { free: state.free, capacity: state.capacity });
      case 'people':
        return t('admin:overview.people', { count: state.count });
      case 'free':
        return state.until
          ? t('admin:overview.freeUntil', { time: formatTime(state.until, lng) })
          : t('admin:overview.free');
    }
  };

  const backup = overview.data?.lastBackup;

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('admin:overview.title')}</h1>
        <p className="text-muted-foreground">{formatLongDate(now, lng)}</p>
      </div>
      {reservations.isError || resources.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile title={t('admin:overview.runningNow')}>
          <p className="text-2xl font-semibold">{t('admin:overview.reservations', { count: running.length })}</p>
          <p className="text-sm text-muted-foreground">{t('admin:overview.checkedIn', { count: checkedIn })}</p>
          <Link
            to="/admin/reservations"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('admin:nav.reservations')}
          </Link>
        </Tile>
        <Tile title={t('admin:overview.maintenance')}>
          {maintenance.data?.length ? (
            <ul className="flex flex-col gap-1 text-sm">
              {maintenance.data.slice(0, 3).map((m) => (
                <li key={m.id}>
                  <span className="font-medium">{nameOf(m.resourceId)}</span> {formatPeriod(m.start, m.end, lng)}
                  {m.reason ? <span className="block text-muted-foreground">{m.reason}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">{t('admin:overview.noMaintenance')}</p>
          )}
        </Tile>
        <Tile title={t('admin:overview.emailsToday')}>
          <p className="text-2xl font-semibold">
            {overview.data ? `${overview.data.emailsSentToday} / ${overview.data.emailDailyBudget}` : '–'}
          </p>
        </Tile>
        <Tile title={t('admin:overview.lastBackup')}>
          <p className="flex items-center gap-2 font-medium">
            {backup ? (
              backup.success ? (
                <CircleCheck aria-hidden className="size-5 text-primary" />
              ) : (
                <CircleAlert aria-hidden className="size-5 text-destructive" />
              )
            ) : (
              <CircleDashed aria-hidden className="size-5 text-muted-foreground" />
            )}
            {backup
              ? t(backup.success ? 'admin:overview.backupOk' : 'admin:overview.backupFailed', {
                  time: formatDateTime(backup.finishedAt, lng),
                })
              : t('admin:overview.backupNone')}
          </p>
        </Tile>
      </div>

      <TableScroll>
        <table className="w-full text-left text-sm">
          <caption className="p-3 text-left text-lg font-semibold">{t('admin:overview.todayTitle')}</caption>
          <thead className="border-y text-muted-foreground">
            <tr>
              <th scope="col" className="p-3 font-medium">
                {t('admin:overview.resource')}
              </th>
              <th scope="col" className="p-3 font-medium">
                {t('admin:overview.now')}
              </th>
              <th scope="col" className="p-3 text-right font-medium">
                {t('admin:overview.today')}
              </th>
            </tr>
          </thead>
          <tbody>
            {(resources.data ?? []).map((resource) => {
              const own = list.filter((r) => r.resourceId === resource.id);
              return (
                <tr key={resource.id} className="border-b last:border-0">
                  <th scope="row" className="p-3 font-medium">
                    {localizedText(resource.name, lng)}
                  </th>
                  <td className="p-3">{nowText(resourceNow(resource, own, now))}</td>
                  <td className="p-3 text-right tabular-nums">{own.filter((r) => r.status !== 'cancelled').length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
    </>
  );
}

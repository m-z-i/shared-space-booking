import { TableScroll } from '@/components/ui/table-scroll';
import { Spinner } from '@/components/ui/spinner';
import { CalendarClock, CircleCheck, CircleSlash, CircleUserRound, Play } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { TextareaField } from '@/components/ui/textarea-field';
import { useAdminResourcesQuery } from '@/features/resource-admin/api';
import { useResidentsQuery } from '@/features/residents/api';
import { localizedText } from '@/features/resources/model';
import { formatPeriod } from '@/lib/datetime';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { useAdminReservationsQuery, useCancelReservationMutation } from '../api';
import {
  adminState,
  canCancel,
  dayRange,
  filterReservations,
  type AdminReservation,
  type AdminState,
  type DayFilter,
  type ReservationFilter,
} from '../model';

const STATE_ICON = {
  upcoming: CalendarClock,
  running: Play,
  checkedIn: CircleUserRound,
  completed: CircleCheck,
  cancelled: CircleSlash,
} as const;

const STATES: readonly AdminState[] = ['upcoming', 'running', 'checkedIn', 'completed', 'cancelled'];
const DAYS: readonly DayFilter[] = ['today', 'tomorrow', 'week', 'past'];

/** Every resident's reservations with full owner details; cancel with a reason (FR-ADM-002). */
export function ReservationsAdminPage() {
  const { t, i18n } = useTranslation(['admin', 'common']);
  const lng = i18n.language;
  const [now] = useState(() => new Date());
  const [day, setDay] = useState<DayFilter>('today');
  const [filter, setFilter] = useState<ReservationFilter>({ query: '', resourceId: 'all', state: 'all' });
  const [cancelling, setCancelling] = useState<AdminReservation | null>(null);
  const reservations = useAdminReservationsQuery(dayRange(day, now));
  const resources = useAdminResourcesQuery();
  const residents = useResidentsQuery();

  const apartmentOf = (email: string | null) => residents.data?.find((r) => r.email === email)?.apartmentCode ?? null;
  const nameOf = (id: string) => localizedText(resources.data?.find((r) => r.id === id)?.name, lng);
  const owner = (r: AdminReservation) =>
    [r.ownerName ?? t('admin:reservations.deletedUser'), apartmentOf(r.ownerEmail)].filter(Boolean).join(', ');
  const shown = filterReservations(reservations.data ?? [], filter, now, apartmentOf);
  const set = <K extends keyof ReservationFilter>(key: K, value: ReservationFilter[K]) =>
    setFilter((current) => ({ ...current, [key]: value }));

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('admin:reservations.title')}</h1>

      <Card>
        {/* items-end: inputs line up even when a label wraps to two lines. */}
        <div role="search" className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextField
            label={t('admin:reservations.search')}
            type="search"
            value={filter.query}
            onChange={(event) => set('query', event.target.value)}
          />
          <SelectField
            label={t('admin:reservations.day')}
            value={day}
            onChange={(event) => setDay(event.target.value as DayFilter)}
          >
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {t(`admin:reservations.days.${d}`)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t('admin:reservations.resource')}
            value={filter.resourceId}
            onChange={(event) => set('resourceId', event.target.value)}
          >
            <option value="all">{t('admin:residents.filters.all')}</option>
            {(resources.data ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {localizedText(r.name, lng)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t('admin:reservations.state')}
            value={filter.state}
            onChange={(event) => set('state', event.target.value as ReservationFilter['state'])}
          >
            <option value="all">{t('admin:residents.filters.all')}</option>
            {STATES.map((s) => (
              <option key={s} value={s}>
                {t(`admin:reservations.states.${s}`)}
              </option>
            ))}
          </SelectField>
        </div>
      </Card>

      {reservations.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
      {reservations.isPending ? <Spinner /> : null}

      {reservations.isSuccess ? (
        <TableScroll>
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('admin:reservations.caption', { count: shown.length })}</caption>
            <thead className="border-b text-muted-foreground">
              <tr>
                {(['time', 'resource', 'owner', 'people', 'state'] as const).map((column) => (
                  <th key={column} scope="col" className="p-3 font-medium">
                    {t(`admin:reservations.columns.${column}`)}
                  </th>
                ))}
                <th scope="col" className="p-3">
                  <span className="sr-only">{t('admin:residents.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const state = adminState(r, now);
                const Icon = STATE_ICON[state];
                const when = formatPeriod(r.start, r.end, lng);
                return (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="p-3 whitespace-nowrap">{when}</td>
                    <td className="p-3">{nameOf(r.resourceId)}</td>
                    <th scope="row" className="p-3 font-medium">
                      {owner(r)}
                      {r.ownerEmail ? (
                        <span className="block font-normal break-all text-muted-foreground">{r.ownerEmail}</span>
                      ) : null}
                    </th>
                    <td className="p-3 tabular-nums">{r.exclusive ? '–' : r.partySize}</td>
                    <td className="p-3">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <Icon aria-hidden className="size-4 shrink-0" />
                        {t(`admin:reservations.states.${state}`)}
                      </span>
                      {state === 'cancelled' && r.cancelReason ? (
                        <span className="block text-muted-foreground">{r.cancelReason}</span>
                      ) : null}
                    </td>
                    <td className="p-3 text-right">
                      {canCancel(state) ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={t('admin:reservations.cancelOne', {
                            owner: owner(r),
                            resource: nameOf(r.resourceId),
                            when,
                          })}
                          onClick={() => setCancelling(r)}
                        >
                          {t('admin:reservations.cancel')}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length === 0 ? <p className="p-4 text-muted-foreground">{t('admin:reservations.empty')}</p> : null}
        </TableScroll>
      ) : null}

      {cancelling ? (
        <CancelDialog
          description={`${nameOf(cancelling.resourceId)}, ${formatPeriod(cancelling.start, cancelling.end, lng)}, ${owner(cancelling)}`}
          reservationId={cancelling.id}
          onClose={() => setCancelling(null)}
        />
      ) : null}
    </>
  );
}

function CancelDialog({
  reservationId,
  description,
  onClose,
}: {
  reservationId: string;
  description: string;
  onClose: () => void;
}) {
  const { t } = useTranslation(['admin', 'errors']);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const cancel = useCancelReservationMutation();
  const missing = reason.trim() === '';

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    setTried(true);
    if (!missing) cancel.mutate({ id: reservationId, reason: reason.trim() }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('admin:reservations.cancelTitle')}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
          <TextareaField
            label={t('admin:reservations.reason')}
            hint={t('admin:reservations.reasonHint')}
            rows={3}
            maxLength={500}
            value={reason}
            error={tried && missing ? t('admin:reservations.reasonRequired') : undefined}
            onChange={(event) => setReason(event.target.value)}
          />
          {cancel.isError ? <FormAlert>{t(rpcErrorKey(cancel.error))}</FormAlert> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t('admin:actions.cancel')}
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={cancel.isPending}>
              {t('admin:reservations.confirmCancel')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

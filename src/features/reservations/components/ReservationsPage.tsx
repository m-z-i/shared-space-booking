import { Link } from '@tanstack/react-router';
import { CircleCheck, CircleX, Clock } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SetupNotice } from '@/app/layout/SetupNotice';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { useBookingSettingsQuery, useOpeningHoursQuery } from '@/features/booking/api';
import type { BookingSettings, OpeningHours } from '@/features/booking/model';
import { useResourcesQuery } from '@/features/resources/api';
import { ResourceIcon } from '@/features/resources/components/ResourceIcon';
import { localizedText, type Resource } from '@/features/resources/model';
import { formatTime } from '@/lib/datetime';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { supabase } from '@/lib/supabase';
import { useNow } from '@/lib/use-now';
import { useCancelReservationMutation, useEndReservationMutation, useMyReservationsQuery } from '../api';
import { pastState, splitReservations, type MyReservation } from '../model';
import { CalendarButtons } from './CalendarButtons';
import { ModifyDialog } from './ModifyDialog';
import { whenText } from './when-text';

/** Own running, upcoming and past-30-day reservations (FR-BOOK-003; mockup my-reservations). */
export function ReservationsPage() {
  const { t } = useTranslation('reservations');
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('title')}</h1>
      {supabase ? <Reservations /> : <SetupNotice />}
    </div>
  );
}

function Reservations() {
  const { t } = useTranslation(['reservations', 'common']);
  const now = useNow();
  const reservations = useMyReservationsQuery();
  const resources = useResourcesQuery();
  const hours = useOpeningHoursQuery();
  const settings = useBookingSettingsQuery();
  const [announcement, setAnnouncement] = useState('');
  const queries = [reservations, resources, hours, settings];

  if (queries.some((q) => q.isError)) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p>{t('common:states.error')}</p>
        <Button variant="outline" onClick={() => queries.forEach((q) => void q.refetch())}>
          {t('common:actions.retry')}
        </Button>
      </div>
    );
  }
  if (!reservations.data || !resources.data || !hours.data || !settings.data) {
    return (
      <p role="status" className="text-muted-foreground">
        {t('common:states.loading')}
      </p>
    );
  }

  const { running, upcoming, past } = splitReservations(reservations.data, now);
  const current = [...running, ...upcoming];
  const context = {
    resources: resources.data,
    hours: hours.data,
    settings: settings.data,
    now,
    announce: setAnnouncement,
  };

  return (
    <>
      <p role="status" className="font-medium empty:hidden">
        {announcement}
      </p>
      <section aria-labelledby="current-heading" className="flex flex-col gap-2">
        <h2 id="current-heading" className="text-lg font-semibold">
          {t('reservations:current')}
        </h2>
        {current.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {current.map((reservation) => (
              <li key={reservation.id}>
                <ReservationCard reservation={reservation} {...context} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-4">
            <p className="text-muted-foreground">{t('reservations:empty')}</p>
            <Button asChild>
              <Link to="/">{t('reservations:bookSomething')}</Link>
            </Button>
          </div>
        )}
      </section>
      <details className="group rounded-xl border bg-card">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 font-semibold">
          {t('reservations:past')}
        </summary>
        {past.length > 0 ? (
          <ul className="divide-y border-t">
            {past.map((reservation) => (
              <PastRow key={reservation.id} reservation={reservation} resources={resources.data} now={now} />
            ))}
          </ul>
        ) : (
          <p className="border-t px-4 py-3 text-muted-foreground">{t('reservations:pastEmpty')}</p>
        )}
      </details>
    </>
  );
}

type CardContext = {
  resources: readonly Resource[];
  hours: readonly OpeningHours[];
  settings: BookingSettings;
  now: Date;
  announce: (message: string) => void;
};

type DialogKind = 'cancel' | 'end' | 'modify' | 'calendar';

function ReservationCard({
  reservation,
  resources,
  hours,
  settings,
  now,
  announce,
}: CardContext & { reservation: MyReservation }) {
  const { t, i18n } = useTranslation(['reservations', 'booking']);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const resource = resources.find((r) => r.id === reservation.resourceId);
  const name = resource ? localizedText(resource.name, i18n.language) : t('reservations:unknownResource');
  const when = whenText(t, reservation.start, reservation.end, now, i18n.language);
  const isRunning = reservation.start <= now;

  const finish = (message: string) => {
    setDialog(null);
    announce(message);
  };
  const action = (kind: DialogKind, label: string, variant: 'outline' | 'destructive' = 'outline') => (
    <Button
      type="button"
      variant={variant}
      aria-label={t('reservations:actionFor', { action: label, resource: name })}
      onClick={() => setDialog(kind)}
    >
      {label}
    </Button>
  );

  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start gap-3">
        {resource ? (
          <ResourceIcon category={resource.category} className="mt-0.5 size-6 shrink-0 text-primary" />
        ) : null}
        <div className="flex flex-col gap-0.5">
          <h3 className="font-semibold">{name}</h3>
          <p className="text-lg font-bold">{when}</p>
          <small className="text-muted-foreground">
            {reservation.exclusive && resource?.booking_mode !== 'exclusive'
              ? t('reservations:private')
              : t('booking:confirmation.party', { count: reservation.partySize })}
          </small>
          {reservation.status === 'checked_in' ? (
            <small className="flex items-center gap-1">
              <CircleCheck aria-hidden className="size-4 text-primary" />
              {t('reservations:state.checked_in')}
            </small>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {isRunning ? (
          action('end', t('reservations:actions.end'))
        ) : (
          <>
            {resource ? action('modify', t('reservations:actions.modify')) : null}
            {action('calendar', t('reservations:actions.calendar'))}
            {action('cancel', t('reservations:actions.cancel'), 'destructive')}
          </>
        )}
      </div>

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          {dialog === 'cancel' ? (
            <CancelDialog
              reservation={reservation}
              what={`${name}, ${when}`}
              onDone={() => finish(t('reservations:cancel.done'))}
            />
          ) : null}
          {dialog === 'end' ? (
            <EndDialog
              reservation={reservation}
              what={t('reservations:end.info', { resource: name, time: formatTime(reservation.end, i18n.language) })}
              onDone={() => finish(t('reservations:end.done'))}
            />
          ) : null}
          {dialog === 'modify' && resource ? (
            <ModifyDialog
              reservation={reservation}
              resource={resource}
              resourceName={name}
              hours={hours}
              settings={settings}
              now={now}
              onDone={() => finish(t('reservations:modify.done'))}
            />
          ) : null}
          {dialog === 'calendar' ? (
            <>
              <DialogTitle>{t('reservations:calendar.title')}</DialogTitle>
              <DialogDescription>{`${name}, ${when}`}</DialogDescription>
              <CalendarButtons
                reservationId={reservation.id}
                title={name}
                start={reservation.start}
                end={reservation.end}
              />
              <DialogClose asChild>
                <Button type="button" variant="ghost" size="lg">
                  {t('reservations:dialog.close')}
                </Button>
              </DialogClose>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </article>
  );
}

type ConfirmProps = { reservation: MyReservation; what: string; onDone: () => void };

/** Cancelling asks first (10-ui-ux-guidelines); the freed time is bookable at once (BR-008). */
function CancelDialog({ reservation, what, onDone }: ConfirmProps) {
  const { t } = useTranslation(['reservations', 'errors']);
  const cancel = useCancelReservationMutation();
  return (
    <Confirm
      title={t('reservations:cancel.title')}
      what={what}
      keep={t('reservations:cancel.keep')}
      confirm={t('reservations:cancel.confirm')}
      destructive
      pending={cancel.isPending}
      error={cancel.isError ? t(rpcErrorKey(cancel.error)) : null}
      onConfirm={() => cancel.mutate(reservation.id, { onSuccess: onDone })}
    />
  );
}

/** End a running reservation early, checked in or not (FR-CHK-004, BR-008). */
function EndDialog({ reservation, what, onDone }: ConfirmProps) {
  const { t } = useTranslation(['reservations', 'errors']);
  const end = useEndReservationMutation();
  return (
    <Confirm
      title={t('reservations:end.title')}
      what={what}
      keep={t('reservations:end.keep')}
      confirm={t('reservations:end.confirm')}
      pending={end.isPending}
      error={end.isError ? t(rpcErrorKey(end.error)) : null}
      onConfirm={() => end.mutate(reservation.id, { onSuccess: onDone })}
    />
  );
}

type ConfirmLayoutProps = {
  title: string;
  what: string;
  keep: string;
  confirm: string;
  destructive?: boolean;
  pending: boolean;
  error: string | null;
  onConfirm: () => void;
};

function Confirm({ title, what, keep, confirm, destructive = false, pending, error, onConfirm }: ConfirmLayoutProps) {
  return (
    <>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{what}</DialogDescription>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" size="lg">
            {keep}
          </Button>
        </DialogClose>
        <Button
          type="button"
          size="lg"
          variant={destructive ? 'destructive' : 'default'}
          disabled={pending}
          onClick={onConfirm}
        >
          {confirm}
        </Button>
      </DialogFooter>
    </>
  );
}

function PastRow({
  reservation,
  resources,
  now,
}: {
  reservation: MyReservation;
  resources: readonly Resource[];
  now: Date;
}) {
  const { t, i18n } = useTranslation('reservations');
  const resource = resources.find((r) => r.id === reservation.resourceId);
  const state = pastState(reservation);
  const icon: Record<typeof state, ReactNode> = {
    completed: <CircleCheck aria-hidden className="size-4 text-primary" />,
    cancelled: <CircleX aria-hidden className="size-4 text-muted-foreground" />,
  };
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="flex flex-col">
        <b>{resource ? localizedText(resource.name, i18n.language) : t('unknownResource')}</b>
        <small className="text-muted-foreground">
          <Clock aria-hidden className="mr-1 inline size-3.5 align-[-2px]" />
          {whenText(t, reservation.start, reservation.end, now, i18n.language)}
        </small>
      </div>
      <span className="flex shrink-0 items-center gap-1 text-sm">
        {icon[state]}
        {t(`state.${state}`)}
      </span>
    </li>
  );
}

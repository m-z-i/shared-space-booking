import { CalendarPlus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { useOccupancyQuery } from '@/features/booking/api';
import {
  daySegments,
  extendOptions,
  openingWindow,
  type BookingSettings,
  type ExtendProblem,
  type OpeningHours,
} from '@/features/booking/model';
import type { Resource } from '@/features/resources/model';
import { formatTime, localDay } from '@/lib/datetime';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { useOnline } from '@/lib/use-online';
import { cn } from '@/lib/utils';
import {
  useCancelReservationMutation,
  useCheckInMutation,
  useEndReservationMutation,
  useExtendReservationMutation,
} from '../api';
import type { MyReservation } from '../model';
import { CalendarButtons } from './CalendarButtons';
import { ModifyDialog } from './ModifyDialog';
import { durationText, whenText } from './when-text';
import { Spinner } from '@/components/ui/spinner';

type DialogKind = 'cancel' | 'end' | 'extend' | 'modify' | 'calendar';

type Props = {
  reservation: MyReservation;
  resource: Resource | undefined;
  name: string;
  hours: readonly OpeningHours[];
  settings: BookingSettings;
  now: Date;
  announce: (message: string) => void;
  /**
   * Home banner: one row of equal buttons (10-ui-ux-guidelines). Otherwise the elements are placed
   * in the reservation card's grid: calendar button in the top-left corner, actions stacked on the
   * right on phones and in a row below the details from 640 px.
   */
  compact?: boolean;
};

/**
 * Actions on one own reservation. Running: Check in (optional, FR-CHK-002), Extend (FR-BOOK-010),
 * End (FR-CHK-004). Upcoming: Change (FR-BOOK-005), Add to calendar (FR-BOOK-006), Cancel
 * (FR-BOOK-004); only a running reservation can be extended (BR-023). Ending and cancelling ask first.
 */
export function ReservationActions({ reservation, resource, name, hours, settings, now, announce, compact }: Props) {
  const { t, i18n } = useTranslation(['reservations', 'errors']);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const actions = useRef<HTMLDivElement>(null);
  const checkIn = useCheckInMutation();
  const online = useOnline();
  const when = whenText(t, reservation.start, reservation.end, now, i18n.language);
  const isRunning = reservation.start <= now;

  const finish = (message: string) => {
    setDialog(null);
    announce(message);
  };
  // Everything but the calendar export needs a connection (FR-PWA-002).
  const action = (kind: DialogKind, label: string, variant: 'outline' | 'destructive' = 'outline') => (
    <Button
      type="button"
      variant={variant}
      disabled={kind !== 'calendar' && !online}
      className={cn(compact ? 'flex-1 basis-24' : 'w-full px-3 sm:px-4')}
      aria-label={compact ? undefined : t('reservations:actionFor', { action: label, resource: name })}
      onClick={() => setDialog(kind)}
    >
      {label}
    </Button>
  );

  return (
    <>
      <div
        ref={actions}
        className={cn(
          'flex gap-2',
          compact
            ? 'w-full flex-wrap'
            : // Stacked on the right at every width (mockup my-reservations).
              'col-start-2 row-span-2 row-start-1 min-w-24 flex-col gap-1.5 sm:min-w-36',
        )}
      >
        {isRunning ? (
          <>
            {reservation.status === 'booked' ? (
              <Button
                type="button"
                data-check-in
                className={cn(compact ? 'flex-1 basis-24' : 'w-full px-3 sm:px-4')}
                aria-label={
                  compact
                    ? undefined
                    : t('reservations:actionFor', { action: t('reservations:actions.checkIn'), resource: name })
                }
                disabled={checkIn.isPending || !online}
                onClick={() =>
                  checkIn.mutate(reservation.id, {
                    onSuccess: () => {
                      announce(t('reservations:checkIn.done', { resource: name }));
                      // The check-in button goes away; keep focus on the next action (Extend or End).
                      actions.current?.querySelector<HTMLButtonElement>('button:not([data-check-in])')?.focus();
                    },
                  })
                }
              >
                {t('reservations:actions.checkIn')}
              </Button>
            ) : null}
            {resource ? action('extend', t('reservations:actions.extend')) : null}
            {action('end', t('reservations:actions.end'))}
          </>
        ) : (
          <>
            {resource ? action('modify', t('reservations:actions.modify')) : null}
            {action('cancel', t('reservations:actions.cancel'), 'destructive')}
          </>
        )}
      </div>
      {isRunning || compact ? null : (
        // Icon button in the card's bottom-left corner (FR-BOOK-006), after the actions in focus order;
        // the negative margins keep the 44 px target while the icon lines up with the details.
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="col-start-1 row-start-2 mt-1 -mb-2 -ml-2.5 self-end text-primary"
          aria-label={t('reservations:actionFor', { action: t('reservations:actions.calendar'), resource: name })}
          title={t('reservations:actions.calendar')}
          onClick={() => setDialog('calendar')}
        >
          <CalendarPlus aria-hidden className="size-5" />
        </Button>
      )}
      {checkIn.isError ? (
        <div className="col-span-full mt-2">
          <FormAlert>{t(rpcErrorKey(checkIn.error))}</FormAlert>
        </div>
      ) : null}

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
          {dialog === 'extend' && resource ? (
            <ExtendDialog
              reservation={reservation}
              resource={resource}
              what={`${name}, ${when}`}
              hours={hours}
              onDone={(end) =>
                finish(t('reservations:extend.done', { resource: name, time: formatTime(end, i18n.language) }))
              }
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
                sequence={reservation.calendarSequence}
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
    </>
  );
}

type ExtendProps = {
  reservation: MyReservation;
  resource: Resource;
  what: string;
  hours: readonly OpeningHours[];
  onDone: (end: Date) => void;
};

/**
 * "+15 / +30 / …": options that are not free or exceed the maximum duration are disabled, with the
 * reason (10-ui-ux-guidelines, BR-023). When none is possible, only that and the reason are shown. `extend_reservation()` checks every rule again.
 */
function ExtendDialog({ reservation, resource, what, hours, onDone }: ExtendProps) {
  const { t, i18n } = useTranslation(['reservations', 'errors', 'common']);
  const reasonId = useId();
  const extend = useExtendReservationMutation();
  const day = localDay(reservation.start);
  const occupancy = useOccupancyQuery(day);
  const [choice, setChoice] = useState<number | null>(null);

  const opening = openingWindow(resource.id, hours, day);
  const options =
    occupancy.data && opening
      ? extendOptions({ resource, segments: daySegments(resource, opening, occupancy.data), reservation })
      : [];
  const selected = options.find((o) => o.minutes === choice && !o.problem) ?? options.find((o) => !o.problem);

  const reasonText = (problem: ExtendProblem) => {
    switch (problem.kind) {
      case 'maxDuration':
        return t('reservations:extend.maxDuration', { duration: durationText(t, problem.max) });
      case 'closes':
        return t('reservations:extend.closes', { time: formatTime(problem.at, i18n.language) });
      case 'busy':
        return t('reservations:extend.busy', { time: formatTime(problem.from, i18n.language) });
    }
  };
  const reasons = [...new Set(options.flatMap((o) => (o.problem ? [reasonText(o.problem)] : [])))];
  // Nothing to choose: say so with the reason instead of listing disabled options (FR-BOOK-010).
  const notPossible = Boolean(occupancy.data) && !selected;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (selected)
          extend.mutate(
            { reservationId: reservation.id, minutes: selected.minutes },
            { onSuccess: () => onDone(selected.end) },
          );
      }}
    >
      <DialogTitle>{t('reservations:extend.title')}</DialogTitle>
      <DialogDescription>{what}</DialogDescription>
      {!occupancy.data ? (
        occupancy.isError ? (
          <p role="status" className="text-muted-foreground">
            {t('common:states.error')}
          </p>
        ) : (
          <Spinner size="sm" />
        )
      ) : notPossible ? (
        <p role="status">{[t('reservations:extend.notPossible'), ...reasons].join(' ')}</p>
      ) : (
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{t('reservations:extend.legend')}</legend>
          {options.map((option) => (
            <label
              key={option.minutes}
              className={cn(
                'flex min-h-11 items-center gap-3 rounded-md border px-3 has-checked:border-primary has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50',
                option.problem ? 'text-muted-foreground' : 'cursor-pointer',
              )}
            >
              <input
                type="radio"
                name="extend"
                className="size-4 accent-primary"
                value={option.minutes}
                checked={selected?.minutes === option.minutes}
                disabled={option.problem !== null}
                aria-describedby={option.problem ? reasonId : undefined}
                onChange={() => setChoice(option.minutes)}
              />
              {t('reservations:extend.option', {
                minutes: option.minutes,
                time: formatTime(option.end, i18n.language),
              })}
            </label>
          ))}
          {reasons.length > 0 ? (
            <small id={reasonId} className="text-muted-foreground">
              {reasons.join(' ')}
            </small>
          ) : null}
        </fieldset>
      )}
      {extend.isError ? <FormAlert>{t(rpcErrorKey(extend.error))}</FormAlert> : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" size="lg">
            {t('reservations:dialog.back')}
          </Button>
        </DialogClose>
        {notPossible ? null : (
          <Button type="submit" size="lg" disabled={!selected || extend.isPending}>
            {t('reservations:extend.confirm')}
          </Button>
        )}
      </DialogFooter>
    </form>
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

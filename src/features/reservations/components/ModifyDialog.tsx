import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DialogClose, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { Label } from '@/components/ui/label';
import { useOccupancyQuery } from '@/features/booking/api';
import {
  daySegments,
  defaultEnd,
  endOptions,
  inSeason,
  lastBookableDay,
  openingWindow,
  placesNeeded,
  startOptions,
  type BookingResource,
  type BookingSettings,
  type OpeningHours,
} from '@/features/booking/model';
import { addDays, dayAsDate, formatDate, formatTime, localDay } from '@/lib/datetime';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { useModifyReservationMutation } from '../api';
import type { MyReservation } from '../model';
import { whenText } from './when-text';
import { SpinnerMark } from '@/components/ui/spinner';

type Props = {
  reservation: MyReservation;
  resource: BookingResource;
  resourceName: string;
  hours: readonly OpeningHours[];
  settings: BookingSettings;
  now: Date;
  onDone: () => void;
};

/**
 * Move or shorten an upcoming reservation on the same resource (FR-BOOK-005). Only free periods are
 * offered; the reservation's own period never blocks its new one. "Save" stays disabled until the
 * period changes, and the reason is shown (10-ui-ux-guidelines). The server checks every rule again.
 */
export function ModifyDialog({ reservation, resource, resourceName, hours, settings, now, onDone }: Props) {
  const { t, i18n } = useTranslation(['reservations', 'booking', 'errors', 'common']);
  const ids = { day: useId(), start: useId(), end: useId() };
  const modify = useModifyReservationMutation();
  const today = localDay(now);

  const days: string[] = [];
  for (let d = today; d <= lastBookableDay(resource, today); d = addDays(d, 1)) {
    if (inSeason(resource, d) && openingWindow(resource.id, hours, d)) days.push(d);
  }
  const [day, setDay] = useState(() => localDay(reservation.start));
  const [startChoice, setStartChoice] = useState<number | null>(null);
  const [endChoice, setEndChoice] = useState<number | null>(null);
  const occupancy = useOccupancyQuery(day);

  const what = `${resourceName}, ${whenText(t, reservation.start, reservation.end, now, i18n.language)}`;
  const header = (
    <>
      <DialogTitle>{t('reservations:modify.title')}</DialogTitle>
      <DialogDescription>{what}</DialogDescription>
    </>
  );

  const opening = openingWindow(resource.id, hours, day);
  let fields: ReactNode = null;
  let summary: ReactNode;
  let change: { start: Date; end: Date } | null = null;

  if (!occupancy.data) {
    summary = occupancy.isError ? (
      t('common:states.error')
    ) : (
      // Inside the dialog's status line, which stays in place for the messages that follow.
      <span className="flex items-center gap-2">
        <SpinnerMark />
        <span className="text-muted-foreground">{t('common:states.loading')}</span>
      </span>
    );
  } else {
    const entries = occupancy.data.filter((entry) => entry.reservationId !== reservation.id);
    const segments = opening ? daySegments(resource, opening, entries) : [];
    const needed = placesNeeded(resource, reservation.exclusive, reservation.partySize);
    const starts = startOptions({ resource, segments, settings, now, needed });
    const pickStart = startChoice ?? reservation.start.getTime();
    const start = starts.find((s) => s.getTime() === pickStart) ?? starts[0];
    const ends = start ? endOptions({ resource, segments, settings, start, needed }) : [];
    const pickEnd = endChoice ?? (start?.getTime() === reservation.start.getTime() ? reservation.end.getTime() : null);
    const end = ends.find((e) => e.getTime() === pickEnd) ?? (start ? defaultEnd(ends, start) : undefined);

    if (!start || !end) {
      summary = t('reservations:modify.noTime');
    } else {
      const unchanged = start.getTime() === reservation.start.getTime() && end.getTime() === reservation.end.getTime();
      summary = unchanged
        ? t('reservations:modify.noChange')
        : t('reservations:modify.newTime', { when: whenText(t, start, end, now, i18n.language) });
      if (!unchanged) change = { start, end };
      fields = (
        <div className="grid grid-cols-2 gap-3">
          <Field id={ids.start} label={t('booking:book.start')}>
            <select
              id={ids.start}
              className={SELECT_CLASS}
              value={start.getTime()}
              onChange={(event) => {
                setStartChoice(Number(event.target.value));
                setEndChoice(null);
              }}
            >
              {starts.map((option) => (
                <option key={option.getTime()} value={option.getTime()}>
                  {formatTime(option, i18n.language)}
                </option>
              ))}
            </select>
          </Field>
          <Field id={ids.end} label={t('booking:book.end')}>
            <select
              id={ids.end}
              className={SELECT_CLASS}
              value={end.getTime()}
              onChange={(event) => setEndChoice(Number(event.target.value))}
            >
              {ends.map((option) => (
                <option key={option.getTime()} value={option.getTime()}>
                  {formatTime(option, i18n.language)}
                </option>
              ))}
            </select>
          </Field>
        </div>
      );
    }
  }

  const dayLabel = (d: string) =>
    d === today
      ? `${t('booking:days.today')}, ${formatDate(dayAsDate(d), i18n.language)}`
      : formatDate(dayAsDate(d), i18n.language);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (change) modify.mutate({ reservationId: reservation.id, ...change }, { onSuccess: onDone });
      }}
    >
      {header}
      <Field id={ids.day} label={t('reservations:modify.day')}>
        <select
          id={ids.day}
          className={SELECT_CLASS}
          value={day}
          onChange={(event) => {
            setDay(event.target.value);
            setStartChoice(null);
            setEndChoice(null);
            modify.reset();
          }}
        >
          {days.map((d) => (
            <option key={d} value={d}>
              {dayLabel(d)}
            </option>
          ))}
        </select>
      </Field>
      {fields}
      <p role="status" className="text-sm">
        {summary}
      </p>
      {modify.isError ? <FormAlert>{t(rpcErrorKey(modify.error))}</FormAlert> : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" size="lg">
            {t('reservations:dialog.back')}
          </Button>
        </DialogClose>
        <Button type="submit" size="lg" disabled={!change || modify.isPending}>
          {t('reservations:modify.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}

const SELECT_CLASS = 'h-11 w-full rounded-md border border-input bg-card px-2 text-base';

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

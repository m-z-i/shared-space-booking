import { useNavigate } from '@tanstack/react-router';
import { History, Info } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { Label } from '@/components/ui/label';
import { formatDate, formatTime, formatTimeRange, localDay, zonedDate } from '@/lib/datetime';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { useCreateReservationMutation } from '../api';
import {
  capacityOf,
  defaultEnd,
  endOptions,
  placesNeeded,
  startOptions,
  type BookingResource,
  type BookingSettings,
  type Segment,
} from '../model';
import type { BookingPrefill } from '../prefill';

/** Guests offered for resources without a capacity limit (pool). */
const MAX_GUESTS_UNLIMITED = 9;

type Props = {
  resource: BookingResource;
  segments: readonly Segment[];
  settings: BookingSettings;
  day: string;
  now: Date;
  /** Why nothing can be booked on this day (closed, out of season, …), or null. */
  unavailable: string | null;
  /** "Book again" values (FR-BOOK-007); the form says it was pre-filled. */
  prefill?: BookingPrefill | null;
};

/** "Pick a time" booking: start, end, guests and private/shared use (FR-BOOK-002, BR-015, BR-017). */
export function BookingForm({ resource, segments, settings, day, now, unavailable, prefill = null }: Props) {
  const { t, i18n } = useTranslation(['booking', 'errors']);
  const navigate = useNavigate();
  const create = useCreateReservationMutation(day);
  const ids = { mode: useId(), start: useId(), end: useId(), guests: useId() };

  const canChoose = resource.booking_mode === 'exclusive_or_shared';
  const [exclusiveChoice, setExclusiveChoice] = useState(prefill?.private ?? false);
  const exclusive = resource.booking_mode === 'exclusive' || (canChoose && exclusiveChoice);
  const capacity = capacityOf(resource);
  const maxGuests = Number.isFinite(capacity) ? capacity - 1 : MAX_GUESTS_UNLIMITED;
  const [guests, setGuests] = useState(Math.min(prefill?.guests ?? 0, maxGuests));
  const partySize = exclusive ? 1 : 1 + guests;
  const prefillStart = prefill ? zonedDate(day, prefill.start).getTime() : null;
  const [startChoice, setStartChoice] = useState<number | null>(prefillStart);
  const prefillEnd = prefill && prefillStart !== null ? prefillStart + prefill.minutes * 60_000 : null;
  const [endChoice, setEndChoice] = useState<number | null>(prefillEnd);
  const prefillNote = prefill ? <PrefillNote /> : null;

  if (unavailable)
    return (
      <>
        {prefillNote}
        <p className="text-muted-foreground">{unavailable}</p>
      </>
    );

  const needed = placesNeeded(resource, exclusive, partySize);
  const starts = startOptions({ resource, segments, settings, now, needed });
  const start = starts.find((s) => s.getTime() === startChoice) ?? starts[0];
  if (!start)
    return (
      <>
        {prefillNote}
        <p className="text-muted-foreground">{t('booking:book.noTime')}</p>
      </>
    );
  const ends = endOptions({ resource, segments, settings, start, needed });
  const end = ends.find((e) => e.getTime() === endChoice) ?? defaultEnd(ends, start);
  if (!end)
    return (
      <>
        {prefillNote}
        <p className="text-muted-foreground">{t('booking:book.noTime')}</p>
      </>
    );
  // Whether the pre-filled period is free for the chosen party on this day (FR-BOOK-007).
  const prefillFree =
    prefillStart !== null &&
    starts.some((s) => s.getTime() === prefillStart) &&
    endOptions({ resource, segments, settings, start: new Date(prefillStart), needed }).some(
      (e) => e.getTime() === prefillEnd,
    );
  const dayLabel = localDay(now) === day ? t('booking:days.today') : formatDate(start, i18n.language);
  const range = formatTimeRange(start, end, i18n.language);

  const submit = () =>
    create.mutate(
      { resourceId: resource.id, start, end, partySize, exclusive },
      {
        onSuccess: (reservationId) => void navigate({ to: '/booked/$reservationId', params: { reservationId } }),
      },
    );

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {prefill ? <PrefillNote free={prefillFree} /> : null}
      {canChoose ? (
        <fieldset className="grid grid-cols-2 gap-1 rounded-lg bg-secondary p-1">
          <legend className="sr-only">{t('booking:book.mode.legend')}</legend>
          {(['shared', 'exclusive'] as const).map((mode) => (
            <label
              key={mode}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-md px-2 text-sm font-medium has-checked:bg-card has-checked:shadow-sm has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name={ids.mode}
                className="sr-only"
                checked={(mode === 'exclusive') === exclusiveChoice}
                onChange={() => setExclusiveChoice(mode === 'exclusive')}
              />
              {t(`booking:book.mode.${mode}`)}
            </label>
          ))}
        </fieldset>
      ) : null}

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

      {!exclusive ? (
        <Field id={ids.guests} label={t('booking:book.guests')}>
          <select
            id={ids.guests}
            className={SELECT_CLASS}
            value={guests}
            onChange={(event) => setGuests(Number(event.target.value))}
          >
            {Array.from({ length: maxGuests + 1 }, (_, count) => (
              <option key={count} value={count}>
                {count === 0 ? t('booking:book.noGuests') : t('booking:book.guestCount', { count })}
              </option>
            ))}
          </select>
        </Field>
      ) : null}

      <p role="status" className="text-sm">
        <b>
          {dayLabel} {range}
        </b>
        {', '}
        {exclusive && capacity > 1 ? t('booking:book.private') : t('booking:book.places', { count: partySize })}
      </p>

      {create.isError ? <FormAlert>{t(rpcErrorKey(create.error))}</FormAlert> : null}

      <Button type="submit" size="lg" disabled={create.isPending}>
        {t('booking:book.submit')}
      </Button>
    </form>
  );
}

/** Says the form was pre-filled, or that the pre-filled time is not free on this day (FR-BOOK-007). */
function PrefillNote({ free = false }: { free?: boolean }) {
  const { t } = useTranslation('reservations');
  return (
    <p className="flex items-start gap-2 rounded-lg bg-secondary p-3 text-sm text-secondary-foreground">
      {free ? (
        <History aria-hidden className="mt-0.5 size-4 shrink-0" />
      ) : (
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
      )}
      {free ? t('rebook.prefilled') : t('rebook.prefilledNotFree')}
    </p>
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

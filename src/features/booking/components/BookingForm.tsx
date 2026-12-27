import { useNavigate } from '@tanstack/react-router';
import { History, Info } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { Label } from '@/components/ui/label';
import { durationText } from '@/features/reservations/components/when-text';
import { JoinWaitlistForm } from '@/features/waitlist/components/JoinWaitlistForm';
import { hasWaitlist } from '@/features/waitlist/model';
import { formatDate, formatTime, formatTimeRange, localDay, zonedDate } from '@/lib/datetime';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { useOnline } from '@/lib/use-online';
import { useCreateReservationMutation, useQuickStartMutation } from '../api';
import {
  capacityOf,
  checkQuickStart,
  defaultEnd,
  durationOptions,
  endOptions,
  fits,
  placesNeeded,
  quickStartOffered,
  quickStartTime,
  startOptions,
  type BookingResource,
  type BookingSettings,
  type Segment,
} from '../model';
import type { BookingPrefill } from '../prefill';

/** Guests offered for resources without a capacity limit (pool). */
const MAX_GUESTS_UNLIMITED = 9;
/** Suggested quick-start length: the longest free duration up to one hour. */
const PREFERRED_MINUTES = 60;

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

/**
 * "Start now" (FR-BOOK-009) or "Pick a time" (FR-BOOK-002): guests and private/shared use apply to
 * both (BR-014, BR-017). "Start now" is preselected while it is possible (10-ui-ux-guidelines).
 */
export function BookingForm({ resource, segments, settings, day, now, unavailable, prefill = null }: Props) {
  const { t, i18n } = useTranslation(['booking', 'errors', 'reservations']);
  const { t: tr } = useTranslation('reservations');
  const navigate = useNavigate();
  const create = useCreateReservationMutation(day);
  const quickStart = useQuickStartMutation(day);
  const online = useOnline();
  const submitButton = useRef<HTMLButtonElement>(null);
  const ids = { when: useId(), mode: useId(), start: useId(), end: useId(), guests: useId(), duration: useId() };

  const canChoose = resource.booking_mode === 'exclusive_or_shared';
  const [exclusiveChoice, setExclusiveChoice] = useState(prefill?.private ?? false);
  const exclusive = resource.booking_mode === 'exclusive' || (canChoose && exclusiveChoice);
  const capacity = capacityOf(resource);
  const maxGuests = Number.isFinite(capacity) ? capacity - 1 : MAX_GUESTS_UNLIMITED;
  const [guests, setGuests] = useState(Math.min(prefill?.guests ?? 0, maxGuests));
  const partySize = exclusive ? 1 : 1 + guests;
  const needed = placesNeeded(resource, exclusive, partySize);

  const prefillStart = prefill ? zonedDate(day, prefill.start).getTime() : null;
  const [startChoice, setStartChoice] = useState<number | null>(prefillStart);
  const prefillEnd = prefill && prefillStart !== null ? prefillStart + prefill.minutes * 60_000 : null;
  const [endChoice, setEndChoice] = useState<number | null>(prefillEnd);
  const prefillNote = prefill ? <PrefillNote /> : null;

  const [when, setWhen] = useState<'now' | 'later'>(prefill ? 'later' : 'now');
  const [durationChoice, setDurationChoice] = useState<number | null>(null);
  /** Joining the waitlist instead (FR-BOOK-008), optionally for the period that was just taken. */
  const [waitlist, setWaitlist] = useState<{ initial: { start: Date; end: Date } | null } | null>(null);
  /** The period of the last booking attempt: once it is taken the selects move on, this does not. */
  const [attempt, setAttempt] = useState<{ start: Date; end: Date } | null>(null);
  const quickOffered = !unavailable && quickStartOffered({ resource, segments, settings, now, day });
  const quick = quickOffered && when === 'now';

  if (unavailable)
    return (
      <>
        {prefillNote}
        <p className="text-muted-foreground">{unavailable}</p>
      </>
    );

  const placesText =
    exclusive && capacity > 1 ? t('booking:book.private') : t('booking:book.places', { count: partySize });
  // Booking needs a connection (FR-PWA-002); the offline banner explains why.
  const pending = create.isPending || quickStart.isPending || !online;
  const error = create.isError ? create.error : quickStart.isError ? quickStart.error : null;
  const onBooked = (reservationId: string) =>
    void navigate({ to: '/booked/$reservationId', params: { reservationId } });

  const whenSwitch = quickOffered ? (
    <Segmented
      name={ids.when}
      legend={t('booking:book.when.legend')}
      value={when}
      options={[
        { value: 'now', label: t('booking:book.when.now') },
        { value: 'later', label: t('booking:book.when.later') },
      ]}
      onChange={(value) => {
        setWhen(value);
        create.reset();
        quickStart.reset();
      }}
    />
  ) : null;

  const modeSwitch = canChoose ? (
    <Segmented
      name={ids.mode}
      legend={t('booking:book.mode.legend')}
      value={exclusiveChoice ? 'exclusive' : 'shared'}
      options={[
        { value: 'shared', label: t('booking:book.mode.shared') },
        { value: 'exclusive', label: t('booking:book.mode.exclusive') },
      ]}
      onChange={(value) => setExclusiveChoice(value === 'exclusive')}
    />
  ) : null;

  const guestsField = !exclusive ? (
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
  ) : null;

  const errorAlert = error ? <FormAlert>{t(rpcErrorKey(error))}</FormAlert> : null;

  if (waitlist)
    return (
      <JoinWaitlistForm
        resource={resource}
        segments={segments}
        settings={settings}
        day={day}
        now={now}
        exclusive={exclusive}
        partySize={partySize}
        needed={needed}
        placesText={placesText}
        controls={
          <>
            {modeSwitch}
            {guestsField}
          </>
        }
        initial={waitlist.initial}
        onBack={() => setWaitlist(null)}
      />
    );
  const waitlistLink = hasWaitlist(resource) ? (
    <Button type="button" variant="link" className="self-start px-0" onClick={() => setWaitlist({ initial: null })}>
      {t('reservations:waitlist.taken')}
    </Button>
  ) : null;

  // --- Start now (FR-BOOK-009, BR-021, BR-022) ---------------------------------------------------
  if (quick) {
    const start = quickStartTime(now, settings.stepMinutes);
    const durations = durationOptions(resource, settings);
    const suggested = [...durations]
      .reverse()
      .find((m) => m <= PREFERRED_MINUTES && fits(segments, start, new Date(start.getTime() + m * 60_000), needed));
    const minutes = durationChoice ?? suggested ?? resource.min_minutes;
    const end = new Date(start.getTime() + minutes * 60_000);
    const check = checkQuickStart({ resource, segments, settings, start, minutes, needed });
    const hintId = `${ids.duration}-hint`;

    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (check.ok)
            quickStart.mutate({ resourceId: resource.id, minutes, partySize, exclusive }, { onSuccess: onBooked });
        }}
      >
        {whenSwitch}
        {modeSwitch}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            {/* Same metrics as Label (leading-none), so it lines up with the Duration field. */}
            <span className="text-sm leading-none font-medium">{t('booking:book.start')}</span>
            <p className="flex h-11 items-center rounded-md border border-dashed px-2 text-base">
              {t('booking:book.quick.now', { time: formatTime(start, i18n.language) })}
            </p>
          </div>
          <Field id={ids.duration} label={t('booking:book.quick.duration')}>
            <select
              id={ids.duration}
              className={SELECT_CLASS}
              value={minutes}
              aria-describedby={hintId}
              onChange={(event) => {
                setDurationChoice(Number(event.target.value));
                quickStart.reset();
              }}
            >
              {durationOptions(resource, settings).map((m) => (
                <option key={m} value={m}>
                  {durationText(tr, m)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <p id={hintId} className="text-sm text-muted-foreground">
          {t('booking:book.quick.hint', { step: settings.stepMinutes, max: durationText(tr, resource.max_minutes) })}
        </p>
        {guestsField}

        <p role="status" className="text-sm">
          {check.ok ? (
            <>
              <b>
                {t('booking:days.today')} {formatTimeRange(start, end, i18n.language)}
              </b>
              {', '}
              {placesText}
            </>
          ) : (
            t('booking:book.quick.busy', {
              time: formatTime(check.busyFrom, i18n.language),
              duration: durationText(tr, minutes),
            })
          )}
        </p>
        {errorAlert}

        <Button ref={submitButton} type="submit" size="lg" disabled={!check.ok || pending}>
          {t('booking:book.quick.submit')}
        </Button>
        {/* Never shorten silently: offer the longest free duration instead (FR-BOOK-009). */}
        {!check.ok && check.longest !== null ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => {
              setDurationChoice(check.longest);
              submitButton.current?.focus();
            }}
          >
            {t('booking:book.quick.fit', {
              duration: durationText(tr, check.longest),
              time: formatTime(new Date(start.getTime() + check.longest * 60_000), i18n.language),
            })}
          </Button>
        ) : null}
      </form>
    );
  }

  // --- Pick a time (FR-BOOK-002) -----------------------------------------------------------------
  const starts = startOptions({ resource, segments, settings, now, needed });
  const start = starts.find((s) => s.getTime() === startChoice) ?? starts[0];
  if (!start)
    return (
      <>
        {prefillNote}
        <p className="text-muted-foreground">{t('booking:book.noTime')}</p>
        {waitlistLink}
      </>
    );
  const ends = endOptions({ resource, segments, settings, start, needed });
  const end = ends.find((e) => e.getTime() === endChoice) ?? defaultEnd(ends, start);
  if (!end)
    return (
      <>
        {prefillNote}
        <p className="text-muted-foreground">{t('booking:book.noTime')}</p>
        {waitlistLink}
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

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setAttempt({ start, end });
        create.mutate({ resourceId: resource.id, start, end, partySize, exclusive }, { onSuccess: onBooked });
      }}
    >
      {whenSwitch}
      {prefill ? <PrefillNote free={prefillFree} /> : null}
      {modeSwitch}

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

      {guestsField}

      <p role="status" className="text-sm">
        <b>
          {dayLabel} {formatTimeRange(start, end, i18n.language)}
        </b>
        {', '}
        {placesText}
      </p>

      {errorAlert}
      {/* Just taken or not enough places: wait for exactly this period instead (FR-BOOK-008). */}
      {attempt &&
      hasWaitlist(resource) &&
      (rpcErrorKey(error) === 'errors:SSB10' || rpcErrorKey(error) === 'errors:SSB11') ? (
        <Button type="button" variant="outline" size="lg" onClick={() => setWaitlist({ initial: attempt })}>
          {t('reservations:waitlist.joinThis')}
        </Button>
      ) : null}

      <Button type="submit" size="lg" disabled={pending}>
        {t('booking:book.submit')}
      </Button>
      {waitlistLink}
    </form>
  );
}

type SegmentedProps<T extends string> = {
  name: string;
  legend: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
};

/** Two-way switch built from native radios (keyboard and screen-reader friendly). */
function Segmented<T extends string>({ name, legend, value, options, onChange }: SegmentedProps<T>) {
  return (
    <fieldset className="grid grid-cols-2 gap-1 rounded-lg bg-secondary p-1">
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className="flex min-h-11 cursor-pointer items-center justify-center rounded-md px-2 text-sm font-medium has-checked:bg-card has-checked:shadow-sm has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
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

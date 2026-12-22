import { Link } from '@tanstack/react-router';
import { CircleCheck, Hourglass } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { Label } from '@/components/ui/label';
import { fits, type BookingResource, type BookingSettings, type Segment } from '@/features/booking/model';
import { formatDate, formatTime, formatTimeRange, localDay } from '@/lib/datetime';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { useOnline } from '@/lib/use-online';
import { useJoinWaitlistMutation } from '../api';
import { waitlistEndOptions, waitlistStartOptions } from '../model';

type Props = {
  resource: BookingResource;
  segments: readonly Segment[];
  settings: BookingSettings;
  day: string;
  now: Date;
  exclusive: boolean;
  partySize: number;
  needed: number;
  /** Private/shared switch and guests, shared with the booking form. */
  controls: ReactNode;
  placesText: string;
  initial?: { start: Date; end: Date } | null;
  onBack: () => void;
};

/**
 * Join the waitlist for a taken period (FR-BOOK-008, BR-018): any period of the opening window may
 * be chosen; a free one should be booked instead. The database checks every other rule.
 */
export function JoinWaitlistForm(props: Props) {
  const { resource, segments, settings, day, now, exclusive, partySize, needed, controls, placesText } = props;
  const { t, i18n } = useTranslation(['reservations', 'booking', 'errors']);
  const ids = { start: useId(), end: useId() };
  const join = useJoinWaitlistMutation();
  const online = useOnline();
  const [startChoice, setStartChoice] = useState<number | null>(props.initial?.start.getTime() ?? null);
  const [endChoice, setEndChoice] = useState<number | null>(props.initial?.end.getTime() ?? null);

  if (join.isSuccess) {
    const offered = join.data === 'offered';
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-lg border p-4">
        <p className="flex items-start gap-2 font-medium">
          {offered ? (
            <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
          ) : (
            <Hourglass aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
          )}
          {offered ? t('reservations:waitlist.joinedOffered') : t('reservations:waitlist.joined')}
        </p>
        <Button asChild variant="outline">
          <Link to="/reservations">{t('reservations:now.all')}</Link>
        </Button>
      </div>
    );
  }

  const starts = waitlistStartOptions({ resource, segments, settings, now });
  const start = starts.find((s) => s.getTime() === startChoice) ?? starts[0];
  const ends = start ? waitlistEndOptions({ resource, segments, settings, start }) : [];
  const end =
    ends.find((e) => e.getTime() === endChoice) ??
    [...ends].reverse().find((e) => start && e.getTime() - start.getTime() <= 60 * 60_000) ??
    ends[0];

  const back = (
    <Button type="button" variant="link" className="self-start px-0" onClick={props.onBack}>
      {t('reservations:waitlist.back')}
    </Button>
  );
  if (!start || !end) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-muted-foreground">{t('booking:book.noTime')}</p>
        {back}
      </div>
    );
  }

  const free = fits(segments, start, end, needed);
  const dayLabel = localDay(now) === day ? t('booking:days.today') : formatDate(start, i18n.language);

  return (
    <form
      className="flex flex-col gap-4"
      aria-labelledby={`${ids.start}-title`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!free) join.mutate({ resourceId: resource.id, start, end, partySize, exclusive });
      }}
    >
      <h3 id={`${ids.start}-title`} className="flex items-center gap-2 font-semibold">
        <Hourglass aria-hidden className="size-4 text-primary" />
        {t('reservations:waitlist.joinTitle')}
      </h3>
      <p className="text-sm text-muted-foreground">{t('reservations:waitlist.joinInfo')}</p>
      {controls}
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={ids.start}>{t('booking:book.start')}</Label>
          <select
            id={ids.start}
            className={SELECT_CLASS}
            value={start.getTime()}
            onChange={(event) => {
              setStartChoice(Number(event.target.value));
              setEndChoice(null);
              join.reset();
            }}
          >
            {starts.map((option) => (
              <option key={option.getTime()} value={option.getTime()}>
                {formatTime(option, i18n.language)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={ids.end}>{t('booking:book.end')}</Label>
          <select
            id={ids.end}
            className={SELECT_CLASS}
            value={end.getTime()}
            onChange={(event) => {
              setEndChoice(Number(event.target.value));
              join.reset();
            }}
          >
            {ends.map((option) => (
              <option key={option.getTime()} value={option.getTime()}>
                {formatTime(option, i18n.language)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p role="status" className="text-sm">
        {free ? (
          t('reservations:waitlist.isFree')
        ) : (
          <>
            <b>
              {dayLabel} {formatTimeRange(start, end, i18n.language)}
            </b>
            {', '}
            {placesText}
          </>
        )}
      </p>
      {join.isError ? (
        <FormAlert>
          {rpcErrorKey(join.error) === 'errors:SSB27'
            ? t('reservations:waitlist.limit', { count: settings.maxFutureBookings })
            : t(rpcErrorKey(join.error))}
        </FormAlert>
      ) : null}
      <Button type="submit" size="lg" disabled={free || join.isPending || !online}>
        {t('reservations:waitlist.join')}
      </Button>
      {back}
    </form>
  );
}

const SELECT_CLASS = 'h-11 w-full rounded-md border border-input bg-card px-2 text-base';

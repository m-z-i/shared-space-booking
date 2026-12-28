import { Link, useParams, useSearch } from '@tanstack/react-router';
import { ArrowLeft, CircleCheck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useResourcesQuery } from '@/features/resources/api';
import { capacityLabel, localizedText } from '@/features/resources/model';
import { formatDate, formatDayMonth, formatTimeRange, localDay } from '@/lib/datetime';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';
import { useBookingSettingsQuery, useOccupancyQuery, useOpeningHoursQuery } from '../api';
import { completePrefill } from '../prefill';
import { capacityOf, resourceDay, type OccupancyEntry, type Segment } from '../model';
import { BookingForm } from './BookingForm';
import { STATE_CLASS } from './availability-style';
import { statusText } from './status-text';
import { Spinner } from '@/components/ui/spinner';

/**
 * Availability of one resource and the booking form: its own screen below 1024 px, a side panel
 * from 1024 px (10-ui-ux-guidelines).
 */
export function BookingPanel() {
  const { t, i18n } = useTranslation(['booking', 'common']);
  const { resourceId } = useParams({ from: '/app/home/book/$resourceId' });
  const search = useSearch({ from: '/app/home/book/$resourceId' });
  const now = useNow();
  const today = localDay(now);
  const day = search.day && search.day >= today ? search.day : today;

  const resources = useResourcesQuery();
  const hours = useOpeningHoursQuery();
  const settings = useBookingSettingsQuery();
  const occupancy = useOccupancyQuery(day);

  const resource = resources.data?.find((r) => r.id === resourceId);
  const name = resource ? localizedText(resource.name, i18n.language) : '';

  let body;
  if (!resources.data || !hours.data || !settings.data || !occupancy.data) {
    body =
      resources.isError || hours.isError || settings.isError || occupancy.isError ? (
        <p role="status" className="text-muted-foreground">
          {t('common:states.error')}
        </p>
      ) : (
        <Spinner size="sm" />
      );
  } else if (!resource) {
    body = <p role="alert">{t('booking:book.notFound')}</p>;
  } else {
    const state = resourceDay({
      resource,
      hours: hours.data,
      entries: occupancy.data,
      settings: settings.data,
      day,
      today,
      now,
    });
    const label = capacityLabel(resource);
    body = (
      <>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Users aria-hidden className="size-4" />
          {t(`booking:${label.key}`, label.values)}
        </p>
        {state.window ? (
          <>
            <p className="text-muted-foreground">
              {t('booking:book.openHours', {
                day: day === today ? t('booking:days.today') : formatDate(state.window.start, i18n.language),
                hours: formatTimeRange(state.window.start, state.window.end, i18n.language),
              })}
            </p>
            <OccupancyList
              segments={state.segments.filter((s) => s.end > now)}
              capacity={capacityOf(resource)}
              unlimited={resource.booking_mode === 'shared' && resource.capacity === null}
            />
          </>
        ) : null}
        <BookingForm
          key={`${day}|${search.start ?? ''}|${search.minutes ?? ''}|${search.guests ?? ''}|${String(search.private ?? '')}`}
          prefill={completePrefill(search)}
          resource={resource}
          segments={state.segments}
          settings={settings.data}
          day={day}
          now={now}
          unavailable={
            state.window && state.status.kind !== 'outOfSeason' && state.status.kind !== 'notYetBookable'
              ? null
              : state.status.kind === 'outOfSeason' && resource.season_start && resource.season_end
                ? // BR-020: name the yearly season, without a year.
                  t('booking:book.outOfSeason', {
                    start: formatDayMonth(resource.season_start, i18n.language),
                    end: formatDayMonth(resource.season_end, i18n.language),
                  })
                : statusText(t, state.status, i18n.language)
          }
        />
      </>
    );
  }

  return (
    <section
      aria-labelledby="booking-title"
      className="flex flex-col gap-4 lg:sticky lg:top-17 lg:rounded-xl lg:border lg:bg-card lg:p-5 lg:shadow-sm"
    >
      <Button asChild variant="link" className="self-start px-0 lg:hidden">
        <Link to="/" search={{ day }}>
          <ArrowLeft aria-hidden />
          {t('booking:book.back')}
        </Link>
      </Button>
      <h2 id="booking-title" className="text-xl font-bold">
        {name ? t('booking:book.title', { resource: name }) : t('booking:book.titleFallback')}
      </h2>
      {body}
    </section>
  );
}

type ListProps = { segments: Segment[]; capacity: number; unlimited: boolean };

/** Occupied and free periods in words, with owners as their visibility allows (FR-BOOK-001, FR-PROF-005). */
function OccupancyList({ segments, capacity, unlimited }: ListProps) {
  const { t, i18n } = useTranslation('booking');
  if (segments.length === 0) return null;

  const rowText = (segment: Segment) => {
    switch (segment.state) {
      case 'cleaning':
        return t('book.row.cleaning');
      case 'maintenance':
        return segment.reason ? t('book.row.maintenanceReason', { reason: segment.reason }) : t('book.row.maintenance');
      case 'full':
        return capacity === 1 ? t('book.row.booked') : t('book.row.full');
      case 'free':
      case 'partial':
        if (unlimited) return segment.used === 0 ? t('book.row.free') : t('book.row.people', { count: segment.used });
        if (capacity === 1 || segment.used === 0) return t('book.row.free');
        return t('book.row.placesFree', { free: segment.free, capacity });
    }
  };

  return (
    <ul aria-label={t('book.occupancy')} className="flex flex-col divide-y rounded-lg border text-sm">
      {segments.map((segment) => (
        <li key={segment.start.getTime()} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 px-3 py-2">
          <span className="flex items-center gap-2 font-medium tabular-nums">
            <i aria-hidden className={cn('size-3 shrink-0 rounded-sm', STATE_CLASS[segment.state])} />
            {formatTimeRange(segment.start, segment.end, i18n.language)}
          </span>
          <span className="flex flex-col">
            {rowText(segment)}
            {segment.reservations.length > 0 ? (
              <small className="text-muted-foreground">
                {segment.reservations.map((r) => (
                  <Owner key={r.reservationId ?? r.start.getTime()} entry={r} />
                ))}
              </small>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Owner({ entry }: { entry: OccupancyEntry }) {
  const { t } = useTranslation('booking');
  const parts = [
    // No apartment code without a whitelist entry (ADR-0016): "someone" unless the name is public.
    entry.isOwn
      ? t('book.owner.you')
      : (entry.owner.apartmentCode ?? (entry.owner.fullName ? null : t('book.owner.someone'))),
    entry.isOwn ? null : entry.owner.fullName,
    entry.partySize > 1 ? t('book.owner.party', { count: entry.partySize }) : null,
  ].filter(Boolean);
  return (
    <span className="mr-3 inline-flex flex-wrap items-center gap-x-1.5">
      <span>{parts.join(' · ')}</span>
      {entry.checkedIn ? (
        <span className="inline-flex items-center gap-0.5">
          <CircleCheck aria-hidden className="size-3.5 text-primary" />
          {t('book.owner.checkedIn')}
        </span>
      ) : null}
      {!entry.isOwn && entry.owner.phone ? (
        <a className="text-primary underline" href={`tel:${entry.owner.phone}`}>
          {entry.owner.phone}
        </a>
      ) : null}
      {!entry.isOwn && entry.owner.email ? (
        <a className="break-all text-primary underline" href={`mailto:${entry.owner.email}`}>
          {entry.owner.email}
        </a>
      ) : null}
    </span>
  );
}

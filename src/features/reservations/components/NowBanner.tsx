import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BookingSettings, OpeningHours } from '@/features/booking/model';
import { localizedText, type Resource } from '@/features/resources/model';
import { formatTime } from '@/lib/datetime';
import { useMyReservationsQuery } from '../api';
import { splitReservations } from '../model';
import { CheckedIn } from './CheckedIn';
import { ReservationActions } from './ReservationActions';
import { whenText } from './when-text';

type Props = {
  resources: readonly Resource[];
  hours: readonly OpeningHours[];
  settings: BookingSettings;
  now: Date;
};

/**
 * Home: the running booking with Check in · Extend · End in one row, or else the next booking
 * (10-ui-ux-guidelines). The check-in button is the prompt at the start (BR-010).
 */
export function NowBanner({ resources, hours, settings, now }: Props) {
  const { t, i18n } = useTranslation('reservations');
  const reservations = useMyReservationsQuery();
  const [announcement, setAnnouncement] = useState('');
  const { running, upcoming } = splitReservations(reservations.data ?? [], now);
  const current = running[0];
  const next = upcoming[0];
  const nameOf = (resourceId: string) => {
    const resource = resources.find((r) => r.id === resourceId);
    return resource ? localizedText(resource.name, i18n.language) : t('unknownResource');
  };

  return (
    <>
      <p role="status" className="font-medium empty:hidden">
        {announcement}
      </p>
      {current ? (
        <section
          aria-labelledby="now-heading"
          className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-card p-4 shadow-sm"
        >
          <div className="flex flex-col gap-0.5">
            <h2 id="now-heading" className="text-sm font-semibold text-primary uppercase">
              {t('now.running')}
            </h2>
            <strong className="text-lg">
              {t('now.until', { resource: nameOf(current.resourceId), time: formatTime(current.end, i18n.language) })}
            </strong>
            <CheckedIn reservation={current} />
          </div>
          <ReservationActions
            compact
            reservation={current}
            resource={resources.find((r) => r.id === current.resourceId)}
            name={nameOf(current.resourceId)}
            hours={hours}
            settings={settings}
            now={now}
            announce={setAnnouncement}
          />
        </section>
      ) : next ? (
        <section
          aria-labelledby="next-heading"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3"
        >
          <div className="flex flex-col">
            <h2 id="next-heading" className="text-sm font-semibold text-muted-foreground">
              {t('now.next')}
            </h2>
            <span className="font-semibold">
              {nameOf(next.resourceId)}, {whenText(t, next.start, next.end, now, i18n.language)}
            </span>
          </div>
          <Link to="/reservations" className="inline-flex min-h-11 items-center text-primary underline">
            {t('now.all')}
          </Link>
        </section>
      ) : null}
    </>
  );
}

import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { ChevronDown, CircleCheck, CircleX, Clock } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SetupNotice } from '@/app/layout/SetupNotice';
import { Button } from '@/components/ui/button';
import { useBookingSettingsQuery, useOpeningHoursQuery } from '@/features/booking/api';
import type { BookingSettings, OpeningHours } from '@/features/booking/model';
import { useResourcesQuery } from '@/features/resources/api';
import { ResourceIcon } from '@/features/resources/components/ResourceIcon';
import { localizedText, type Resource } from '@/features/resources/model';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { supabase } from '@/lib/supabase';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';
import { useMyWaitlistQuery } from '@/features/waitlist/api';
import { OfferSection, WaitingSection } from '@/features/waitlist/components/WaitlistSections';
import { splitWaitlist } from '@/features/waitlist/model';
import { useCheckInMutation, useMyReservationsQuery } from '../api';
import { pastState, splitReservations, type MyReservation } from '../model';
import { CheckedIn } from './CheckedIn';
import { ReservationActions } from './ReservationActions';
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
  const { t, i18n } = useTranslation(['reservations', 'common', 'errors']);
  const now = useNow();
  const reservations = useMyReservationsQuery();
  const resources = useResourcesQuery();
  const hours = useOpeningHoursQuery();
  const settings = useBookingSettingsQuery();
  const waitlist = useMyWaitlistQuery();
  const [announcement, setAnnouncement] = useState('');
  useCheckInFromNotification(reservations.data, resources.data, i18n.language, setAnnouncement);
  const highlighted = useHighlightFromNotification(Boolean(reservations.data && waitlist.data));
  const queries = [reservations, resources, hours, settings, waitlist];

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
  if (!reservations.data || !resources.data || !hours.data || !settings.data || !waitlist.data) {
    return (
      <p role="status" className="text-muted-foreground">
        {t('common:states.loading')}
      </p>
    );
  }

  const { running, upcoming, past } = splitReservations(reservations.data, now);
  const current = [...running, ...upcoming];
  const { offers, waiting } = splitWaitlist(waitlist.data, now);
  const entryProps = { resources: resources.data, now, announce: setAnnouncement };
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
      <OfferSection entries={offers} highlightedId={highlighted.offer} {...entryProps} />
      <section aria-labelledby="current-heading" className="flex flex-col gap-2">
        <h2 id="current-heading" className="text-lg font-semibold">
          {t('reservations:current')}
        </h2>
        {current.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {current.map((reservation) => (
              <li key={reservation.id}>
                <ReservationCard
                  reservation={reservation}
                  highlighted={reservation.id === highlighted.highlight}
                  {...context}
                />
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
      <WaitingSection entries={waiting} {...entryProps} />
      <details className="group rounded-xl border bg-card">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 font-semibold hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          {t('reservations:past')}
          <ChevronDown
            aria-hidden
            className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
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

/** One current or upcoming reservation (mockup my-reservations). */
function ReservationCard({
  reservation,
  highlighted,
  resources,
  hours,
  settings,
  now,
  announce,
}: CardContext & { reservation: MyReservation; highlighted: boolean }) {
  const { t, i18n } = useTranslation(['reservations', 'booking']);
  const resource = resources.find((r) => r.id === reservation.resourceId);
  const name = resource ? localizedText(resource.name, i18n.language) : t('reservations:unknownResource');
  // Upcoming cards put the calendar button in the top-left corner (from ReservationActions), so the
  // amenity icon moves next to the name; running cards keep the icon in the corner.
  const upcoming = reservation.start > now;

  return (
    <article
      id={`reservation-${reservation.id}`}
      tabIndex={highlighted ? -1 : undefined}
      className={cn(
        // Phones: corner | details | stacked actions. From 640 px the actions move below the details.
        'grid scroll-mt-16 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-3 rounded-xl border bg-card p-3 shadow-sm outline-none sm:grid-cols-[auto_minmax(0,1fr)] sm:p-4',
        highlighted && 'ring-[3px] ring-accent',
      )}
    >
      {!upcoming && resource ? (
        <ResourceIcon resource={resource} className="col-start-1 row-start-1 mt-0.5 size-6 text-primary" />
      ) : null}
      <div className="col-start-2 row-start-1 flex min-w-0 flex-col gap-0.5">
        <h3 className="flex items-center gap-1.5 font-semibold">
          {upcoming && resource ? <ResourceIcon resource={resource} className="size-4 shrink-0 text-primary" /> : null}
          <span className="min-w-0">{name}</span>
        </h3>
        <p className="font-bold sm:text-lg">{whenText(t, reservation.start, reservation.end, now, i18n.language)}</p>
        <small className="text-muted-foreground">
          {reservation.exclusive && resource?.booking_mode !== 'exclusive'
            ? t('reservations:private')
            : t('booking:confirmation.party', { count: reservation.partySize })}
        </small>
        <CheckedIn reservation={reservation} />
      </div>
      <ReservationActions
        reservation={reservation}
        resource={resource}
        name={name}
        hours={hours}
        settings={settings}
        now={now}
        announce={announce}
      />
    </article>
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
      <div className="flex min-w-0 flex-col">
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

/**
 * "Check in" on the check-in push opens /reservations?checkin=<id> (FR-PWA-004, FR-CHK-002): check in
 * that reservation if it is running and still booked, then drop the parameter.
 */
function useCheckInFromNotification(
  reservations: readonly MyReservation[] | undefined,
  resources: readonly Resource[] | undefined,
  language: string,
  announce: (message: string) => void,
) {
  const { t } = useTranslation(['reservations', 'errors']);
  const navigate = useNavigate();
  const checkIn = useCheckInMutation();
  const id = useSearch({ strict: false, select: (search: { checkin?: string }) => search.checkin });
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!id || !reservations || !resources || handled.current === id) return;
    handled.current = id;
    void navigate({ to: '/reservations', search: {}, replace: true });
    const reservation = reservations.find((r) => r.id === id);
    const now = new Date();
    if (reservation?.status !== 'booked' || reservation.start > now || reservation.end <= now) return;
    const name = localizedText(resources.find((r) => r.id === reservation.resourceId)?.name, language);
    checkIn.mutate(reservation.id, {
      onSuccess: () => announce(t('reservations:checkIn.done', { resource: name })),
      onError: (error) => announce(t(rpcErrorKey(error))),
    });
  }, [id, reservations, resources, language, navigate, checkIn, announce, t]);
}

/**
 * A tapped reminder or waitlist-offer push opens /reservations?highlight=<id> or ?offer=<entry id>
 * (FR-PWA-004, FR-NOTIF-008): once the lists are loaded, scroll to that card, focus and highlight it.
 */
function useHighlightFromNotification(loaded: boolean): { highlight?: string; offer?: string } {
  const highlight = useSearch({ strict: false, select: (search: { highlight?: string }) => search.highlight });
  const offer = useSearch({ strict: false, select: (search: { offer?: string }) => search.offer });

  useEffect(() => {
    if (!loaded || (!highlight && !offer)) return;
    const element = document.getElementById(offer ? `offer-${offer}` : `reservation-${highlight ?? ''}`);
    if (!element) return;
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- missing in jsdom
    element.scrollIntoView?.({ block: 'center' });
    element.focus({ preventScroll: true });
  }, [loaded, highlight, offer]);

  return { ...(highlight ? { highlight } : {}), ...(offer ? { offer } : {}) };
}

import { Outlet, useMatch, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { SetupNotice } from '@/app/layout/SetupNotice';
import { Button } from '@/components/ui/button';
import { useResourcesQuery } from '@/features/resources/api';
import { groupByCategory } from '@/features/resources/model';
import { BookAgain } from '@/features/reservations/components/BookAgain';
import { NowBanner } from '@/features/reservations/components/NowBanner';
import { OfferBanner } from '@/features/waitlist/components/WaitlistSections';
import { formatDateTime, localDay } from '@/lib/datetime';
import { supabase } from '@/lib/supabase';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';
import { useBookingSettingsQuery, useOccupancyQuery, useOpeningHoursQuery } from '../api';
import { dayAxis, lastBookableDay, resourceDay } from '../model';
import { AvailabilityLegend } from './DayBar';
import { DayPicker } from './DayPicker';
import { ResourceDayCard } from './ResourceDayCard';
import { Spinner } from '@/components/ui/spinner';

/** Home: day picker and every resource with its day bar; the booking panel opens beside it (FR-BOOK-001). */
export function HomePage() {
  const { t, i18n } = useTranslation('booking');
  const now = useNow();
  const booking = useMatch({ from: '/app/home/book/$resourceId', shouldThrow: false });

  return (
    <div className={cn('lg:grid lg:items-start lg:gap-7', booking && 'lg:grid-cols-[minmax(0,1fr)_22rem]')}>
      <div className="flex min-w-0 flex-col gap-5">
        {/* On phones the booking form is its own screen; the heading stays for screen readers. */}
        <header className={cn('flex flex-col gap-1', booking && 'max-lg:sr-only')}>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('home.title')}</h1>
          <p className="text-muted-foreground">{formatDateTime(now, i18n.language)}</p>
        </header>
        <div className={cn('flex flex-col gap-5', booking && 'max-lg:hidden')}>
          {supabase ? <Availability now={now} selectedResourceId={booking?.params.resourceId} /> : <SetupNotice />}
        </div>
      </div>
      <Outlet />
    </div>
  );
}

function Availability({ now, selectedResourceId }: { now: Date; selectedResourceId: string | undefined }) {
  const { t } = useTranslation(['booking', 'common']);
  const search = useSearch({ from: '/app/home' });
  const today = localDay(now);
  const day = search.day && search.day >= today ? search.day : today;

  const resources = useResourcesQuery();
  const hours = useOpeningHoursQuery();
  const settings = useBookingSettingsQuery();
  const occupancy = useOccupancyQuery(day);
  const queries = [resources, hours, settings, occupancy];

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
  if (!resources.data || !hours.data || !settings.data || !occupancy.data) {
    return <Spinner />;
  }

  const groups = groupByCategory(resources.data);
  if (groups.length === 0) return <p className="text-muted-foreground">{t('booking:resources.empty')}</p>;

  const lastDay =
    resources.data
      .map((r) => lastBookableDay(r, today))
      .sort()
      .at(-1) ?? today;
  const days = new Map(
    resources.data.map((resource) => [
      resource.id,
      resourceDay({
        resource,
        hours: hours.data,
        entries: occupancy.data,
        settings: settings.data,
        day,
        today,
        now,
      }),
    ]),
  );
  const axis = dayAxis(
    [...days.values()].map((d) => d.window),
    day,
  );

  return (
    <>
      <OfferBanner resources={resources.data} now={now} />
      <NowBanner resources={resources.data} hours={hours.data} settings={settings.data} now={now} />
      <DayPicker today={today} selected={day} lastDay={lastDay} resourceId={selectedResourceId} />
      {/* After the day picker: the shortcuts show their state on the selected day (FR-BOOK-007). */}
      <BookAgain resources={resources.data} hours={hours.data} entries={occupancy.data} day={day} now={now} />
      {groups.map((group) => (
        <section key={group.category} aria-labelledby={`category-${group.category}`} className="flex flex-col gap-2">
          <h2 id={`category-${group.category}`} className="text-lg font-semibold">
            {t(`booking:category.${group.category}`)}
          </h2>
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {group.items.map((resource) => {
              const resourceState = days.get(resource.id);
              return resourceState ? (
                <li key={resource.id}>
                  <ResourceDayCard
                    resource={resource}
                    resourceDay={resourceState}
                    day={day}
                    axis={axis}
                    now={day === today ? now : undefined}
                    selected={resource.id === selectedResourceId}
                  />
                </li>
              ) : null;
            })}
          </ul>
        </section>
      ))}
      {/* After the last amenity: explains the bars once the user has seen them (FR-BOOK-001). */}
      <AvailabilityLegend />
    </>
  );
}

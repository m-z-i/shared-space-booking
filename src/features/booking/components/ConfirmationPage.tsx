import { Link, useParams } from '@tanstack/react-router';
import { CircleCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CalendarButtons } from '@/features/reservations/components/CalendarButtons';
import { ResourceIcon } from '@/features/resources/components/ResourceIcon';
import { useResourcesQuery } from '@/features/resources/api';
import { localizedText } from '@/features/resources/model';
import { formatLongDate, formatTimeRange, localDay } from '@/lib/datetime';
import { useReservationQuery } from '../api';

/** Shown after a successful booking (FR-BOOK-002; mockup booking-confirmation). */
export function ConfirmationPage() {
  const { t, i18n } = useTranslation(['booking', 'common']);
  const { reservationId } = useParams({ from: '/app/booked/$reservationId' });
  const reservation = useReservationQuery(reservationId);
  const resources = useResourcesQuery();

  if (reservation.isPending || resources.isPending) {
    return (
      <p role="status" className="text-muted-foreground">
        {t('common:states.loading')}
      </p>
    );
  }
  const resource = resources.data?.find((r) => r.id === reservation.data?.resourceId);
  if (!reservation.data || !resource) {
    return <p role="alert">{reservation.isError ? t('common:states.error') : t('booking:confirmation.notFound')}</p>;
  }

  const { start, end, partySize, exclusive } = reservation.data;
  const isToday = localDay(start) === localDay(new Date());
  const name = localizedText(resource.name, i18n.language);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5 text-center">
      <CircleCheck aria-hidden className="size-14 text-primary" />
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('booking:confirmation.title')}</h1>
      <Card className="w-full flex-row items-start gap-4 text-left">
        <ResourceIcon category={resource.category} className="mt-1 size-6 shrink-0 text-primary" />
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{name}</h2>
          <p className="text-xl font-bold">
            {isToday ? `${t('booking:days.today')} ` : null}
            {formatTimeRange(start, end, i18n.language)}
          </p>
          <p className="text-muted-foreground">{formatLongDate(start, i18n.language)}</p>
          <p>
            {exclusive && resource.booking_mode !== 'exclusive'
              ? t('booking:book.private')
              : t('booking:confirmation.party', { count: partySize })}
          </p>
        </div>
      </Card>
      <CalendarButtons reservationId={reservationId} title={name} start={start} end={end} />
      <p className="text-muted-foreground">{t('booking:confirmation.info')}</p>
      <div className="flex w-full flex-col gap-2">
        <Button asChild size="lg">
          <Link to="/reservations">{t('booking:confirmation.myReservations')}</Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link to="/">{t('booking:confirmation.bookMore')}</Link>
        </Button>
      </div>
    </div>
  );
}

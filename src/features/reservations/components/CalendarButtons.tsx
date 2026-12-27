import { CalendarPlus, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { calendarUid, googleCalendarUrl, icsFile } from '../model';

type Props = { reservationId: string; title: string; start: Date; end: Date; sequence?: number | undefined };

/** "Add to Google Calendar" link and an `.ics` download for Apple and other calendars (FR-BOOK-006). */
export function CalendarButtons({ reservationId, title, start, end, sequence }: Props) {
  const { t } = useTranslation('reservations');

  const downloadIcs = () => {
    const ics = icsFile({ uid: calendarUid(reservationId), title, start, end, sequence: sequence ?? 0 }, new Date());
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `reservation-${reservationId.slice(0, 8)}.ics`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
      <Button asChild variant="outline" size="lg">
        <a href={googleCalendarUrl({ title, start, end })} target="_blank" rel="noopener noreferrer">
          <CalendarPlus aria-hidden />
          {t('calendar.google')}
          <span className="sr-only">{t('calendar.newWindow')}</span>
        </a>
      </Button>
      <Button type="button" variant="outline" size="lg" onClick={downloadIcs}>
        <Download aria-hidden />
        {t('calendar.apple')}
      </Button>
    </div>
  );
}

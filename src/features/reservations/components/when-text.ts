import type { TFunction } from 'i18next';
import { addDays, formatLongDate, formatTime, formatTimeRange, localDay } from '@/lib/datetime';

/** "Now, until 15:45", "Today 17:00–18:00", "Tomorrow …" or "Saturday, 22 May 14:00–18:00". */
export function whenText(t: TFunction<'reservations'>, start: Date, end: Date, now: Date, locale: string): string {
  if (start <= now && end > now) return t('when.until', { time: formatTime(end, locale) });
  const range = formatTimeRange(start, end, locale);
  const day = localDay(start);
  const today = localDay(now);
  if (day === today) return t('when.today', { range });
  if (day === addDays(today, 1)) return t('when.tomorrow', { range });
  return t('when.other', { date: formatLongDate(start, locale), range });
}

/** "45 min", "1 hour", "1 h 30 min". */
export function durationText(t: TFunction<'reservations'>, minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t('duration.minutes', { count: rest });
  if (rest === 0) return t('duration.hours', { count: hours });
  return t('duration.hoursMinutes', { hours, minutes: rest });
}

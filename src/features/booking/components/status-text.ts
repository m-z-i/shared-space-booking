import type { TFunction } from 'i18next';
import { formatDate, formatTime, dayAsDate } from '@/lib/datetime';
import type { DayStatus } from '../model';

/** Card line describing a resource on the selected day (FR-BOOK-001). */
export function statusText(t: TFunction<'booking'>, status: DayStatus, locale: string): string {
  switch (status.kind) {
    case 'outOfSeason':
      return t('status.outOfSeason');
    case 'notYetBookable':
      return t('status.notYetBookable', { date: formatDate(dayAsDate(status.from), locale) });
    case 'closed':
      return t('status.closed');
    case 'closedNow':
      return t('status.closedNow');
    case 'maintenance':
      return status.reason
        ? t('status.maintenanceReason', { time: formatTime(status.until, locale), reason: status.reason })
        : t('status.maintenance', { time: formatTime(status.until, locale) });
    case 'openNow':
      return t('status.openNow', { count: status.people });
    case 'placesNow':
      return t('status.placesNow', { free: status.free, capacity: status.capacity });
    case 'freeUntil':
      return t('status.freeUntil', { time: formatTime(status.time, locale) });
    case 'bookedUntil':
      return t('status.bookedUntil', { time: formatTime(status.time, locale) });
    case 'cleaningUntil':
      return t('status.cleaningUntil', { time: formatTime(status.time, locale) });
    case 'freeFrom':
      return t('status.freeFrom', { time: formatTime(status.time, locale) });
    case 'noFreeTime':
      return t('status.noFreeTime');
  }
}

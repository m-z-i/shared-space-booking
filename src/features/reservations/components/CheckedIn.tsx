import { CircleCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatTime } from '@/lib/datetime';
import type { MyReservation } from '../model';

/** "Checked in at 15:10": icon and text, not colour alone (FR-CHK-002, NFR-A11Y-001). */
export function CheckedIn({ reservation }: { reservation: Pick<MyReservation, 'status' | 'checkedInAt'> }) {
  const { t, i18n } = useTranslation('reservations');
  if (reservation.status !== 'checked_in') return null;
  return (
    <small className="flex items-center gap-1">
      <CircleCheck aria-hidden className="size-4 text-primary" />
      {reservation.checkedInAt
        ? t('checkIn.at', { time: formatTime(reservation.checkedInAt, i18n.language) })
        : t('state.checked_in')}
    </small>
  );
}

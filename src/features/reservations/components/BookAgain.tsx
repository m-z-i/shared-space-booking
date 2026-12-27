import { Link } from '@tanstack/react-router';
import { ChevronDown, CircleCheck, CircleSlash } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  daySegments,
  fits,
  inSeason,
  lastBookableDay,
  openingWindow,
  pickerEarliestStart,
  placesNeeded,
  type OccupancyEntry,
  type OpeningHours,
} from '@/features/booking/model';
import { ResourceIcon } from '@/features/resources/components/ResourceIcon';
import { localizedText, type Resource } from '@/features/resources/model';
import { formatTime, localDay, zonedDate } from '@/lib/datetime';
import { useMyReservationsQuery } from '../api';
import { rebookShortcuts, type RebookShortcut } from '../model';
import { durationText } from './when-text';

type Props = {
  resources: readonly Resource[];
  hours: readonly OpeningHours[];
  entries: readonly OccupancyEntry[];
  day: string;
  now: Date;
};

/**
 * "Book again": the tenant's own most frequent bookings, collapsed by default, each with its state
 * on the selected day. Tapping one opens the pre-filled booking form (FR-BOOK-007).
 */
export function BookAgain({ resources, hours, entries, day, now }: Props) {
  const { t, i18n } = useTranslation(['reservations', 'booking']);
  const reservations = useMyReservationsQuery();
  if (!reservations.data) return null;

  const active = new Set(resources.map((r) => r.id));
  const shortcuts = rebookShortcuts(reservations.data, active);
  if (shortcuts.length === 0) return null;

  return (
    <details className="group rounded-xl border bg-card">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 font-semibold hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        {t('reservations:rebook.title')}
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <ul className="divide-y border-t">
        {shortcuts.map((shortcut) => {
          const resource = resources.find((r) => r.id === shortcut.resourceId);
          if (!resource) return null;
          const start = zonedDate(day, shortcut.startMinutes);
          const end = new Date(start.getTime() + shortcut.durationMinutes * 60_000);
          const state = shortcutState(resource, shortcut, { hours, entries, day, now, start, end });
          const party =
            shortcut.exclusive && resource.booking_mode !== 'exclusive'
              ? t('reservations:private')
              : t('booking:confirmation.party', { count: shortcut.partySize });
          return (
            <li
              key={`${shortcut.resourceId}|${shortcut.startMinutes}|${shortcut.durationMinutes}|${shortcut.partySize}`}
            >
              <Link
                to="/book/$resourceId"
                params={{ resourceId: resource.id }}
                search={{
                  day,
                  start: shortcut.startMinutes,
                  minutes: shortcut.durationMinutes,
                  guests: shortcut.exclusive ? 0 : shortcut.partySize - 1,
                  private: shortcut.exclusive,
                }}
                className="flex min-h-11 items-start gap-3 px-4 py-3 hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <ResourceIcon resource={resource} className="mt-0.5 size-5 shrink-0 text-primary" />
                <span className="flex min-w-0 flex-col">
                  <b>{localizedText(resource.name, i18n.language)}</b>
                  <small>
                    {t('reservations:rebook.item', {
                      time: formatTime(start, i18n.language),
                      duration: durationText(t, shortcut.durationMinutes),
                    })}
                    {' · '}
                    {party}
                  </small>
                  <small className="flex items-center gap-1 text-muted-foreground">
                    {state === 'free' ? (
                      <CircleCheck aria-hidden className="size-3.5 text-primary" />
                    ) : (
                      <CircleSlash aria-hidden className="size-3.5" />
                    )}
                    {t(`reservations:rebook.${state}`)}
                  </small>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function shortcutState(
  resource: Resource,
  shortcut: RebookShortcut,
  input: {
    hours: readonly OpeningHours[];
    entries: readonly OccupancyEntry[];
    day: string;
    now: Date;
    start: Date;
    end: Date;
  },
): 'free' | 'notFree' | 'closed' {
  const { hours, entries, day, now, start, end } = input;
  const opening = openingWindow(resource.id, hours, day);
  if (!opening || !inSeason(resource, day) || day > lastBookableDay(resource, localDay(now))) return 'closed';
  const needed = placesNeeded(resource, shortcut.exclusive, shortcut.partySize);
  const free =
    start >= pickerEarliestStart(resource, now) && fits(daySegments(resource, opening, entries), start, end, needed);
  return free ? 'free' : 'notFree';
}

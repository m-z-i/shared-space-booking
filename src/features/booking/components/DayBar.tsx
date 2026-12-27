import { useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { formatTime, formatTimeRange, minutesIntoDay, zonedDate } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import { axisTicks, barReservations, type OccupancyEntry, type Segment } from '../model';
import { STATE_CLASS, type LegendState } from './availability-style';

type Props = {
  segments: readonly Segment[];
  day: string;
  axis: { from: number; to: number };
  now?: Date | undefined;
  className?: string | undefined;
};

type Hover = { entries: OccupancyEntry[]; at: number };

/**
 * Visual summary of the day on a shared hour axis. Decorative: the card's text and the booking
 * panel carry the same information for screen readers and keyboard users (NFR-A11Y-001). With a
 * mouse, hovering a booked period shows its times and number of persons, never who booked
 * (FR-BOOK-011).
 */
export function DayBar({ segments, day, axis, now, className }: Props) {
  const { t, i18n } = useTranslation('booking');
  const [hover, setHover] = useState<Hover | null>(null);
  const span = axis.to - axis.from;
  const clamp = (minutes: number) => Math.min(Math.max(minutes - axis.from, 0), span) / span;
  const percent = (minutes: number) => `${clamp(minutes) * 100}%`;
  const nowMinutes = now ? minutesIntoDay(now, day) : null;
  const own = barReservations(segments).filter((entry) => entry.isOwn);

  const place = (from: Date, to: Date) => {
    const start = minutesIntoDay(from, day);
    const end = minutesIntoDay(to, day);
    return { left: percent(start), width: `calc(${percent(end)} - ${percent(start)})` };
  };
  // Mouse only: on touch screens a tap opens the booking panel, which lists the same details.
  const hoverProps = (entries: OccupancyEntry[], from: Date, to: Date) =>
    entries.length === 0
      ? {}
      : {
          onPointerEnter: (event: PointerEvent) => {
            if (event.pointerType !== 'mouse') return;
            const middle = (clamp(minutesIntoDay(from, day)) + clamp(minutesIntoDay(to, day))) / 2;
            setHover({ entries, at: middle });
          },
          onPointerLeave: () => setHover(null),
        };

  return (
    <div className={cn('relative col-span-full flex flex-col gap-1', className)} aria-hidden>
      <div className={cn('relative h-5 overflow-hidden rounded-md', STATE_CLASS.closed)}>
        {segments.map((segment) => (
          <i
            key={segment.start.getTime()}
            className={cn('absolute inset-y-0', STATE_CLASS[segment.state])}
            style={place(segment.start, segment.end)}
            {...hoverProps(barReservations([segment]), segment.start, segment.end)}
          />
        ))}
        {own.map((entry) => (
          <i
            key={`own-${entry.reservationId ?? entry.start.getTime()}`}
            data-own
            className={cn('absolute inset-y-0', STATE_CLASS.own)}
            style={place(entry.start, entry.end)}
            {...hoverProps([entry], entry.start, entry.end)}
          />
        ))}
        {nowMinutes !== null && nowMinutes > axis.from && nowMinutes < axis.to ? (
          <i
            className="pointer-events-none absolute inset-y-0 w-0.5 bg-foreground"
            style={{ left: percent(nowMinutes) }}
          />
        ) : null}
      </div>
      {hover ? (
        <div
          data-bar-tooltip
          className={cn(
            'pointer-events-none absolute bottom-full z-10 mb-1.5 flex flex-col rounded-md border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-popover-foreground shadow-md',
            hover.at > 0.5 && '-translate-x-full',
          )}
          style={{ left: `${hover.at * 100}%` }}
        >
          {hover.entries.map((entry) => (
            <span key={entry.reservationId ?? entry.start.getTime()} className="tabular-nums">
              {formatTimeRange(entry.start, entry.end, i18n.language)} · {t('bar.persons', { count: entry.partySize })}
            </span>
          ))}
        </div>
      ) : null}
      <HourAxis axis={axis} day={day} />
    </div>
  );
}

/** Hour labels under the bar; a midnight end reads 23:59 (BR-004). Every other label hides on phones. */
function HourAxis({ axis, day }: { axis: { from: number; to: number }; day: string }) {
  const { i18n } = useTranslation();
  const ticks = axisTicks(axis);
  const span = axis.to - axis.from;
  return (
    <div className="relative h-4 text-xs text-muted-foreground tabular-nums">
      {ticks.map((minutes, index) => {
        const last = index === ticks.length - 1;
        return (
          <span
            key={minutes}
            data-axis-tick
            className={cn(
              'absolute top-0 whitespace-nowrap',
              index > 0 && !last && '-translate-x-1/2',
              last && '-translate-x-full',
              index % 2 === 1 && !last && 'max-sm:hidden',
            )}
            style={{ left: `${((minutes - axis.from) / span) * 100}%` }}
          >
            {formatTime(zonedDate(day, Math.min(minutes, 24 * 60 - 1)), i18n.language)}
          </span>
        );
      })}
    </div>
  );
}

const LEGEND: LegendState[] = ['free', 'partial', 'full', 'cleaning', 'maintenance', 'closed', 'own'];

/** Explains the bar patterns in words. */
export function AvailabilityLegend() {
  const { t } = useTranslation('booking');
  return (
    <ul aria-label={t('legend.label')} className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
      {LEGEND.map((state) => (
        <li key={state} className="flex items-center gap-1.5">
          <i aria-hidden className={cn('h-3.5 w-5 rounded-sm', STATE_CLASS[state])} />
          {t(`legend.${state}`)}
        </li>
      ))}
    </ul>
  );
}

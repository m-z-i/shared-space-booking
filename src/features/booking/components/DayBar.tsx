import { useTranslation } from 'react-i18next';
import { minutesIntoDay } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import type { Segment, SegmentState } from '../model';
import { STATE_CLASS } from './availability-style';

type Props = {
  segments: readonly Segment[];
  day: string;
  axis: { from: number; to: number };
  now?: Date | undefined;
};

/**
 * Visual summary of the day on a shared hour axis. Decorative: the card's text and the booking
 * panel carry the same information for screen readers (NFR-A11Y-001).
 */
export function DayBar({ segments, day, axis, now }: Props) {
  const span = axis.to - axis.from;
  const percent = (minutes: number) => `${(Math.min(Math.max(minutes - axis.from, 0), span) / span) * 100}%`;
  const nowMinutes = now ? minutesIntoDay(now, day) : null;

  return (
    <div className="col-span-full flex flex-col gap-1" aria-hidden>
      <div className={cn('relative h-3.5 overflow-hidden rounded-md', STATE_CLASS.closed)}>
        {segments.map((segment) => {
          const from = minutesIntoDay(segment.start, day);
          const to = minutesIntoDay(segment.end, day);
          return (
            <i
              key={segment.start.getTime()}
              className={cn('absolute inset-y-0', STATE_CLASS[segment.state])}
              style={{ left: percent(from), width: `calc(${percent(to)} - ${percent(from)})` }}
            />
          );
        })}
        {nowMinutes !== null && nowMinutes > axis.from && nowMinutes < axis.to ? (
          <i className="absolute inset-y-0 w-0.5 bg-foreground" style={{ left: percent(nowMinutes) }} />
        ) : null}
      </div>
      <HourAxis axis={axis} />
    </div>
  );
}

function HourAxis({ axis }: { axis: { from: number; to: number } }) {
  const { i18n } = useTranslation();
  const hours: number[] = [];
  const step = axis.to - axis.from > 12 * 60 ? 4 * 60 : 2 * 60;
  for (let minutes = axis.from; minutes <= axis.to; minutes += step) hours.push(minutes / 60);
  const format = new Intl.NumberFormat(i18n.language);
  return (
    <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
      {hours.map((hour) => (
        <span key={hour}>{format.format(hour)}</span>
      ))}
    </div>
  );
}

const LEGEND: (SegmentState | 'closed')[] = ['free', 'partial', 'full', 'cleaning', 'maintenance', 'closed'];

/** Explains the bar patterns in words. */
export function AvailabilityLegend() {
  const { t } = useTranslation('booking');
  return (
    <ul aria-label={t('legend.label')} className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
      {LEGEND.map((state) => (
        <li key={state} className="flex items-center gap-1.5">
          <i aria-hidden className={cn('h-3 w-4.5 rounded-sm', STATE_CLASS[state])} />
          {t(`legend.${state}`)}
        </li>
      ))}
    </ul>
  );
}

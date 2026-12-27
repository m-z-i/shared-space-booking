import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ResourceIcon } from '@/features/resources/components/ResourceIcon';
import { localizedText, type Resource } from '@/features/resources/model';
import { cn } from '@/lib/utils';
import type { ResourceDay } from '../model';
import { DayBar } from './DayBar';
import { statusText } from './status-text';

type Props = {
  resource: Resource;
  resourceDay: ResourceDay;
  day: string;
  axis: { from: number; to: number };
  now: Date | undefined;
  selected: boolean;
};

/** One resource with its status line and day bar; opens the booking panel (FR-BOOK-001). */
export function ResourceDayCard({ resource, resourceDay, day, axis, now, selected }: Props) {
  const { t, i18n } = useTranslation('booking');
  // Out of season (BR-020): still opens the panel, but looks dimmed. The status text uses the muted
  // text colour instead of opacity, so it stays at AA contrast (NFR-A11Y-001).
  const dimmed = resourceDay.status.kind === 'outOfSeason';
  return (
    <Link
      to="/book/$resourceId"
      params={{ resourceId: resource.id }}
      search={{ day }}
      aria-current={selected ? 'true' : undefined}
      data-dimmed={dimmed || undefined}
      className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-3.5 hover:bg-secondary aria-[current=true]:bg-secondary aria-[current=true]:shadow-[inset_0_0_0_2px_var(--primary)]"
    >
      <ResourceIcon resource={resource} className={cn('size-6 text-primary', dimmed && 'opacity-60')} />
      <h3 className={cn('truncate font-semibold', dimmed && 'opacity-60')}>
        {localizedText(resource.name, i18n.language)}
      </h3>
      <span className={cn('text-right text-sm', dimmed && 'text-muted-foreground')}>
        {statusText(t, resourceDay.status, i18n.language)}
      </span>
      {resourceDay.window ? (
        <DayBar
          segments={resourceDay.segments}
          day={day}
          axis={axis}
          now={now}
          className={cn(dimmed && 'opacity-60')}
        />
      ) : null}
    </Link>
  );
}

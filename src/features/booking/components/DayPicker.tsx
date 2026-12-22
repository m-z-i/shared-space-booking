import { Link } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { addDays, formatDayParts } from '@/lib/datetime';

type Props = {
  today: string;
  selected: string;
  lastDay: string;
  /** Keep the open booking panel when the day changes. */
  resourceId?: string | undefined;
};

/** Horizontally scrolling days from today to the end of the longest advance window (FR-BOOK-001, BR-005). */
export function DayPicker({ today, selected, lastDay, resourceId }: Props) {
  const { t, i18n } = useTranslation('booking');
  const list = useRef<HTMLUListElement>(null);
  const days: string[] = [];
  for (let day = today; day <= lastDay; day = addDays(day, 1)) days.push(day);

  useEffect(() => {
    list.current?.querySelector('[aria-current="date"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [selected]);

  const scroll = (direction: 1 | -1) => list.current?.scrollBy({ left: direction * 320, behavior: 'smooth' });
  const itemClass =
    'flex min-h-14 min-w-12 flex-col items-center justify-center rounded-xl border bg-card px-2 text-xs text-muted-foreground aria-[current=date]:border-2 aria-[current=date]:border-primary aria-[current=date]:bg-secondary aria-[current=date]:font-semibold aria-[current=date]:text-foreground';

  return (
    <div className="flex items-center gap-2">
      <Button
        variant="ghost"
        size="icon"
        className="max-lg:hidden"
        aria-label={t('days.earlier')}
        onClick={() => scroll(-1)}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <nav aria-label={t('days.label')} className="min-w-0 flex-1">
        <ul ref={list} className="flex snap-x gap-2 overflow-x-auto pb-2">
          {days.map((day, index) => {
            const parts = formatDayParts(day, i18n.language);
            const current = day === selected ? 'date' : undefined;
            const content = (
              <>
                <span className="sr-only">{parts.month} </span>
                <span>{index === 0 ? t('days.today') : parts.weekday}</span>
                <b className="text-base text-foreground">{parts.date}</b>
              </>
            );
            return (
              <li key={day} className="snap-start">
                {resourceId ? (
                  <Link
                    to="/book/$resourceId"
                    params={{ resourceId }}
                    search={{ day }}
                    aria-current={current}
                    className={itemClass}
                  >
                    {content}
                  </Link>
                ) : (
                  <Link to="/" search={{ day }} aria-current={current} className={itemClass}>
                    {content}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <Button
        variant="ghost"
        size="icon"
        className="max-lg:hidden"
        aria-label={t('days.later')}
        onClick={() => scroll(1)}
      >
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}

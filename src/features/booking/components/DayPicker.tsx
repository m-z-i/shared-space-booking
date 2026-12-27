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
    // Centre the selected day by scrolling the list only; scrollIntoView would also move the page.
    const ul = list.current;
    const item = ul?.querySelector<HTMLElement>('[data-selected="true"]');
    if (ul && item) ul.scrollLeft = item.offsetLeft - (ul.clientWidth - item.offsetWidth) / 2;
  }, [selected]);

  const scroll = (direction: 1 | -1) => list.current?.scrollBy({ left: direction * 320, behavior: 'smooth' });
  const itemClass =
    'flex min-h-14 min-w-12 flex-col items-center justify-center rounded-xl border bg-card px-2 text-xs text-muted-foreground data-[selected=true]:border-2 data-[selected=true]:border-primary data-[selected=true]:bg-secondary data-[selected=true]:font-semibold data-[selected=true]:text-foreground';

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
        {/* `relative` keeps the absolutely positioned sr-only month labels inside the scroller; without
            it they stretched the whole page sideways (phones and desktop). */}
        <ul ref={list} className="relative flex snap-x gap-2 overflow-x-auto pb-2">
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
                    data-selected={current ? true : undefined}
                    className={itemClass}
                  >
                    {content}
                  </Link>
                ) : (
                  <Link
                    to="/"
                    search={{ day }}
                    aria-current={current}
                    data-selected={current ? true : undefined}
                    className={itemClass}
                  >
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

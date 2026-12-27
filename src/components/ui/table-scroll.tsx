import { cn } from '@/lib/utils';

/**
 * Box around a wide table: the table scrolls sideways inside it, the page does not (NFR-RESP-001).
 * `relative` keeps the table's absolutely positioned `sr-only` texts (caption, hidden headers) inside
 * the box; without it they are placed relative to the page and widen it on phones.
 */
export function TableScroll({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('relative overflow-x-auto rounded-xl border bg-card', className)} {...props} />;
}

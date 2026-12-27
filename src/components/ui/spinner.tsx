import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

type Size = 'sm' | 'lg';

/**
 * Decorative ring: a thin teal arc that turns. With reduced motion it does not turn but pulses
 * gently (NFR-A11Y-002). Pair it with text for screen readers, or use `Spinner`.
 */
export function SpinnerMark({ size = 'sm', className }: { size?: Size; className?: string }) {
  return (
    <span
      data-spinner
      aria-hidden="true"
      className={cn(
        'inline-block shrink-0 rounded-full border-primary/20 border-t-primary motion-safe:animate-spin motion-reduce:animate-pulse',
        size === 'lg' ? 'size-8 border-[3px]' : 'size-5 border-2',
        className,
      )}
    />
  );
}

/** Loading state of a page (`lg`) or a card or dialog (`sm`), announced as "Loading…". */
export function Spinner({ size = 'lg', className }: { size?: Size; className?: string }) {
  const { t } = useTranslation('common');
  return (
    <div role="status" className={cn('flex items-center justify-center', size === 'lg' ? 'py-12' : 'py-4', className)}>
      <SpinnerMark size={size} />
      <span className="sr-only">{t('states.loading')}</span>
    </div>
  );
}

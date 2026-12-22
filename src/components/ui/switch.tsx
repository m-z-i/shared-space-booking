import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

type Props = Omit<ComponentProps<'input'>, 'type' | 'role'>;

/**
 * On/off switch: a native checkbox with `role="switch"`, so keyboard, forms and screen readers work
 * as usual. Wrap it in a label row of at least 44 px for the touch target (NFR-A11Y-002).
 */
export function Switch({ className, ...props }: Props) {
  return (
    <input
      type="checkbox"
      role="switch"
      className={cn(
        'relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-input transition-colors outline-none',
        'before:absolute before:top-1 before:left-1 before:size-5 before:rounded-full before:bg-card before:shadow-sm before:transition-transform',
        'checked:bg-primary checked:before:translate-x-5 motion-reduce:transition-none motion-reduce:before:transition-none',
        'focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

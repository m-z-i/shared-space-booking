import type * as React from 'react';
import { cn } from '@/lib/utils';

function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return (
    // eslint-disable-next-line jsx-a11y/label-has-associated-control -- generic primitive; callers pass htmlFor
    <label data-slot="label" className={cn('text-sm leading-none font-medium select-none', className)} {...props} />
  );
}

export { Label };

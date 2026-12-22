import { CircleAlert } from 'lucide-react';

type Props = { children: string };

/** Error message announced to screen readers; icon + text + colour (NFR-A11Y-001). */
export function FormAlert({ children }: Props) {
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}

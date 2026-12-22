import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { Label } from './label';

type Props = ComponentProps<'select'> & {
  label: string;
  /** Translated validation message. */
  error?: string | undefined;
  hint?: string | undefined;
};

/** Labelled native select (best on phones), wired like TextField (NFR-A11Y-001). */
export function SelectField({ label, error, hint, id, className, children, ...props }: Props) {
  const generated = useId();
  const selectId = id ?? generated;
  const hintId = `${selectId}-hint`;
  const errorId = `${selectId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={selectId}>{label}</Label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'h-11 w-full min-w-0 rounded-md border border-input bg-card px-2 text-base shadow-sm outline-none',
          'focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

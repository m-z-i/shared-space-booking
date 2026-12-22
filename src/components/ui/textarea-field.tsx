import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { Label } from './label';

type Props = ComponentProps<'textarea'> & {
  label: string;
  /** Translated validation message. */
  error?: string | undefined;
  hint?: string | undefined;
};

/** Labelled multi-line text input, wired like TextField (NFR-A11Y-001). */
export function TextareaField({ label, error, hint, id, className, ...props }: Props) {
  const generated = useId();
  const fieldId = id ?? generated;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={fieldId}>{label}</Label>
      <textarea
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'min-h-24 w-full min-w-0 rounded-md border border-input bg-card px-3 py-2 text-base shadow-sm outline-none',
          'focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive',
          className,
        )}
        {...props}
      />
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

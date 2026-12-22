import { useId, type ComponentProps } from 'react';
import { Input } from './input';
import { Label } from './label';

type Props = ComponentProps<typeof Input> & {
  label: string;
  /** Translated validation message. */
  error?: string | undefined;
  hint?: string | undefined;
};

/** Labelled input with hint and error wired up for screen readers (NFR-A11Y-001). */
export function TextField({ label, error, hint, id, ...props }: Props) {
  const generated = useId();
  const inputId = id ?? generated;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={inputId}>{label}</Label>
      <Input id={inputId} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...props} />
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

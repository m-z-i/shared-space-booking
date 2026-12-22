import { useId, type ComponentProps } from 'react';
import { Switch } from './switch';

type Props = Omit<ComponentProps<typeof Switch>, 'onChange' | 'checked' | 'id'> & {
  label: string;
  hint?: string | undefined;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

/** One on/off setting per row; the whole row is the touch target (NFR-A11Y-002). */
export function SwitchRow({ label, hint, checked, onCheckedChange, ...props }: Props) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span className="flex flex-col">
        {label}
        {hint ? (
          <small id={`${id}-hint`} className="text-muted-foreground">
            {hint}
          </small>
        ) : null}
      </span>
      <Switch
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        checked={checked}
        onChange={(event) => onCheckedChange(event.target.checked)}
        {...props}
      />
    </label>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { SelectField } from '@/components/ui/select-field';
import { SwitchRow } from '@/components/ui/switch-row';
import { TextField } from '@/components/ui/text-field';
import { TextareaField } from '@/components/ui/textarea-field';
import { rpcErrorKey } from '@/lib/rpc-errors';
import {
  createResident,
  deactivateResident,
  DuplicateEmailError,
  updateResident,
  useOpenReservationCount,
  useResidentMutation,
} from '../api';
import { isLastActiveAdmin, transferTargets, type Resident } from '../model';
import { residentSchema, type ResidentOutput, type ResidentValues } from '../schemas';

type Props = {
  /** null = new resident. */
  resident: Resident | null;
  residents: readonly Resident[];
  /** Pre-filled e-mail of a new entry, e.g. an account not on the whitelist (FR-WL-008). */
  initialEmail?: string | undefined;
  onClose: () => void;
};

type Save = { values: ResidentOutput; transferTo: string | null };

/** Add or edit a whitelist entry; deactivation cancels or transfers reservations (FR-WL-001, FR-WL-006). */
export function ResidentDialog({ resident, residents, initialEmail, onClose }: Props) {
  const { t } = useTranslation(['admin', 'errors']);
  const isNew = resident === null;
  const lastAdmin = resident !== null && isLastActiveAdmin(residents, resident.email);
  const [choice, setChoice] = useState<'cancel' | 'transfer'>('cancel');
  const [target, setTarget] = useState('');
  const [missingTarget, setMissingTarget] = useState(false);
  const choiceName = useId();

  const form = useForm<ResidentValues, unknown, ResidentOutput>({
    resolver: zodResolver(residentSchema),
    defaultValues: {
      email: resident?.email ?? initialEmail ?? '',
      role: resident?.role ?? 'tenant',
      apartmentCode: resident?.apartmentCode ?? '',
      label: resident?.label ?? '',
      note: resident?.note ?? '',
      active: resident?.active ?? true,
    },
  });
  const { errors } = form.formState;
  const [role, active] = useWatch({ control: form.control, name: ['role', 'active'] });
  const deactivating = resident !== null && resident.active && !active;
  const openCount = useOpenReservationCount(deactivating ? resident.userId : null);
  const count = deactivating && resident.userId ? (openCount.data ?? 0) : 0;
  const targets = resident ? transferTargets(residents, resident.email) : [];

  const save = useResidentMutation(async ({ values, transferTo }: Save) => {
    if (resident === null) {
      await createResident(values);
      return;
    }
    await updateResident(resident.email, values, !resident.active && values.active);
    if (deactivating) await deactivateResident(resident.email, transferTo);
  });

  const submit = form.handleSubmit((values) => {
    const transfer = deactivating && count > 0 && choice === 'transfer';
    if (transfer && !target) {
      setMissingTarget(true);
      return;
    }
    save.mutate({ values, transferTo: transfer ? target : null }, { onSuccess: onClose });
  });

  const fieldError = (message: string | undefined) =>
    message ? t(`admin:${message as 'residents.validation.email'}`) : undefined;
  const saveError =
    save.error instanceof DuplicateEmailError
      ? t('errors:duplicateEmail')
      : save.error
        ? t(rpcErrorKey(save.error))
        : null;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>{isNew ? t('admin:residents.new') : t('admin:residents.edit')}</DialogTitle>
        <DialogDescription>{t('admin:residents.dialogInfo')}</DialogDescription>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          {isNew ? (
            <TextField
              label={t('admin:residents.email')}
              type="email"
              autoComplete="off"
              error={fieldError(errors.email?.message)}
              {...form.register('email')}
            />
          ) : (
            <p className="font-medium break-all">
              {resident.email}
              {resident.fullName ? (
                <span className="block text-sm text-muted-foreground">{resident.fullName}</span>
              ) : null}
            </p>
          )}
          <SelectField label={t('admin:residents.role')} disabled={lastAdmin} {...form.register('role')}>
            <option value="tenant">{t('admin:residents.roles.tenant')}</option>
            <option value="admin">{t('admin:residents.roles.admin')}</option>
          </SelectField>
          <TextField
            label={role === 'admin' ? t('admin:residents.apartmentCodeOptional') : t('admin:residents.apartmentCode')}
            hint={t('admin:residents.apartmentCodeHint')}
            autoCapitalize="characters"
            autoComplete="off"
            error={fieldError(errors.apartmentCode?.message)}
            {...form.register('apartmentCode')}
          />
          <TextField
            label={t('admin:residents.label')}
            hint={t('admin:residents.labelHint')}
            error={fieldError(errors.label?.message)}
            {...form.register('label')}
          />
          <TextareaField
            label={t('admin:residents.note')}
            rows={2}
            error={fieldError(errors.note?.message)}
            {...form.register('note')}
          />
          <SwitchRow
            label={t('admin:residents.active')}
            hint={t('admin:residents.activeHint')}
            checked={active}
            disabled={lastAdmin}
            onCheckedChange={(value) => form.setValue('active', value, { shouldDirty: true })}
          />
          {lastAdmin ? <p className="text-sm text-muted-foreground">{t('admin:residents.lastAdmin')}</p> : null}

          {deactivating && count > 0 ? (
            <fieldset className="flex flex-col gap-2 rounded-md border p-3">
              <legend className="px-1 font-medium">{t('admin:residents.transfer.question', { count })}</legend>
              {(['cancel', 'transfer'] as const).map((value) => (
                <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input
                    type="radio"
                    name={choiceName}
                    className="size-5 accent-primary"
                    checked={choice === value}
                    onChange={() => setChoice(value)}
                  />
                  {t(`admin:residents.transfer.${value}`)}
                </label>
              ))}
              {choice === 'transfer' ? (
                <SelectField
                  label={t('admin:residents.transfer.target')}
                  hint={t('admin:residents.transfer.targetHint')}
                  value={target}
                  error={missingTarget && !target ? t('admin:residents.transfer.chooseTarget') : undefined}
                  onChange={(event) => setTarget(event.target.value)}
                >
                  <option value="">{t('admin:residents.transfer.choose')}</option>
                  {targets.map((r) => (
                    <option key={r.email} value={r.userId ?? ''}>
                      {[r.apartmentCode, r.fullName ?? r.email].filter(Boolean).join(' – ')}
                    </option>
                  ))}
                </SelectField>
              ) : (
                <p className="text-sm text-muted-foreground">{t('admin:residents.transfer.cancelHint')}</p>
              )}
            </fieldset>
          ) : null}

          {saveError ? <FormAlert>{saveError}</FormAlert> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t('admin:actions.cancel')}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={save.isPending || openCount.isFetching}>
              {t('admin:actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

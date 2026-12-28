import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { Spinner } from '@/components/ui/spinner';
import { SwitchRow } from '@/components/ui/switch-row';
import { TextField } from '@/components/ui/text-field';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { usePurgePreviewQuery, useSettingsQuery, useUpdateSettingsMutation, type AdminSettings } from '../api';
import { SETTINGS_LIMITS, settingsSchema, type SettingsOutput, type SettingsValues } from '../schemas';
import { AuditLog } from './AuditLog';

/** Global booking limits, sign-in options (whitelist, e-mail + password) and e-mail budget, then the audit log (FR-ADM-003/004). */
export function SettingsPage() {
  const { t } = useTranslation(['admin', 'common']);
  const settings = useSettingsQuery();

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('admin:settings.title')}</h1>
      {settings.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
      {settings.data ? <SettingsForm settings={settings.data} /> : null}
      <AuditLog />
    </>
  );
}

const toValues = (s: AdminSettings): SettingsValues => ({
  max_future_bookings: String(s.max_future_bookings),
  max_per_resource_per_day: String(s.max_per_resource_per_day),
  waitlist_offer_minutes: String(s.waitlist_offer_minutes),
  email_daily_budget: String(s.email_daily_budget),
  email_password_enabled: s.email_password_enabled,
  whitelist_enabled: s.whitelist_enabled,
  timezone: s.timezone,
});

/** IANA zones the browser knows, with the stored one kept even if it is missing from the list. */
function timezoneOptions(current: string): string[] {
  const zones = Intl.supportedValuesOf('timeZone');
  return zones.includes(current) ? zones : [current, ...zones];
}

function SettingsForm({ settings }: { settings: AdminSettings }) {
  const { t } = useTranslation(['admin', 'errors']);
  const [saved, setSaved] = useState(false);
  /** Values waiting for the admin to confirm the purge of switching the whitelist on (FR-WL-007). */
  const [confirming, setConfirming] = useState<SettingsOutput | null>(null);
  const update = useUpdateSettingsMutation();
  const form = useForm<SettingsValues, unknown, SettingsOutput>({
    resolver: zodResolver(settingsSchema),
    defaultValues: toValues(settings),
  });
  const { errors, isDirty } = form.formState;
  const [emailPassword, whitelist] = useWatch({
    control: form.control,
    name: ['email_password_enabled', 'whitelist_enabled'],
  });

  const numberField = (name: keyof typeof SETTINGS_LIMITS) => {
    const [min, max] = SETTINGS_LIMITS[name];
    return {
      inputMode: 'numeric' as const,
      autoComplete: 'off',
      label: t(`admin:settings.fields.${name}`),
      error: errors[name] ? t('admin:settings.validation.range', { min, max }) : undefined,
      ...form.register(name),
    };
  };

  const save = (values: SettingsOutput) => {
    setSaved(false);
    update.mutate(values, {
      onSuccess: () => {
        form.reset(toValues({ ...settings, ...values }));
        setSaved(true);
      },
    });
  };

  const submit = form.handleSubmit((values) => {
    if (values.whitelist_enabled && !settings.whitelist_enabled) setConfirming(values);
    else save(values);
  });

  return (
    <Card>
      <form noValidate className="flex flex-col gap-8" onSubmit={(event) => void submit(event)}>
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 text-lg font-semibold">{t('admin:settings.limits')}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField {...numberField('max_future_bookings')} />
            <TextField {...numberField('max_per_resource_per_day')} />
            <TextField {...numberField('waitlist_offer_minutes')} />
          </div>
          <p className="text-sm text-muted-foreground">
            {t('admin:settings.perResource')}{' '}
            <Link to="/admin/resources" className="font-medium text-primary underline-offset-4 hover:underline">
              {t('admin:nav.resources')}
            </Link>
          </p>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-lg font-semibold">{t('admin:settings.signIn')}</legend>
          <SwitchRow
            label={t('admin:settings.fields.whitelist_enabled')}
            hint={t('admin:settings.whitelistHint')}
            checked={whitelist}
            onCheckedChange={(value) => form.setValue('whitelist_enabled', value, { shouldDirty: true })}
          />
          <SwitchRow
            label={t('admin:settings.fields.email_password_enabled')}
            hint={t('admin:settings.emailPasswordHint')}
            checked={emailPassword}
            onCheckedChange={(value) => form.setValue('email_password_enabled', value, { shouldDirty: true })}
          />
          <p className="text-sm text-muted-foreground">{t('admin:settings.emailPasswordWarning')}</p>
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 text-lg font-semibold">{t('admin:settings.system')}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField {...numberField('email_daily_budget')} hint={t('admin:settings.emailBudgetHint')} />
            <SelectField
              label={t('admin:settings.timezone')}
              hint={t('admin:settings.timezoneHint')}
              error={errors.timezone ? t('admin:settings.validation.timezone') : undefined}
              {...form.register('timezone')}
            >
              {timezoneOptions(settings.timezone).map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </SelectField>
          </div>
        </fieldset>

        {update.isError ? <FormAlert>{t(rpcErrorKey(update.error))}</FormAlert> : null}
        <p role="status" className="text-sm empty:hidden">
          {saved && !isDirty ? t('admin:settings.saved') : ''}
        </p>
        <Button type="submit" size="lg" className="self-start" disabled={update.isPending || !isDirty}>
          {t('admin:actions.save')}
        </Button>
      </form>
      {confirming ? (
        <PurgeDialog
          onConfirm={() => {
            save(confirming);
            setConfirming(null);
          }}
          onClose={() => setConfirming(null)}
        />
      ) : null}
    </Card>
  );
}

/** Switching the whitelist on deletes accounts: show what is lost before saving (FR-WL-007, BR-026). */
function PurgeDialog({ onConfirm, onClose }: { onConfirm: () => void; onClose: () => void }) {
  const { t } = useTranslation(['admin', 'common']);
  const preview = usePurgePreviewQuery(true);
  const counts = preview.data;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('admin:settings.whitelistPurge.title')}</DialogTitle>
        <DialogDescription>{t('admin:settings.whitelistPurge.info')}</DialogDescription>
        {preview.isPending ? <Spinner /> : null}
        {preview.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
        {counts ? (
          <p className="font-medium">
            {counts.accounts === 0
              ? t('admin:settings.whitelistPurge.none')
              : [
                  t('admin:settings.whitelistPurge.accounts', { count: counts.accounts }),
                  counts.reservations > 0
                    ? t('admin:settings.whitelistPurge.reservations', { count: counts.reservations })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' ')}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              {t('admin:actions.cancel')}
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant={counts && counts.accounts > 0 ? 'destructive' : 'default'}
            disabled={!counts}
            onClick={onConfirm}
          >
            {t('admin:settings.whitelistPurge.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/ui/select-field';
import { SwitchRow } from '@/components/ui/switch-row';
import { TextField } from '@/components/ui/text-field';
import { TextareaField } from '@/components/ui/textarea-field';
import { localizedText } from '@/features/resources/model';
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES } from '@/i18n';
import { formatMonth, formatWeekday } from '@/lib/datetime';
import { rpcErrorKey } from '@/lib/rpc-errors';
import {
  cancelReservations,
  saveResource,
  useResourceAdminMutation,
  useResourceDetailQuery,
  type ResourceDetail,
} from '../api';
import { daysInMonth, formFromResource, newResourceForm, WEEKDAYS, type ResourceFormValues } from '../model';
import { resourceSchema } from '../schemas';
import { CleaningSection, MaintenanceSection } from './ResourceWindows';

/** Create or edit a resource with its rules, hours, season, cleaning and maintenance (FR-RES-001…006). */
export function ResourceEditorPage() {
  const { t } = useTranslation(['admin', 'common']);
  const { resourceId } = useParams({ from: '/app/admin/resources/$resourceId' });
  const isNew = resourceId === 'new';
  const detail = useResourceDetailQuery(isNew ? null : resourceId);

  return (
    <>
      <Link
        to="/admin/resources"
        className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t('admin:resources.back')}
      </Link>
      {isNew ? <ResourceForm key="new" detail={null} /> : null}
      {detail.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
      {!isNew && detail.isPending ? <p className="text-muted-foreground">{t('common:states.loading')}</p> : null}
      {detail.data ? (
        <>
          <ResourceForm key={resourceId} detail={detail.data} />
          <CleaningSection resourceId={resourceId} windows={detail.data.cleaning} upcoming={detail.data.upcoming} />
          <MaintenanceSection
            resourceId={resourceId}
            windows={detail.data.maintenance}
            upcoming={detail.data.upcoming}
          />
        </>
      ) : null}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 text-lg font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

type Save = { values: ResourceFormValues; cancelIds: string[] };

function ResourceForm({ detail }: { detail: ResourceDetail | null }) {
  const { t, i18n } = useTranslation(['admin', 'booking', 'errors']);
  const navigate = useNavigate();
  const id = detail?.resource.id ?? null;
  const [pending, setPending] = useState<ResourceFormValues | null>(null);
  const [saved, setSaved] = useState(false);
  const form = useForm<ResourceFormValues>({
    resolver: zodResolver(resourceSchema) as unknown as Resolver<ResourceFormValues>,
    defaultValues: detail ? formFromResource(detail.resource, detail.hours) : newResourceForm(),
  });
  const { errors, isDirty } = form.formState;
  const [bookingMode, sameHours, seasonOn, active, hours, seasonStart, seasonEnd] = useWatch({
    control: form.control,
    name: ['bookingMode', 'sameHours', 'seasonOn', 'active', 'hours', 'seasonStart', 'seasonEnd'],
  });
  const upcoming = detail?.upcoming ?? [];

  const save = useResourceAdminMutation(async ({ values, cancelIds }: Save) => {
    const savedId = await saveResource(id, values);
    await cancelReservations(cancelIds, 'resource_deactivated');
    return savedId;
  });

  const run = (values: ResourceFormValues, cancelIds: string[]) => {
    setPending(null);
    setSaved(false);
    save.mutate(
      { values, cancelIds },
      {
        onSuccess: (savedId) => {
          if (id === null) {
            void navigate({ to: '/admin/resources/$resourceId', params: { resourceId: savedId }, replace: true });
            return;
          }
          form.reset(values);
          setSaved(true);
        },
      },
    );
  };

  const submit = form.handleSubmit((values) => {
    // FR-RES-002: deactivating asks what happens to existing reservations.
    if (detail?.resource.active && !values.active && upcoming.length > 0) setPending(values);
    else run(values, []);
  });

  const fieldError = (message: string | undefined) =>
    message ? t(`admin:${message as 'resources.validation.key'}`) : undefined;
  const saveError = save.error
    ? (save.error as { code?: string }).code === '23505'
      ? t('admin:resources.validation.keyTaken')
      : t(rpcErrorKey(save.error))
    : null;
  const title = detail ? localizedText(detail.resource.name, i18n.language) : t('admin:resources.new');
  const numberField = { inputMode: 'numeric', autoComplete: 'off' } as const;

  return (
    <Card>
      <form noValidate className="flex flex-col gap-8" onSubmit={(event) => void submit(event)}>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>

        <Section title={t('admin:resources.sections.basics')}>
          {id === null ? (
            <TextField
              label={t('admin:resources.key')}
              hint={t('admin:resources.keyHint')}
              autoComplete="off"
              error={fieldError(errors.key?.message)}
              {...form.register('key')}
            />
          ) : null}
          <SelectField label={t('admin:resources.category')} {...form.register('category')}>
            {(['fitness', 'space', 'outdoor'] as const).map((c) => (
              <option key={c} value={c}>
                {t(`booking:category.${c}`)}
              </option>
            ))}
          </SelectField>
          <TextField
            label={t('admin:resources.nameHu')}
            error={fieldError(errors.names?.hu?.message)}
            {...form.register('names.hu')}
          />
          <details className="rounded-md border p-3">
            <summary className="flex min-h-11 cursor-pointer items-center font-medium">
              {t('admin:resources.otherLanguages')}
            </summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {SUPPORTED_LANGUAGES.filter((lng) => lng !== 'hu').map((lng) => (
                <TextField
                  key={lng}
                  lang={lng}
                  label={t('admin:resources.nameIn', { language: LANGUAGE_NAMES[lng] })}
                  error={fieldError(errors.names?.[lng]?.message)}
                  {...form.register(`names.${lng}`)}
                />
              ))}
              {SUPPORTED_LANGUAGES.map((lng) => (
                <TextareaField
                  key={lng}
                  lang={lng}
                  rows={2}
                  label={t('admin:resources.descriptionIn', { language: LANGUAGE_NAMES[lng] })}
                  error={fieldError(errors.descriptions?.[lng]?.message)}
                  {...form.register(`descriptions.${lng}`)}
                />
              ))}
            </div>
          </details>
          <SelectField label={t('admin:resources.bookingMode')} {...form.register('bookingMode')}>
            <option value="exclusive">{t('admin:resources.modes.exclusive')}</option>
            <option value="shared">{t('admin:resources.modes.shared')}</option>
            <option value="exclusive_or_shared">{t('admin:resources.modes.exclusiveOrShared')}</option>
          </SelectField>
          {bookingMode === 'exclusive' ? null : (
            <TextField
              label={t('admin:resources.capacity')}
              hint={
                bookingMode === 'shared'
                  ? t('admin:resources.capacityHintShared')
                  : t('admin:resources.capacityHintBoth')
              }
              error={fieldError(errors.capacity?.message)}
              {...numberField}
              {...form.register('capacity')}
            />
          )}
          <SwitchRow
            label={t('admin:resources.active')}
            hint={t('admin:resources.activeHint')}
            checked={active}
            onCheckedChange={(value) => form.setValue('active', value, { shouldDirty: true })}
          />
        </Section>

        <Section title={t('admin:resources.sections.rules')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t('admin:resources.minMinutes')}
              error={fieldError(errors.minMinutes?.message)}
              {...numberField}
              {...form.register('minMinutes')}
            />
            <TextField
              label={t('admin:resources.maxMinutes')}
              error={fieldError(errors.maxMinutes?.message)}
              {...numberField}
              {...form.register('maxMinutes')}
            />
            <TextField
              label={t('admin:resources.advanceDays')}
              error={fieldError(errors.advanceDays?.message)}
              {...numberField}
              {...form.register('advanceDays')}
            />
            <TextField
              label={t('admin:resources.leadMinutes')}
              hint={t('admin:resources.leadHint')}
              error={fieldError(errors.leadMinutes?.message)}
              {...numberField}
              {...form.register('leadMinutes')}
            />
          </div>
        </Section>

        <Section title={t('admin:resources.sections.hours')}>
          <SwitchRow
            label={t('admin:resources.sameHours')}
            checked={sameHours}
            onCheckedChange={(value) => form.setValue('sameHours', value, { shouldDirty: true })}
          />
          <p className="text-sm text-muted-foreground">{t('admin:resources.midnightHint')}</p>
          {(sameHours ? [0] : WEEKDAYS.map((d) => d - 1)).map((index) => {
            const dayName = sameHours ? t('admin:resources.everyDay') : formatWeekday(index + 1, i18n.language);
            const day = hours[index];
            return (
              <div key={index} className="flex flex-col gap-2 border-b pb-3 last:border-0">
                {sameHours ? null : (
                  <SwitchRow
                    label={dayName}
                    hint={day?.open ? undefined : t('admin:resources.closed')}
                    checked={day?.open ?? false}
                    onCheckedChange={(value) => form.setValue(`hours.${index}.open`, value, { shouldDirty: true })}
                  />
                )}
                {day?.open || sameHours ? (
                  <div className="grid grid-cols-2 gap-3">
                    <TimeInput
                      label={t('admin:resources.opens', { day: dayName })}
                      visibleLabel={t('admin:resources.opensShort')}
                      {...form.register(`hours.${index}.opens`)}
                    />
                    <TimeInput
                      label={t('admin:resources.closes', { day: dayName })}
                      visibleLabel={t('admin:resources.closesShort')}
                      error={fieldError(errors.hours?.[index]?.closes?.message)}
                      {...form.register(`hours.${index}.closes`)}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </Section>

        <Section title={t('admin:resources.sections.season')}>
          <SwitchRow
            label={t('admin:resources.seasonOn')}
            hint={t('admin:resources.seasonHint')}
            checked={seasonOn}
            onCheckedChange={(value) => form.setValue('seasonOn', value, { shouldDirty: true })}
          />
          {seasonOn
            ? (['seasonStart', 'seasonEnd'] as const).map((field) => {
                const value = field === 'seasonStart' ? seasonStart : seasonEnd;
                return (
                  <div key={field} className="grid grid-cols-2 gap-3">
                    <SelectField
                      label={t(`admin:resources.${field}Month`)}
                      value={value.month}
                      onChange={(event) =>
                        form.setValue(
                          field,
                          {
                            month: Number(event.target.value),
                            day: Math.min(value.day, daysInMonth(Number(event.target.value))),
                          },
                          { shouldDirty: true },
                        )
                      }
                    >
                      {Array.from({ length: 12 }, (_, i) => (
                        <option key={i} value={i + 1}>
                          {formatMonth(i + 1, i18n.language)}
                        </option>
                      ))}
                    </SelectField>
                    <SelectField
                      label={t(`admin:resources.${field}Day`)}
                      value={value.day}
                      onChange={(event) =>
                        form.setValue(field, { ...value, day: Number(event.target.value) }, { shouldDirty: true })
                      }
                    >
                      {Array.from({ length: daysInMonth(value.month) }, (_, i) => (
                        <option key={i} value={i + 1}>
                          {i + 1}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                );
              })
            : null}
        </Section>

        {saveError ? <FormAlert>{saveError}</FormAlert> : null}
        <p role="status" className="text-sm empty:hidden">
          {saved && !isDirty ? t('admin:resources.saved') : ''}
        </p>
        <Button type="submit" size="lg" className="self-start" disabled={save.isPending || (id !== null && !isDirty)}>
          {t('admin:actions.save')}
        </Button>
      </form>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogTitle>{t('admin:resources.deactivate.title')}</DialogTitle>
          <DialogDescription>{t('admin:resources.deactivate.info', { count: upcoming.length })}</DialogDescription>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPending(null)}>
              {t('admin:actions.cancel')}
            </Button>
            <Button type="button" variant="outline" onClick={() => pending && run(pending, [])}>
              {t('admin:resources.deactivate.keep')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() =>
                pending &&
                run(
                  pending,
                  upcoming.map((r) => r.id),
                )
              }
            >
              {t('admin:resources.deactivate.cancelAll')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

type TimeInputProps = ComponentProps<'input'> & { label: string; visibleLabel: string; error?: string | undefined };

/** Time of day in 5-minute steps; the accessible name includes the weekday. */
function TimeInput({ label, visibleLabel, error, ...props }: TimeInputProps) {
  const inputId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={inputId}>
        <span aria-hidden>{visibleLabel}</span>
        <span className="sr-only">{label}</span>
      </Label>
      <Input id={inputId} type="time" step={300} aria-invalid={error ? true : undefined} {...props} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

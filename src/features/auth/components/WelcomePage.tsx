import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { SetupNotice } from '@/app/layout/SetupNotice';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormAlert } from '@/components/ui/form-alert';
import { TextField } from '@/components/ui/text-field';
import { isSupportedLanguage } from '@/i18n';
import { authKeys, completeWelcome } from '../api';
import { welcomeSchema, type WelcomeValues } from '../schemas';

/** First sign-in: the name is required before the app can be used (FR-PROF-001). */
export function WelcomePage() {
  const { t, i18n } = useTranslation('auth');
  const { account } = useRouteContext({ from: '/public/welcome' });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const form = useForm({
    resolver: zodResolver(welcomeSchema),
    defaultValues: { fullName: account?.fullName ?? '', phone: account?.phone ?? '' },
  });
  const save = useMutation({
    mutationFn: (values: WelcomeValues) =>
      completeWelcome(
        account?.id ?? '',
        values,
        isSupportedLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : 'hu',
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authKeys.account() });
      await navigate({ to: '/' });
    },
  });
  const { errors } = form.formState;

  if (!account) return <SetupNotice />;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight">{t('welcome.title')}</h1>
        <p className="text-muted-foreground">{t('welcome.subtitle')}</p>
      </header>
      <Card>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => void form.handleSubmit((values) => save.mutate(values))(event)}
        >
          <TextField
            label={t('welcome.fullName')}
            autoComplete="name"
            maxLength={80}
            error={errors.fullName?.message && t(errors.fullName.message as 'validation.fullName')}
            {...form.register('fullName')}
          />
          <TextField
            label={t('welcome.phone')}
            type="tel"
            autoComplete="tel"
            hint={t('welcome.note')}
            error={errors.phone?.message && t(errors.phone.message as 'validation.phone')}
            {...form.register('phone')}
          />
          {save.isError ? <FormAlert>{t('errors.failed')}</FormAlert> : null}
          <Button type="submit" size="lg" disabled={save.isPending}>
            {t('welcome.submit')}
          </Button>
        </form>
      </Card>
    </div>
  );
}

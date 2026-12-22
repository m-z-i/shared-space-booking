import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormAlert } from '@/components/ui/form-alert';
import { TextField } from '@/components/ui/text-field';
import { signInWithPassword, signInWithProvider, useEmailPasswordEnabled } from '../api';
import { OAUTH_PROVIDERS } from '../model';
import { signInSchema } from '../schemas';
import { ProviderIcon } from './ProviderIcon';

/** Sign-in: providers always (FR-AUTH-001), e-mail + password when switched on (FR-AUTH-007). */
export function LoginPage() {
  const { t } = useTranslation(['auth', 'common']);
  const { reason } = useSearch({ from: '/public/login' });
  const oauth = useMutation({ mutationFn: signInWithProvider });
  const emailPasswordEnabled = useEmailPasswordEnabled();

  if (reason === 'not_resident') return <NotResident />;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <header className="flex flex-col gap-2 text-center">
        <h1 className="text-3xl font-bold tracking-tight">{t('auth:title')}</h1>
        <p className="text-muted-foreground">{t('auth:subtitle')}</p>
      </header>

      {reason ? <FormAlert>{t(`auth:reasons.${reason}`)}</FormAlert> : null}

      <Card>
        <div className="flex flex-col gap-3">
          {OAUTH_PROVIDERS.map((provider) => (
            <Button
              key={provider.id}
              variant="outline"
              size="lg"
              disabled={oauth.isPending}
              onClick={() => oauth.mutate(provider.id)}
            >
              <ProviderIcon provider={provider.id} />
              {t('auth:continueWith', { provider: provider.label })}
            </Button>
          ))}
        </div>
        {oauth.isError ? <FormAlert>{t('auth:errors.failed')}</FormAlert> : null}
        {emailPasswordEnabled ? <PasswordSignIn /> : null}
      </Card>

      <p className="text-center text-sm text-muted-foreground">{t('auth:residentsOnly')}</p>
    </div>
  );
}

function PasswordSignIn() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const form = useForm({ resolver: zodResolver(signInSchema), defaultValues: { email: '', password: '' } });
  const signIn = useMutation({
    mutationFn: (values: { email: string; password: string }) => signInWithPassword(values.email, values.password),
    onSuccess: (error) => {
      if (!error) void navigate({ to: '/' });
    },
  });
  const { errors } = form.formState;

  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        {t('or')}
      </p>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => void form.handleSubmit((values) => signIn.mutate(values))(event)}
      >
        <TextField
          label={t('email')}
          type="email"
          autoComplete="username"
          error={errors.email?.message && t(errors.email.message as 'validation.email')}
          {...form.register('email')}
        />
        <TextField
          label={t('password')}
          type="password"
          autoComplete="current-password"
          error={errors.password?.message && t(errors.password.message as 'validation.required')}
          {...form.register('password')}
        />
        {signIn.data ? <FormAlert>{t(`errors.${signIn.data}`)}</FormAlert> : null}
        {signIn.isError ? <FormAlert>{t('errors.failed')}</FormAlert> : null}
        <Button type="submit" size="lg" disabled={signIn.isPending}>
          {t('signIn')}
        </Button>
      </form>
      <div className="flex flex-wrap justify-between gap-2">
        <Button asChild variant="link" className="px-0">
          <Link to="/register">{t('register')}</Link>
        </Button>
        <Button asChild variant="link" className="px-0">
          <Link to="/register" search={{ mode: 'reset' }}>
            {t('forgotPassword')}
          </Link>
        </Button>
      </div>
    </div>
  );
}

/** The provider account's e-mail is not on the whitelist (FR-AUTH-003). */
function NotResident() {
  const { t } = useTranslation('auth');
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <h1 className="text-3xl font-bold tracking-tight">{t('notResident.title')}</h1>
      <Card>
        <p>{t('notResident.body')}</p>
        <Button asChild size="lg">
          <Link to="/login">{t('notResident.action')}</Link>
        </Button>
      </Card>
    </div>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signInWithEmail, signInWithProvider } from '../api';
import { emailLoginSchema, OAUTH_PROVIDERS, type EmailLoginInput, type EmailLoginValues } from '../model';

/** Login page: social providers + e-mail one-time link. FR-AUTH-001, FR-AUTH-002 */
export function LoginPage() {
  const { t, i18n } = useTranslation(['auth', 'common']);
  const emailId = useId();
  const errorId = useId();

  const form = useForm<EmailLoginInput, unknown, EmailLoginValues>({
    resolver: zodResolver(emailLoginSchema),
    defaultValues: { email: '' },
  });

  const oauth = useMutation({ mutationFn: signInWithProvider });
  const emailLogin = useMutation({
    mutationFn: (values: EmailLoginValues) => signInWithEmail(values.email, i18n.language),
  });

  const emailError = form.formState.errors.email?.message;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-8">
      <header className="flex flex-col gap-2 text-center">
        <h1 className="text-3xl font-bold tracking-tight">{t('auth:title')}</h1>
        <p className="text-muted-foreground">{t('auth:subtitle')}</p>
      </header>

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
              {t('auth:continueWith', { provider: provider.label })}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-sm text-muted-foreground" aria-hidden>
          <span className="h-px flex-1 bg-border" />
          {t('auth:or')}
          <span className="h-px flex-1 bg-border" />
        </div>

        {emailLogin.isSuccess ? (
          <p role="status" className="rounded-md bg-secondary p-3 text-sm">
            {t('auth:codeSent')}
          </p>
        ) : (
          <form
            noValidate
            className="flex flex-col gap-3"
            onSubmit={(event) => void form.handleSubmit((values) => emailLogin.mutate(values))(event)}
          >
            <Label htmlFor={emailId}>{t('auth:email.label')}</Label>
            <Input
              id={emailId}
              type="email"
              autoComplete="email"
              inputMode="email"
              aria-invalid={emailError ? true : undefined}
              aria-describedby={emailError ? errorId : undefined}
              {...form.register('email')}
            />
            {emailError ? (
              <p id={errorId} className="text-sm text-destructive">
                {t(`auth:${emailError as 'email.invalid'}`)}
              </p>
            ) : null}
            <Button type="submit" size="lg" disabled={emailLogin.isPending}>
              {t('auth:email.submit')}
            </Button>
          </form>
        )}

        {oauth.isError || emailLogin.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t('common:states.error')}
          </p>
        ) : null}
      </Card>

      <p className="text-center text-sm text-muted-foreground">{t('auth:residentsOnly')}</p>
    </div>
  );
}

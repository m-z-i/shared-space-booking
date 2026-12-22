import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowLeft, CircleCheck } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormAlert } from '@/components/ui/form-alert';
import { TextField } from '@/components/ui/text-field';
import { requestEmailCode, setPassword, useEmailPasswordEnabled, verifyEmailCode } from '../api';
import { codeSchema, emailSchema, passwordSchema } from '../schemas';

type Step = 'email' | 'code' | 'password';
const STEP_NUMBER: Record<Step, number> = { email: 1, code: 2, password: 3 };

/**
 * Registration and "forgot password" share one flow (FR-AUTH-007, ADR-0014):
 * e-mail → 6-digit code (proves the address) → choose a password.
 */
export function EmailCodeFlow() {
  const { t } = useTranslation('auth');
  const { mode } = useSearch({ from: '/public/register' });
  const enabled = useEmailPasswordEnabled();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  // Move focus to the new step's heading so screen readers announce it (NFR-A11Y-001).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  if (!enabled) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-6">
        <p role="alert">{t('flow.disabled')}</p>
        <BackLink to="/login" />
      </div>
    );
  }

  const titles: Record<Step, string> = {
    email: mode === 'reset' ? t('flow.resetTitle') : t('flow.emailTitle'),
    code: t('flow.codeTitle'),
    password: t('flow.passwordTitle'),
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none">
          {titles[step]}
        </h1>
        <p className="text-muted-foreground">{t('flow.stepOf', { step: STEP_NUMBER[step] })}</p>
      </header>

      {step === 'email' ? (
        <EmailStep
          onSent={(address) => {
            setEmail(address);
            setStep('code');
          }}
        />
      ) : null}
      {step === 'code' ? <CodeStep email={email} onVerified={() => setStep('password')} /> : null}
      {step === 'password' ? <PasswordStep /> : null}

      {step === 'email' ? <BackLink to="/login" /> : null}
      {step === 'code' ? (
        <Button variant="link" className="self-start px-0" onClick={() => setStep('email')}>
          <ArrowLeft aria-hidden />
          {t('flow.back')}
        </Button>
      ) : null}
    </div>
  );
}

function EmailStep({ onSent }: { onSent: (email: string) => void }) {
  const { t } = useTranslation('auth');
  const form = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: '' } });
  const request = useMutation({
    mutationFn: (values: { email: string }) => requestEmailCode(values.email),
    onSuccess: (outcome, values) => {
      if (outcome === 'sent') onSent(values.email);
    },
  });
  const message = form.formState.errors.email?.message;
  const outcome = request.data;

  return (
    <Card>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => void form.handleSubmit((values) => request.mutate(values))(event)}
      >
        <TextField
          label={t('email')}
          type="email"
          autoComplete="email"
          hint={t('flow.emailNote')}
          error={message && t(message as 'validation.email')}
          {...form.register('email')}
        />
        {outcome && outcome !== 'sent' ? <FormAlert>{t(`errors.${outcome}`)}</FormAlert> : null}
        {request.isError ? <FormAlert>{t('errors.failed')}</FormAlert> : null}
        <Button type="submit" size="lg" disabled={request.isPending}>
          {t('flow.sendCode')}
        </Button>
      </form>
    </Card>
  );
}

function CodeStep({ email, onVerified }: { email: string; onVerified: () => void }) {
  const { t } = useTranslation('auth');
  const form = useForm({ resolver: zodResolver(codeSchema), defaultValues: { code: '' } });
  const verify = useMutation({
    mutationFn: (values: { code: string }) => verifyEmailCode(email, values.code),
    onSuccess: (error) => {
      if (!error) onVerified();
    },
  });
  const resend = useMutation({ mutationFn: () => requestEmailCode(email) });
  const message = form.formState.errors.code?.message;
  const resent = resend.data;

  return (
    <Card>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => void form.handleSubmit((values) => verify.mutate(values))(event)}
      >
        <p>{t('flow.codeSent')}</p>
        <TextField
          label={t('flow.code')}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className="text-center font-mono text-2xl tracking-[0.4em]"
          error={message && t(message as 'validation.code')}
          {...form.register('code')}
        />
        {verify.data ? <FormAlert>{t(`errors.${verify.data}`)}</FormAlert> : null}
        {verify.isError ? <FormAlert>{t('errors.failed')}</FormAlert> : null}
        {resent === 'sent' ? (
          <p role="status" className="flex items-start gap-2 text-sm">
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
            {t('flow.newCodeSent')}
          </p>
        ) : null}
        {resent && resent !== 'sent' ? <FormAlert>{t(`errors.${resent}`)}</FormAlert> : null}
        <Button type="submit" size="lg" disabled={verify.isPending}>
          {t('flow.next')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={resend.isPending}
          onClick={() => {
            form.reset();
            verify.reset();
            resend.mutate();
          }}
        >
          {t('flow.newCode')}
        </Button>
      </form>
    </Card>
  );
}

function PasswordStep() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const switchId = useId();
  const form = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { password: '' } });
  const save = useMutation({
    mutationFn: (values: { password: string }) => setPassword(values.password),
    onSuccess: (error) => {
      if (!error) void navigate({ to: '/' });
    },
  });
  const message = form.formState.errors.password?.message;

  return (
    <Card>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => void form.handleSubmit((values) => save.mutate(values))(event)}
      >
        <TextField
          label={t('flow.newPassword')}
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          hint={t('flow.passwordHint')}
          error={message && t(message as 'validation.passwordLength')}
          {...form.register('password')}
        />
        <label htmlFor={switchId} className="flex min-h-11 items-center justify-between gap-3">
          <span>{t('flow.showPassword')}</span>
          <input
            id={switchId}
            type="checkbox"
            role="switch"
            className="size-5 accent-primary"
            checked={visible}
            onChange={(event) => setVisible(event.target.checked)}
          />
        </label>
        {save.data ? <FormAlert>{t(`errors.${save.data}`)}</FormAlert> : null}
        {save.isError ? <FormAlert>{t('errors.failed')}</FormAlert> : null}
        <Button type="submit" size="lg" disabled={save.isPending}>
          {t('flow.savePassword')}
        </Button>
      </form>
    </Card>
  );
}

function BackLink({ to }: { to: '/login' }) {
  const { t } = useTranslation('auth');
  return (
    <Button asChild variant="link" className="self-start px-0">
      <Link to={to}>
        <ArrowLeft aria-hidden />
        {t('flow.back')}
      </Link>
    </Button>
  );
}

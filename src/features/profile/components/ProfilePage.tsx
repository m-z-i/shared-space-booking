import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Download, LogOut, Smartphone, Trash2 } from 'lucide-react';
import { lazy, Suspense, useId, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { SetupNotice } from '@/app/layout/SetupNotice';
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
import { SwitchRow } from '@/components/ui/switch-row';
import { TextField } from '@/components/ui/text-field';
import { signOut, useAccount } from '@/features/auth/api';
import type { Account } from '@/features/auth/model';
import { welcomeSchema, type WelcomeValues } from '@/features/auth/schemas';
import { promptInstall, useInstallKind } from '@/features/install/install-state';
import { NotificationSettings } from '@/features/notifications/components/NotificationSettings';
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, isSupportedLanguage } from '@/i18n';
import { applyTheme, isTheme, storedTheme, type Theme } from '@/lib/theme';
import { deleteMyAccount, exportMyData, useUpdateProfileMutation } from '../api';

/** Own details, visibility, language and theme, data export, sign-out and deletion (mockup profile). */
export function ProfilePage() {
  const { t } = useTranslation('profile');
  const { data: account } = useAccount();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('title')}</h1>
      {account ? (
        <>
          <DetailsSection account={account} />
          <VisibilitySection account={account} />
          <AppearanceSection account={account} />
          <Section id="profile-notifications" title={t('notifications.title')}>
            <NotificationSettings userId={account.id} />
          </Section>
          <AccountSection />
        </>
      ) : account === null ? (
        <SetupNotice />
      ) : null}
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Card>
      <section aria-labelledby={id} className="flex flex-col gap-4">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {children}
      </section>
    </Card>
  );
}

/** Name and phone; e-mail and apartment code are read-only (FR-PROF-001). */
function DetailsSection({ account }: { account: Account }) {
  const { t } = useTranslation(['profile', 'auth']);
  const update = useUpdateProfileMutation(account.id);
  const form = useForm<WelcomeValues>({
    resolver: zodResolver(welcomeSchema),
    defaultValues: { fullName: account.fullName ?? '', phone: account.phone ?? '' },
  });
  const { errors, isDirty } = form.formState;

  return (
    <Section id="profile-details" title={t('profile:details.title')}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) =>
          void form.handleSubmit((values) =>
            update.mutate(
              { full_name: values.fullName, phone: values.phone === '' ? null : values.phone },
              { onSuccess: () => form.reset(values) },
            ),
          )(event)
        }
      >
        <TextField
          label={t('profile:fullName')}
          autoComplete="name"
          maxLength={80}
          error={errors.fullName?.message && t(`auth:${errors.fullName.message as 'validation.fullName'}`)}
          {...form.register('fullName')}
        />
        <TextField
          label={t('profile:phone')}
          type="tel"
          autoComplete="tel"
          error={errors.phone?.message && t(`auth:${errors.phone.message as 'validation.phone'}`)}
          {...form.register('phone')}
        />
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt className="text-sm text-muted-foreground">{t('profile:email')}</dt>
          <dd className="font-medium break-all">{account.email}</dd>
          {account.apartmentCode ? (
            <>
              <dt className="text-sm text-muted-foreground">{t('profile:apartmentCode')}</dt>
              <dd className="font-medium">{account.apartmentCode}</dd>
            </>
          ) : null}
        </dl>
        <p className="text-sm text-muted-foreground">{t('profile:details.adminOnly')}</p>
        {update.isError ? <FormAlert>{t('profile:saveFailed')}</FormAlert> : null}
        <p role="status" className="text-sm empty:hidden">
          {update.isSuccess && !isDirty ? t('profile:saved') : ''}
        </p>
        <Button type="submit" size="lg" className="self-start" disabled={update.isPending || !isDirty}>
          {t('profile:details.save')}
        </Button>
      </form>
    </Section>
  );
}

/** Public or private profile, default private (FR-PROF-005). */
function VisibilitySection({ account }: { account: Account }) {
  const { t } = useTranslation('profile');
  const update = useUpdateProfileMutation(account.id);
  const checked = update.isPending ? (update.variables.profile_public ?? account.profilePublic) : account.profilePublic;

  return (
    <Section id="profile-visibility" title={t('visibility.title')}>
      <SwitchRow
        label={t('visibility.public')}
        hint={checked ? t('visibility.publicHint') : t('visibility.privateHint')}
        checked={checked}
        disabled={update.isPending}
        onCheckedChange={(value) => update.mutate({ profile_public: value })}
      />
      {update.isError ? <FormAlert>{t('saveFailed')}</FormAlert> : null}
    </Section>
  );
}

/** Language and theme: "follow device" plus dark mode; changing dark mode stops following (FR-PROF-002/003). */
function AppearanceSection({ account }: { account: Account }) {
  const { t, i18n } = useTranslation('profile');
  const languageId = useId();
  const update = useUpdateProfileMutation(account.id);
  const [theme, setTheme] = useState<Theme>(() => (isTheme(account.theme) ? account.theme : storedTheme()));
  const followsDevice = theme === 'system';
  const dark = theme === 'dark' || (followsDevice && document.documentElement.classList.contains('dark'));

  const chooseTheme = (next: Theme) => {
    setTheme(next);
    applyTheme(next);
    update.mutate({ theme: next });
  };

  return (
    <Section id="profile-appearance" title={t('appearance.title')}>
      <div className="flex min-h-11 items-center justify-between gap-4">
        <label htmlFor={languageId}>{t('appearance.language')}</label>
        <select
          id={languageId}
          className="h-11 rounded-md border border-input bg-card px-2 text-base"
          value={isSupportedLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : 'hu'}
          onChange={(event) => {
            const locale = event.target.value;
            if (!isSupportedLanguage(locale)) return;
            void i18n.changeLanguage(locale);
            update.mutate({ locale });
          }}
        >
          {SUPPORTED_LANGUAGES.map((lng) => (
            <option key={lng} value={lng} lang={lng}>
              {LANGUAGE_NAMES[lng]}
            </option>
          ))}
        </select>
      </div>
      <SwitchRow
        label={t('appearance.followDevice')}
        checked={followsDevice}
        onCheckedChange={(value) => chooseTheme(value ? 'system' : dark ? 'dark' : 'light')}
      />
      <SwitchRow
        label={t('appearance.dark')}
        checked={dark}
        onCheckedChange={(value) => chooseTheme(value ? 'dark' : 'light')}
      />
      {update.isError ? <FormAlert>{t('saveFailed')}</FormAlert> : null}
    </Section>
  );
}

// Loaded only when the iPhone steps are opened (NFR-PERF-002).
const InstallPopup = lazy(() =>
  import('@/features/install/components/InstallPopup').then((m) => ({ default: m.InstallPopup })),
);

/**
 * "Install app" on phones that can install it (FR-PWA-005): Android opens the browser's dialog,
 * iPhone Safari shows the Add to Home Screen steps. Not limited by BR-025.
 */
function InstallButton() {
  const { t } = useTranslation('profile');
  const kind = useInstallKind();
  const [steps, setSteps] = useState(false);
  if (!kind) return null;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={() => (kind === 'ios' ? setSteps(true) : void promptInstall())}
      >
        <Smartphone aria-hidden />
        {t('account.install')}
      </Button>
      {steps ? (
        <Suspense fallback={null}>
          <InstallPopup kind="ios" onClose={() => setSteps(false)} />
        </Suspense>
      ) : null}
    </>
  );
}

/** Privacy policy, data download, sign-out and account deletion (FR-PROF-004, FR-AUTH-004). */
function AccountSection() {
  const { t } = useTranslation(['profile', 'common']);
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const signOutMutation = useMutation({ mutationFn: signOut });
  const exportMutation = useMutation({
    mutationFn: () => exportMyData(),
    onSuccess: (data) => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `my-data-${data.exportedAt.slice(0, 10)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
  });
  const deleteMutation = useMutation({
    mutationFn: deleteMyAccount,
    onSuccess: () => void navigate({ to: '/login', search: { reason: 'deleted' } }),
  });

  return (
    <Section id="profile-account" title={t('profile:account.title')}>
      <div className="flex flex-col gap-2 sm:items-start">
        <InstallButton />
        <Button asChild variant="outline" size="lg">
          <Link to="/privacy">{t('profile:account.privacy')}</Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link to="/terms">{t('profile:account.terms')}</Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={exportMutation.isPending}
          onClick={() => exportMutation.mutate()}
        >
          <Download aria-hidden />
          {t('profile:account.download')}
        </Button>
        {exportMutation.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={signOutMutation.isPending}
          onClick={() => signOutMutation.mutate()}
        >
          <LogOut aria-hidden />
          {t('common:actions.signOut')}
        </Button>
        {signOutMutation.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
        <Button type="button" variant="destructive" size="lg" onClick={() => setConfirmDelete(true)}>
          <Trash2 aria-hidden />
          {t('profile:account.delete')}
        </Button>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogTitle>{t('profile:delete.title')}</DialogTitle>
          <DialogDescription>{t('profile:delete.info')}</DialogDescription>
          {deleteMutation.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" size="lg">
                {t('profile:delete.keep')}
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              size="lg"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              {t('profile:delete.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}

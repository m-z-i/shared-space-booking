import { Link, Outlet } from '@tanstack/react-router';
import { CalendarCheck, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { signOut, useSession } from '@/features/auth/api';
import { LanguageSwitcher } from './LanguageSwitcher';
import { OfflineBanner } from './OfflineBanner';
import { PwaUpdatePrompt } from './PwaUpdatePrompt';

/**
 * Application frame. The final layout will be provided by the owner (OQ-011);
 * this shell only guarantees skip link, landmarks, language switch and PWA prompts.
 */
export function AppShell() {
  const { t } = useTranslation();
  const session = useSession();

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:p-3"
      >
        {t('skipToContent')}
      </a>
      <OfflineBanner />
      <header className="sticky top-0 z-40 border-b bg-card/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <Link to="/" className="flex min-h-11 items-center gap-2 font-semibold">
            <CalendarCheck aria-hidden className="size-6 text-primary" />
            <span className="truncate">{t('appName')}</span>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            {session ? (
              <Button variant="ghost" size="icon" aria-label={t('actions.signOut')} onClick={() => void signOut()}>
                <LogOut aria-hidden />
              </Button>
            ) : null}
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <PwaUpdatePrompt />
    </div>
  );
}

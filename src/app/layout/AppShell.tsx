import { Outlet, useMatches, useNavigate, useRouterState } from '@tanstack/react-router';
import { lazy, Suspense, useEffect } from 'react';
import { signOutRevoked, useAccount, useComplexTimezoneQuery } from '@/features/auth/api';
import { useInstallPopup } from '@/features/install/install-state';
import { updateProfile } from '@/features/profile/api';
import { useProfilePreferences } from '@/features/profile/use-profile-preferences';
import { complexTimezone, setComplexTimezone } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import { Brand } from './Brand';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MainNav } from './MainNav';

// Loaded only when it is shown, to keep the app shell small (NFR-PERF-002).
const InstallPopup = lazy(() =>
  import('@/features/install/components/InstallPopup').then((m) => ({ default: m.InstallPopup })),
);

/** Signed-in area: header, main navigation (admin entry for admins) and content. */
export function AppShell() {
  const account = useAccount();
  const navigate = useNavigate();
  const revoked = account.isSuccess && account.data === null;
  useProfilePreferences(account.data);
  // Times follow the complex timezone from settings; pages re-render when an admin changes it (FR-ADM-003).
  const timezone = setComplexTimezone(useComplexTimezoneQuery().data ?? complexTimezone());
  // Install popup: phones, home screen only, never during a booking (FR-PWA-005).
  const onHome = useRouterState({ select: (state) => state.location.pathname === '/' });
  const installKind = useInstallPopup(onHome);
  const fullScreenOnMobile = useMatches({ select: (matches) => matches.some((m) => m.staticData.fullScreenOnMobile) });

  // Whitelist entry removed or deactivated while the app is open (FR-AUTH-003).
  useEffect(() => {
    if (!revoked) return;
    void signOutRevoked().then(() => navigate({ to: '/login', search: { reason: 'revoked' } }));
  }, [revoked, navigate]);

  return (
    <>
      <header className="sticky top-0 z-40 border-b bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Brand />
          <LanguageSwitcher
            onChange={(locale) => {
              // Best effort: the language already changed here; the profile keeps it for other devices.
              if (account.data) void updateProfile(account.data.id, { locale }).catch(() => undefined);
            }}
          />
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 lg:grid lg:grid-cols-[180px_minmax(0,1fr)] lg:items-start lg:gap-7 lg:pt-7">
        <MainNav isAdmin={account.data?.role === 'admin'} hideOnMobile={fullScreenOnMobile} />
        <main id="main" className={cn('min-w-0 pt-6 lg:pt-0 lg:pb-8', fullScreenOnMobile ? 'pb-8' : 'pb-28')}>
          <Outlet key={timezone} />
        </main>
      </div>
      {installKind ? (
        <Suspense fallback={null}>
          <InstallPopup kind={installKind} />
        </Suspense>
      ) : null}
    </>
  );
}

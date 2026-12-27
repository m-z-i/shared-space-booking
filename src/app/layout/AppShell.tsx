import { Outlet, useMatches, useNavigate, useRouterState } from '@tanstack/react-router';
import { lazy, Suspense, useEffect } from 'react';
import { signOutRevoked, useAccount, useComplexTimezoneQuery } from '@/features/auth/api';
import { useInstallPopup } from '@/features/install/install-state';
import { usePushOptIn } from '@/features/notifications/push-opt-in';
import { useProfilePreferences } from '@/features/profile/use-profile-preferences';
import { complexTimezone, setComplexTimezone } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import { Brand } from './Brand';
import { MainNav } from './MainNav';

// Loaded only when it is shown, to keep the app shell small (NFR-PERF-002).
const InstallPopup = lazy(() =>
  import('@/features/install/components/InstallPopup').then((m) => ({ default: m.InstallPopup })),
);
const PushOptInDialog = lazy(() =>
  import('@/features/notifications/components/PushOptInDialog').then((m) => ({ default: m.PushOptInDialog })),
);

/** Push after installing: first-launch prompt on the home screen, silent re-subscription (FR-NOTIF-005). */
function PushOptIn({ userId, onHome }: { userId: string; onHome: boolean }) {
  const optIn = usePushOptIn(userId, onHome);
  return optIn.prompt ? (
    <Suspense fallback={null}>
      <PushOptInDialog onTurnOn={optIn.turnOn} onNotNow={optIn.notNow} />
    </Suspense>
  ) : null;
}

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
      {/* Thin bar: the language is chosen on the profile page and on the sign-in screens (FR-PROF-002). */}
      <header className="sticky top-0 z-40 border-b bg-card">
        <div className="mx-auto flex h-11 max-w-6xl items-center px-4">
          <Brand compact />
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-7 lg:pt-6">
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
      {account.data ? <PushOptIn userId={account.data.id} onHome={onHome} /> : null}
    </>
  );
}

import { onlineManager, type QueryClient } from '@tanstack/react-query';
import type { RouterHistory } from '@tanstack/react-router';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router';
import { accountQuery, completeOAuthSignIn, getSession, signOutRevoked } from '@/features/auth/api';
import { needsWelcome, parseLoginReason, type Account } from '@/features/auth/model';
import { parseBookingPrefill, type BookingPrefill } from '@/features/booking/prefill';
import { currentMaintenance, isAllowedDuringMaintenance } from '@/features/maintenance/model';
import { parseReservationsSearch, type ReservationsSearch } from '@/features/reservations/model';
import { loadLegalNamespace } from '@/i18n';
import { restoreOfflineData } from '@/lib/offline-cache';
import { supabase } from '@/lib/supabase';
import { AppShell } from './layout/AppShell';
import { PublicLayout } from './layout/PublicLayout';
import { RootFrame } from './layout/RootFrame';
import { PendingPage } from './pages/PendingPage';

export type RouterContext = {
  queryClient: QueryClient;
};

/* eslint-disable @typescript-eslint/only-throw-error -- TanStack Router control flow throws redirects */

/**
 * Signed-in and whitelisted account, or a redirect: no session → login, access revoked → sign out
 * (FR-AUTH-003). `null` when the app is not configured or the account cannot be loaded offline.
 */
async function loadAccount(queryClient: QueryClient): Promise<Account | null> {
  if (!supabase) return null;
  const session = await getSession();
  if (!session) throw redirect({ to: '/login' });
  restoreOfflineData(queryClient, session.user.id);
  // Offline the request would wait for the connection: use the saved account, if any (FR-PWA-002).
  if (!onlineManager.isOnline()) return queryClient.getQueryData(accountQuery.queryKey) ?? null;
  let account: Account | null;
  try {
    account = await queryClient.query(accountQuery);
  } catch {
    return null; // offline: show cached pages; the server still enforces access
  }
  if (!account) {
    await signOutRevoked();
    queryClient.clear();
    throw redirect({ to: '/login', search: { reason: 'revoked' } });
  }
  return account;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  // Maintenance mode: everything but the legal pages shows the maintenance page (NFR-AVAIL-002).
  beforeLoad: ({ location }) => {
    if (currentMaintenance() && !isAllowedDuringMaintenance(location.pathname)) {
      throw redirect({ to: '/maintenance', replace: true });
    }
  },
  component: RootFrame,
});

// --- Pages without the app navigation: sign-in, first sign-in, legal ---------------------------
const publicLayout = createRoute({
  getParentRoute: () => rootRoute,
  id: 'public',
  component: PublicLayout,
});

const loginRoute = createRoute({
  getParentRoute: () => publicLayout,
  path: '/login',
  validateSearch: (search: Record<string, unknown>) => {
    const reason = parseLoginReason(search.reason);
    return reason ? { reason } : {};
  },
  beforeLoad: async () => {
    if (await getSession()) throw redirect({ to: '/' });
  },
  component: lazyRouteComponent(() => import('@/features/auth/components/LoginPage'), 'LoginPage'),
});

const registerRoute = createRoute({
  getParentRoute: () => publicLayout,
  path: '/register',
  validateSearch: (search: Record<string, unknown>): { mode?: 'reset' } =>
    search.mode === 'reset' ? { mode: 'reset' } : {},
  component: lazyRouteComponent(() => import('@/features/auth/components/EmailCodeFlow'), 'EmailCodeFlow'),
});

const callbackRoute = createRoute({
  getParentRoute: () => publicLayout,
  path: '/auth/callback',
  beforeLoad: async () => {
    const reason = await completeOAuthSignIn(window.location.href);
    if (reason) throw redirect({ to: '/login', search: { reason }, replace: true });
    throw redirect({ to: '/', replace: true });
  },
  pendingComponent: PendingPage,
  component: PendingPage,
});

const welcomeRoute = createRoute({
  getParentRoute: () => publicLayout,
  path: '/welcome',
  beforeLoad: async ({ context }) => {
    const account = await loadAccount(context.queryClient);
    if (account && !needsWelcome(account)) throw redirect({ to: '/' });
    return { account };
  },
  component: lazyRouteComponent(() => import('@/features/auth/components/WelcomePage'), 'WelcomePage'),
});

const privacyRoute = createRoute({
  getParentRoute: () => publicLayout,
  path: '/privacy',
  loader: loadLegalNamespace,
  component: lazyRouteComponent(() => import('@/features/legal/components/LegalPages'), 'PrivacyPage'),
});

const dataDeletionRoute = createRoute({
  getParentRoute: () => publicLayout,
  path: '/data-deletion',
  loader: loadLegalNamespace,
  component: lazyRouteComponent(() => import('@/features/legal/components/LegalPages'), 'DataDeletionPage'),
});

const imprintRoute = createRoute({
  getParentRoute: () => publicLayout,
  path: '/imprint',
  loader: loadLegalNamespace,
  component: lazyRouteComponent(() => import('@/features/legal/components/LegalPages'), 'ImprintPage'),
});

const termsRoute = createRoute({
  getParentRoute: () => publicLayout,
  path: '/terms',
  loader: loadLegalNamespace,
  component: lazyRouteComponent(() => import('@/features/legal/components/LegalPages'), 'TermsPage'),
});

const maintenanceRoute = createRoute({
  getParentRoute: () => publicLayout,
  path: '/maintenance',
  beforeLoad: () => {
    if (!currentMaintenance()) throw redirect({ to: '/', replace: true });
  },
  component: lazyRouteComponent(() => import('@/features/maintenance/components/MaintenancePage'), 'MaintenancePage'),
});

// --- The app: signed in, whitelisted, name entered ----------------------------------------------
const appLayout = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: async ({ context }) => {
    const account = await loadAccount(context.queryClient);
    if (account && needsWelcome(account)) throw redirect({ to: '/welcome' });
    return { account };
  },
  component: AppShell,
});

/** `?day=YYYY-MM-DD` selects the day on the home screen and in the booking panel (FR-BOOK-001). */
const homeLayout = createRoute({
  getParentRoute: () => appLayout,
  id: 'home',
  validateSearch: (search: Record<string, unknown>): { day?: string } =>
    typeof search.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.day) ? { day: search.day } : {},
  component: lazyRouteComponent(() => import('@/features/booking/components/HomePage'), 'HomePage'),
});

const indexRoute = createRoute({
  getParentRoute: () => homeLayout,
  path: '/',
  component: () => null,
});

const bookRoute = createRoute({
  getParentRoute: () => homeLayout,
  path: '/book/$resourceId',
  validateSearch: (search: Record<string, unknown>): Partial<BookingPrefill> => parseBookingPrefill(search),
  // Phones: the form is its own screen without the bottom navigation (10-ui-ux-guidelines).
  staticData: { fullScreenOnMobile: true },
  component: lazyRouteComponent(() => import('@/features/booking/components/BookingPanel'), 'BookingPanel'),
});

const confirmationRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/booked/$reservationId',
  component: lazyRouteComponent(() => import('@/features/booking/components/ConfirmationPage'), 'ConfirmationPage'),
});

const reservationsRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/reservations',
  // Push taps open /reservations?highlight=<id>, ?offer=<entry id> or ?checkin=<id> (FR-PWA-004).
  validateSearch: (search: Record<string, unknown>): ReservationsSearch => parseReservationsSearch(search),
  component: lazyRouteComponent(
    () => import('@/features/reservations/components/ReservationsPage'),
    'ReservationsPage',
  ),
});

// Links to one reservation (also sent by earlier versions of the notification dispatcher) open it
// highlighted on "My reservations" instead of a "not found" page (FR-PWA-004).
const reservationLinkRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/reservations/$reservationId',
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/reservations',
      search: parseReservationsSearch({ highlight: params.reservationId }),
      replace: true,
    });
  },
});

const profileRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/profile',
  component: lazyRouteComponent(() => import('@/features/profile/components/ProfilePage'), 'ProfilePage'),
});

const adminRoute = createRoute({
  getParentRoute: () => appLayout,
  path: '/admin',
  beforeLoad: ({ context }) => {
    // UI guard only; every admin action is authorised again in Postgres (NFR-SEC-002).
    if (context.account?.role !== 'admin') throw redirect({ to: '/' });
  },
  component: lazyRouteComponent(() => import('@/features/admin/components/AdminLayout'), 'AdminLayout'),
});

const adminIndexRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/',
  component: lazyRouteComponent(() => import('@/features/admin/components/OverviewPage'), 'OverviewPage'),
});

const adminReservationsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'reservations',
  component: lazyRouteComponent(
    () => import('@/features/admin/components/ReservationsAdminPage'),
    'ReservationsAdminPage',
  ),
});

const adminSettingsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'settings',
  component: lazyRouteComponent(() => import('@/features/admin/components/SettingsPage'), 'SettingsPage'),
});

const adminResidentsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'residents',
  component: lazyRouteComponent(() => import('@/features/residents/components/ResidentsPage'), 'ResidentsPage'),
});

const adminResourcesRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'resources',
  component: lazyRouteComponent(
    () => import('@/features/resource-admin/components/ResourcesAdminPage'),
    'ResourcesAdminPage',
  ),
});

const adminResourceEditorRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'resources/$resourceId',
  component: lazyRouteComponent(
    () => import('@/features/resource-admin/components/ResourceEditorPage'),
    'ResourceEditorPage',
  ),
});

/* eslint-enable @typescript-eslint/only-throw-error */

const routeTree = rootRoute.addChildren([
  publicLayout.addChildren([
    loginRoute,
    registerRoute,
    callbackRoute,
    welcomeRoute,
    privacyRoute,
    dataDeletionRoute,
    imprintRoute,
    termsRoute,
    maintenanceRoute,
  ]),
  appLayout.addChildren([
    homeLayout.addChildren([indexRoute, bookRoute]),
    confirmationRoute,
    reservationsRoute,
    reservationLinkRoute,
    profileRoute,
    adminRoute.addChildren([
      adminIndexRoute,
      adminReservationsRoute,
      adminSettingsRoute,
      adminResidentsRoute,
      adminResourcesRoute,
      adminResourceEditorRoute,
    ]),
  ]),
]);

/** `history` is replaced by a memory history in tests. */
export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree,
    ...(history ? { history } : {}),
    context: { queryClient },
    defaultPreload: 'intent',
    scrollRestoration: true,
  });
}

declare module '@tanstack/react-router' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- module augmentation requires interface
  interface StaticDataRouteOption {
    /** Hide the bottom navigation below 1024 px so the main button stays visible. */
    fullScreenOnMobile?: boolean;
  }
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- module augmentation requires interface
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}

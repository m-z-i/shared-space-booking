import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router';
import { supabase } from '@/lib/supabase';
import { AppShell } from './layout/AppShell';
import { HomePage } from './pages/HomePage';

export type RouterContext = {
  queryClient: QueryClient;
};

async function hasSession() {
  if (!supabase) return false;
  const { data } = await supabase.auth.getSession();
  return data.session !== null;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: AppShell,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: async () => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router control flow
    if (supabase && !(await hasSession())) throw redirect({ to: '/login' });
  },
  component: HomePage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  beforeLoad: async () => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router control flow
    if (await hasSession()) throw redirect({ to: '/' });
  },
  component: lazyRouteComponent(() => import('@/features/auth/components/LoginPage'), 'LoginPage'),
});

const routeTree = rootRoute.addChildren([indexRoute, loginRoute]);

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    scrollRestoration: true,
  });
}

declare module '@tanstack/react-router' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- module augmentation requires interface
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}

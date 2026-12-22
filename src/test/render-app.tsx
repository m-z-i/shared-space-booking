import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { createAppRouter } from '@/app/router';
import { createTestQueryClient } from './render';

/** Render the whole app (routes, guards, layouts) at `url` with an in-memory history. */
export function renderApp(url: string) {
  const queryClient = createTestQueryClient();
  const router = createAppRouter(queryClient, createMemoryHistory({ initialEntries: [url] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, router, queryClient };
}

/** Supabase stores the session under `sb-<host>-auth-token`; tests use http://localhost:54321. */
const STORAGE_KEY = 'sb-localhost-auth-token';

export const TEST_USER_ID = '00000000-0000-4000-8000-000000000002';

/** Pretend a user is signed in (fake tokens; every request is answered by MSW). */
export function signInAs(email = 'tenant1@example.com', userId = TEST_USER_ID) {
  const now = Math.floor(Date.now() / 1000);
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      access_token: 'test-access-token',
      refresh_token: 'test-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: now + 3600,
      user: {
        id: userId,
        aud: 'authenticated',
        role: 'authenticated',
        email,
        app_metadata: {},
        user_metadata: {},
      },
    }),
  );
}

export function signOutTestUser() {
  localStorage.removeItem(STORAGE_KEY);
}

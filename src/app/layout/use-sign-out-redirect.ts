import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { onSignedOut, takeSignOutReason } from '@/features/auth/api';
import { clearOfflineData } from '@/lib/offline-cache';

/** Route id of the signed-in area (pathless layout `app` in router.tsx). */
const APP_LAYOUT_ID = '/app';

/**
 * Signed out (button, other tab, failed refresh after revoked access): drop cached data and leave
 * the signed-in area (FR-AUTH-004).
 */
export function useSignOutRedirect() {
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(
    () =>
      onSignedOut(() => {
        const reason = takeSignOutReason();
        queryClient.clear();
        clearOfflineData();
        if (router.state.matches.some((match) => match.routeId === APP_LAYOUT_ID)) {
          void router.navigate({ to: '/login', search: reason ? { reason } : {} });
        }
      }),
    [queryClient, router],
  );
}

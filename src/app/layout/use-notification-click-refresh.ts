import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { parseNotificationClick } from '@/lib/push-notification';

/**
 * A tapped notification focuses this window (src/sw.ts): fetch the shown data again, since it is
 * about a change such as a new waitlist offer, and show the notification's page (FR-NOTIF-008,
 * FR-PWA-004).
 */
export function useNotificationClickRefresh() {
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const container = navigator.serviceWorker;
    const onMessage = (event: MessageEvent) => {
      const url = parseNotificationClick(event.data);
      if (url === null) return;
      void queryClient.invalidateQueries();
      if (url !== router.state.location.href) void router.navigate({ href: url });
    };
    container.addEventListener('message', onMessage);
    return () => container.removeEventListener('message', onMessage);
  }, [queryClient, router]);
}

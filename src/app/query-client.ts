import { QueryClient } from '@tanstack/react-query';
import { persistOfflineQueries } from '@/lib/offline-cache';

export function createQueryClient() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: true,
      },
    },
  });
  // Last fetched reservations stay readable offline (FR-PWA-002).
  persistOfflineQueries(queryClient);
  return queryClient;
}

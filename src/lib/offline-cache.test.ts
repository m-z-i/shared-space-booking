import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearOfflineData, persistOfflineQueries, restoreOfflineData } from './offline-cache';

const USER = 'user-1';
const WAITLIST = ['waitlist', 'mine'] as const;

const client = () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } });

describe('offline cache', () => {
  afterEach(() => clearOfflineData());

  it('[FR-NOTIF-008] restored data is shown at once but fetched again, even when saved seconds ago', async () => {
    // A first page load saves the waiting entry…
    const first = client();
    const unsubscribe = persistOfflineQueries(first);
    restoreOfflineData(first, USER);
    await first.query({ queryKey: WAITLIST, queryFn: () => [{ id: 'e1', status: 'waiting' }] });
    unsubscribe();

    // …then a tapped waitlist-offer push reloads the page within the 30 s stale time.
    const second = client();
    restoreOfflineData(second, USER);
    expect(second.getQueryData(WAITLIST)).toEqual([{ id: 'e1', status: 'waiting' }]);

    const queryFn = vi.fn(() => [{ id: 'e1', status: 'offered' }]);
    await expect(second.query({ queryKey: WAITLIST, queryFn })).resolves.toEqual([{ id: 'e1', status: 'offered' }]);
    expect(queryFn).toHaveBeenCalledOnce();
  });

  it('[FR-PWA-002] another user never sees the saved data', async () => {
    const first = client();
    const unsubscribe = persistOfflineQueries(first);
    restoreOfflineData(first, USER);
    await first.query({ queryKey: WAITLIST, queryFn: () => [{ id: 'e1' }] });
    unsubscribe();

    const second = client();
    restoreOfflineData(second, 'user-2');
    expect(second.getQueryData(WAITLIST)).toBeUndefined();
  });
});

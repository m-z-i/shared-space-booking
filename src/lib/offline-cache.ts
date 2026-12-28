// Last fetched data for offline use (FR-PWA-002): the own account and what "My reservations" needs.
// Kept in localStorage per user; another user's data is discarded and sign-out removes it.
// Hand-written instead of a persister package to keep the initial bundle small (NFR-PERF-002).
import type { QueryClient, QueryKey } from '@tanstack/react-query';

/** Literal keys (from the feature api.ts files) so this module does not load feature code. */
export const OFFLINE_QUERIES: readonly QueryKey[] = [
  ['reservations', 'mine'],
  ['waitlist', 'mine'],
  ['resources', 'list'],
  ['booking', 'opening-hours'],
  ['booking', 'settings'],
  ['auth', 'timezone'],
  ['auth', 'account'],
];

const STORAGE_KEY = 'ssb.offline.v1';

type Stored = { userId: string; queries: Record<string, { data: unknown; updatedAt: number } | undefined> };

// Dates are stored by JSON.stringify as `2026-12-22T10:00:00.000Z` and revived on read.
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const revive = (_key: string, value: unknown) =>
  typeof value === 'string' && ISO_DATE.test(value) ? new Date(value) : value;

const hashKey = (key: QueryKey) => JSON.stringify(key);
const OFFLINE_HASHES = new Set(OFFLINE_QUERIES.map(hashKey));

let owner: string | null = null;
const restored = new WeakMap<QueryClient, string>();

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw, revive) as Stored) : null;
  } catch {
    return null;
  }
}

function write(value: Stored) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage full or blocked: offline data is a convenience only.
  }
}

/** Forget the saved data (sign-out, FR-AUTH-004). */
export function clearOfflineData() {
  owner = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: nothing was saved.
  }
}

/** Show `userId`'s saved data until fresh data arrives, and save theirs from now on. */
export function restoreOfflineData(queryClient: QueryClient, userId: string) {
  if (restored.get(queryClient) === userId) return;
  restored.set(queryClient, userId);
  owner = userId;
  const stored = read();
  if (stored?.userId !== userId) {
    write({ userId, queries: {} });
    return;
  }
  for (const key of OFFLINE_QUERIES) {
    const entry = stored.queries[hashKey(key)];
    if (entry && queryClient.getQueryData(key) === undefined) {
      queryClient.setQueryData(key, entry.data, { updatedAt: entry.updatedAt });
      // Shown at once, but always fetched again: it may be older than the page that just opened,
      // e.g. a waitlist offer made after it was saved (FR-NOTIF-008).
      void queryClient.invalidateQueries({ queryKey: key, exact: true, refetchType: 'none' });
    }
  }
}

/** Save the allow-listed queries whenever they load. Returns the unsubscribe function. */
export function persistOfflineQueries(queryClient: QueryClient): () => void {
  return queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success' || owner === null) return;
    const hash = hashKey(event.query.queryKey as QueryKey);
    if (!OFFLINE_HASHES.has(hash)) return;
    const stored = read();
    const next: Stored = stored?.userId === owner ? stored : { userId: owner, queries: {} };
    next.queries[hash] = { data: event.query.state.data, updatedAt: event.query.state.dataUpdatedAt };
    write(next);
  });
}

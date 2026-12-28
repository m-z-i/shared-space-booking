# Bug list 2026-12-28 – stale waitlist entry after a push tap

Reported by the owner; branch `mzi/bugfix-waitlist-offer-stale`. Source of truth for this batch.

## 1. A waitlist offer opened from a push notification shows the old waiting entry

- Requirement: FR-NOTIF-008, BR-018, FR-PWA-004
- Steps: join the waitlist for a taken period; the period becomes free, so an offer is made and a
  push notification arrives; tap it (opens `/reservations?offer=<id>`).
- Expected: the entry is shown as an offer with Accept / Decline and the answer deadline.
- Actual: the entry is still shown as waiting with the "Leave waitlist" button until a later
  refresh.
- Area: `src/sw.ts` (`notificationclick` only focuses/navigates and never tells the app that data
  changed), `src/lib/offline-cache.ts` (`restoreOfflineData` keeps the saved `updatedAt`, so data
  saved less than `staleTime` (30 s) ago counts as fresh after a reload and is not refetched);
  `refetchOnWindowFocus` skips fresh data and the 30 s waitlist poll does not run in the
  background.
- Status: fixed

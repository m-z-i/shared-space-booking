# FR-PWA – Installability & Offline

### FR-PWA-001 – Installable

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

The app has a web app manifest (name, icons incl. maskable, theme colour, `display: standalone`) and
a service worker so it can be installed on Android, iOS (Add to Home Screen) and desktop browsers. A
non-intrusive install hint is shown after the second visit; on iOS it explains the Share → "Add to
Home Screen" steps.

### FR-PWA-002 – Offline behaviour

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

- App shell and static assets are precached.
- "My reservations" shows the last fetched data offline with an "offline" banner.
- Booking, cancelling and check-in require connectivity; buttons are disabled offline with an explanation.

### FR-PWA-003 – Updates

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

When a new version is deployed the app shows "New version available – Reload" instead of silently
mixing versions.

### FR-PWA-004 – Push handling in service worker

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

The service worker displays push notifications with localized title/body, an icon and action
buttons where supported (e.g. "Check in", "Check out"); clicking opens/focuses the app at the
relevant reservation.

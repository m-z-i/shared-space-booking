# FR-PWA – Installability & Offline

### FR-PWA-001 – Installable

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

The app has a web app manifest (name, icons incl. maskable, theme colour, `display: standalone`) and
a service worker so it can be installed on Android, iOS (Add to Home Screen) and desktop browsers.
Phones are asked to install it by a popup (FR-PWA-005); other devices get no install hint.

### FR-PWA-002 – Offline behaviour

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

- App shell and static assets are precached.
- "My reservations" shows the last fetched data offline with an "offline" banner.
- Booking, cancelling and check-in require connectivity; buttons are disabled offline with an explanation.

### FR-PWA-003 – Updates

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

When a new version is deployed the app shows "New version available – Reload" instead of silently
mixing versions.

### FR-PWA-004 – Push handling in service worker

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

The service worker displays push notifications with localized title/body, an icon and action
buttons where supported (e.g. "Check in", "Check out"); clicking opens/focuses the app at the
relevant reservation: "My reservations" scrolled to it and highlighted (`/reservations?highlight=<id>`),
or for a waitlist offer to the offer with Accept / Decline (`/reservations?offer=<entry id>`).
Links of the form `/reservations/<id>` lead to the same place.

### FR-PWA-005 – Install popup on phones

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

On phones, a popup asks signed-in residents to add the app to the home screen, so it opens with one
tap and can receive push notifications (on iOS push works only for installed apps, FR-NOTIF-\*).
It is never shown when the app already runs from the home screen, and never on tablets or desktops.

**Acceptance criteria**

- Given a phone (touch screen, narrow viewport) in the browser, from the second visit on the home
  screen, then the install popup is shown once per visit; never on the login page or during a booking.
- Given the app runs installed (`display-mode: standalone`, or `navigator.standalone` on iOS), then
  the popup is never shown.
- Given a tablet or desktop, then the popup is never shown.
- Given Android with the browser's install prompt available, when the resident taps "Install", then
  the browser's own install dialog opens; after installation the popup does not return.
- Given iOS Safari (no install prompt API), then the popup shows the steps: Share button →
  "Add to Home Screen" → "Add", with the Share icon pictured.
- Given a phone browser that can neither prompt nor add to the home screen, then the popup is not shown.
- Given the resident taps "Not now" or closes it, then it is not shown again for the period in BR-025.
- The popup is an accessible dialog: focus moves into it, Escape closes it, focus returns afterwards,
  and all texts exist in hu, en, de, fr, es.
- Given a phone on which the popup could be shown (not installed; install prompt available or iPhone
  Safari), then the profile page shows an "Install app" button at the top of its account buttons.
  It opens the browser's install dialog (Android) or the Add to Home Screen steps (iPhone). It is not
  limited by BR-025, and closing it does not count as a dismissal. Never shown on tablets, desktops
  or in the installed app.

**Notes / links:** BR-025; OQ-022 resolved (30 days, at most 3 dismissals). Replaces the "install hint after the second visit" of FR-PWA-001
(owner decision, 2026-12-22).

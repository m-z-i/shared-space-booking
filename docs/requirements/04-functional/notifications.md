# FR-NOTIF – Notifications

Channels: **push** (Web Push / VAPID), **e-mail** (SMTP via Brevo), **in-app** (toast / inbox).
Push is the primary channel; e-mail is used for confirmations and when push is unavailable. The full
event × channel table is in [09-notification-matrix.md](../09-notification-matrix.md).

### FR-NOTIF-001 – Booking confirmation

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

On successful booking: in-app confirmation + e-mail with `.ics` attachment (if e-mail enabled in
preferences – default on). The same applies when the tenant modifies (FR-BOOK-005) or extends
(FR-BOOK-010) the reservation: the e-mail's `.ics` carries the same `UID` and a higher `SEQUENCE`,
so the calendar updates the existing event. Cancelling one's own reservation sends no e-mail.

### FR-NOTIF-002 – Reminder

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Push reminder X minutes before start (user-configurable: 15/30/60, default 60). When push is on in
the preferences but the user has no registered push device, the reminder is sent by e-mail instead
(non-critical, FR-NOTIF-007; ADR-0015). With push off, no reminder is sent. A quick start gets no
reminder (FR-BOOK-009).

### FR-NOTIF-003 – Check-in prompt

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

In-app and optional push prompt at the start of every reservation: "Your {resource} reservation
started – tap to check in". When push is on in the preferences but the user has no registered push
device, the prompt is sent by e-mail with a link to the reservation (non-critical, FR-NOTIF-007;
ADR-0015). Check-in remains optional (FR-CHK-002). A quick start (FR-BOOK-009) is
checked in at once and gets no prompt.

### FR-NOTIF-004 – Cancellation / release notices

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Push + e-mail when an admin cancels a reservation, a resource is deactivated/blocked, or the
user's access is removed. Also when an admin transfers reservations to the user (FR-WL-006).

### FR-NOTIF-005 – Push subscription management

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

The user enables push from the profile (permission requested only on explicit action). Multiple
devices per user are supported.

- On the first launch of the installed app (`display-mode: standalone`, or `navigator.standalone` on
  iOS), on the home screen, while this device has no push subscription and permission is not yet
  decided, a one-time dialog offers "Turn on" / "Not now". "Turn on" asks for permission and
  subscribes the device; "Not now" or closing it means it is not shown again on this device.
- When the installed app finds permission already granted (re-install) and push still on in the
  preferences (FR-NOTIF-006), it subscribes the device silently. A user who turned push off is never
  subscribed again without their tap.
- In a browser tab nothing is prompted; the profile switch (and the install popup, FR-PWA-005) apply.
  Expired subscriptions (HTTP 404/410 from the push service) are
  deleted automatically. On iOS the app explains that push requires "Add to Home Screen" (iOS 16.4+).

### FR-NOTIF-006 – Notification preferences

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Per user: push on/off, e-mail confirmations on/off, reminder lead time. Notifications are sent in
the user's preferred language.

### FR-NOTIF-007 – E-mail budget guard

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

E-mails are queued in an outbox table and sent by a worker that respects the daily provider limit
(configurable, default 280/day to keep headroom). The last **20** e-mails of the daily budget are
reserved for critical e-mails: non-critical e-mails are sent only while more than 20 are left
(ADR-0015). Past that, non-critical e-mails fall back to push or are dropped; critical ones (access
removal, admin cancellation) are deferred to the next day when the whole budget is used.

### FR-NOTIF-008 – Waitlist offer

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

When a waitlist entry receives an offer (FR-BOOK-008), the user gets a push and in-app
notification: "{resource} is free {start}–{end} – accept or decline by {deadline}". Tapping opens
the offer with **Accept** and **Decline** actions. Users without an active push
subscription get the offer by e-mail instead (non-critical, FR-NOTIF-007).

**Acceptance criteria**

- Given an offer, then exactly one notification per offer is sent (outbox `dedupe_key`).
- Given a cancellation frees the period for the first waiting entry, then the offer is dispatched
  right after the commit and reaches the user within seconds, not at the next minute (ADR-0017).
- Given a user without an active push subscription, when they get an offer, then it is sent by e-mail;
  given an active subscription, then no e-mail is sent.
- Given the offer expires or is declined, then the user's offer view shows it as no longer available.

# 09 – Notification Matrix

Legend: ● always · ○ if enabled in user preferences (default in brackets) · – never

| Event                     | Trigger                                            | In-app |  Push  |     E-mail      | Req          |
| ------------------------- | -------------------------------------------------- | :----: | :----: | :-------------: | ------------ |
| Reservation created       | user books                                         |   ●    |   –    | ○ (on) + `.ics` | FR-NOTIF-001 |
| Reminder                  | start − reminder_minutes                           |   –    | ○ (on) |     ○ (off)     | FR-NOTIF-002 |
| Check-in prompt           | start (if check-in required)                       |   ●    | ○ (on) |        –        | FR-NOTIF-003 |
| "Still there?"            | mid-time of reservations > 60 min                  |   –    | ○ (on) |        –        | FR-CHK-005   |
| No-show released          | check-in window ended                              |   ●    | ○ (on) |        –        | FR-CHK-003   |
| Cancelled by user         | user cancels                                       |   ●    |   –    |        –        | FR-BOOK-004  |
| Cancelled by admin        | admin cancels / resource deactivated / maintenance |   ●    |   ●    |        ●        | FR-NOTIF-004 |
| Access removed            | whitelist entry deactivated                        |   –    |   –    |        ●        | FR-WL-001    |
| Booking blocked (penalty) | BR-011 threshold reached                           |   ●    | ○ (on) |     ○ (on)      | BR-011       |
| Login code                | user requests e-mail login                         |   –    |   –    |        ●        | FR-AUTH-002  |

"●" e-mails are **critical** and are never replaced by push when the e-mail budget is exhausted;
they are deferred instead (FR-NOTIF-007).

All texts exist in hu, en, de, fr, es and are rendered in the recipient's `profiles.locale`.

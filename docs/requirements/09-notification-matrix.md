# 09 – Notification Matrix

Legend: ● always · ○ if enabled in user preferences (default in brackets) · – never

| Event                    | Trigger                                            | In-app |  Push  |      E-mail       | Req          |
| ------------------------ | -------------------------------------------------- | :----: | :----: | :---------------: | ------------ |
| Reservation created      | user books                                         |   ●    |   –    |  ○ (on) + `.ics`  | FR-NOTIF-001 |
| Reminder                 | start − reminder_minutes                           |   –    | ○ (on) | only without push | FR-NOTIF-002 |
| Check-in prompt          | start of every reservation except quick starts     |   ●    | ○ (on) | only without push | FR-NOTIF-003 |
| Reservation extended     | user extends own reservation                       |   ●    |   –    |  ○ (on) + `.ics`  | FR-BOOK-010  |
| Reservation modified     | user moves or shortens own reservation             |   ●    |   –    |  ○ (on) + `.ics`  | FR-BOOK-005  |
| Cancelled by user        | user cancels                                       |   ●    |   –    |         –         | FR-BOOK-004  |
| Waitlist offer           | capacity frees up for the first waiting entry      |   ●    | ○ (on) | only without push | FR-NOTIF-008 |
| Cancelled by admin       | admin cancels / resource deactivated / maintenance |   ●    |   ●    |         ●         | FR-NOTIF-004 |
| Reservations transferred | admin transfers them to this user                  |   ●    |   ●    |         ●         | FR-WL-006    |
| Access removed           | whitelist entry deactivated                        |   –    |   –    |         ●         | FR-WL-001    |

The e-mail after a modification or extension is the booking confirmation of the change
(FR-NOTIF-001): same preference, its `.ics` updates the existing calendar event (FR-BOOK-006). It is
sent 60 s after the last change; a newer change replaces it, so changes in a row give one e-mail
(ADR-0017). All other notifications that are due at once are sent within seconds.

"●" e-mails are **critical** and are never replaced by push when the e-mail budget is exhausted;
they are deferred instead (FR-NOTIF-007). "only without push" e-mails go out when the user has push
on in the preferences but no registered push device; they are non-critical and respect the reserve
of FR-NOTIF-007 (ADR-0015, ADR-0017).

All texts exist in hu, en, de, fr, es and are rendered in the recipient's `profiles.locale`.

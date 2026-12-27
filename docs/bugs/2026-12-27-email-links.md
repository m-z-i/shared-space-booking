# Bug list 2026-12-27 – e-mail links

Reported by the owner; branch `mzi/bugfix-email-links`. Source of truth for this batch.

## 1. E-mails show a raw URL instead of a labelled link

- Requirement: FR-NOTIF-001 (also the e-mail fallbacks of FR-NOTIF-002, FR-NOTIF-003, FR-NOTIF-008)
- Steps: book a resource with e-mail confirmations on → open the confirmation e-mail.
- Expected: a short hint saying what the link is for, then a link with readable text, in the
  recipient's language (all 5 locales). Owner-approved wording (en):

  | E-mail                                | Hint                                                | Link text                 |
  | ------------------------------------- | --------------------------------------------------- | ------------------------- |
  | booking_confirmation, booking_updated | To modify or cancel the reservation, use this link. | Go to reservation details |
  | reminder                              | To modify or cancel the reservation, use this link. | Go to reservation details |
  | checkin_prompt                        | To check in, use this link.                         | Go to reservation details |
  | cancelled_by_admin                    | –                                                   | View my reservations      |
  | reservations_transferred              | –                                                   | View my reservations      |
  | waitlist_offer                        | To accept or decline the offer, use this link.      | Go to the offer           |
  | access_removed                        | –                                                   | Open the app              |

- Actual: the body ends with `<br><br><a href="URL">URL</a>` – the raw URL as link text and no
  explanation.
- Area: `supabase/functions/dispatch-notifications/index.ts`, `supabase/functions/_shared/messages.ts`,
  `supabase/functions/_shared/i18n/<lng>/notifications.json`, Vitest for `_shared`.
- Status: fixed

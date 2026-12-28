// Pure decisions of the notification dispatcher (ADR-0009, FR-NOTIF-*). No I/O: unit-tested with Vitest.
import { emailButton, emailParagraph } from './email-layout.ts';
import { escapeHtml, formatPeriod, formatTime, type Locale, type Template } from './messages.ts';

/** The JSON the service worker shows (src/lib/push-notification.ts, FR-PWA-004). */
export function pushPayload(
  template: Template,
  message: { title: string; body: string; action?: string },
  ids: { rowId: number; reservationId: string | null; entryId?: unknown },
): Record<string, unknown> {
  return {
    type: template,
    title: message.title,
    body: message.body,
    url: pushUrl(template, ids),
    tag: `${template}:${ids.reservationId ?? (typeof ids.entryId === 'string' ? ids.entryId : ids.rowId)}`,
    reservationId: ids.reservationId,
    ...(template === 'checkin_prompt' && message.action && ids.reservationId
      ? { actions: [{ action: 'checkin', title: message.action }] }
      : {}),
  };
}

export type Delivery = 'push' | 'email' | 'defer' | 'drop';

/** FR-NOTIF-007: the last e-mails of the daily budget are kept for critical e-mails. */
export const EMAIL_CRITICAL_RESERVE = 20;

/** Push notifications that go by e-mail when the user has no push device (ADR-0015). */
const EMAIL_FALLBACK = new Set(['waitlist_offer', 'reminder', 'checkin_prompt']);

/**
 * How to deliver one outbox row.
 * - E-mail within the daily budget is sent; non-critical e-mails leave the last
 *   EMAIL_CRITICAL_RESERVE sends to critical ones. Past it, critical e-mails wait for the next
 *   day and others fall back to push (FR-NOTIF-007).
 * - Push goes to every device; a waitlist offer, reminder or check-in prompt whose user has no
 *   device goes by e-mail instead (FR-NOTIF-002, FR-NOTIF-003, FR-NOTIF-008). Without a device or budget the row is dropped.
 */
export function chooseDelivery(row: {
  channel: 'push' | 'email';
  critical: boolean;
  template: string;
  emailBudgetLeft: number;
  pushDevices: number;
}): Delivery {
  const emailLeft = row.critical ? row.emailBudgetLeft : row.emailBudgetLeft - EMAIL_CRITICAL_RESERVE;
  if (row.channel === 'push') {
    if (row.pushDevices > 0) return 'push';
    return EMAIL_FALLBACK.has(row.template) && emailLeft > 0 ? 'email' : 'drop';
  }
  if (emailLeft > 0) return 'email';
  if (row.critical) return 'defer';
  return row.pushDevices > 0 ? 'push' : 'drop';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where tapping a push notification leads (FR-PWA-004): "My reservations" with the reservation
 * highlighted, or for a waitlist offer the offer with Accept / Decline (FR-NOTIF-008).
 */
export function pushUrl(template: Template, ids: { reservationId?: string | null; entryId?: unknown } = {}): string {
  if (template === 'access_removed') return '/';
  if (template === 'waitlist_offer') {
    return typeof ids.entryId === 'string' && UUID.test(ids.entryId)
      ? `/reservations?offer=${ids.entryId}`
      : '/reservations';
  }
  return ids.reservationId && UUID.test(ids.reservationId)
    ? `/reservations?highlight=${ids.reservationId}`
    : '/reservations';
}

/** The app link in an e-mail: the same page a push tap opens (FR-NOTIF-003, FR-PWA-004). */
export function emailLink(
  appUrl: string,
  template: Template,
  ids: { reservationId?: string | null; entryId?: unknown },
): string {
  return appUrl.replace(/\/+$/, '') + pushUrl(template, ids);
}

/**
 * E-mail HTML body: the rendered (already escaped) text, a hint saying what the link is for and the
 * link with readable text instead of the raw URL (FR-NOTIF-001).
 */
export function emailBody(message: { body: string; hint?: string; link?: string }, href: string): string {
  const hint = message.hint ? emailParagraph(message.hint, true) : '';
  return emailParagraph(message.body) + hint + emailButton(href, message.link ?? escapeHtml(href));
}

/** Parse a Postgres tstzrange text such as `["2026-12-23 09:00:00+00","2026-12-23 10:00:00+00")`. */
export function parsePgRange(value: string): { start: Date; end: Date } | null {
  const match = /^[[(]"?([^",]+)"?,"?([^",]+)"?[\])]$/.exec(value);
  if (!match?.[1] || !match[2]) return null;
  const toDate = (s: string) =>
    new Date(
      s
        .trim()
        .replace(' ', 'T')
        .replace(/([+-]\d{2})$/, '$1:00'),
    );
  const start = toDate(match[1]);
  const end = toDate(match[2]);
  return Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) ? null : { start, end };
}

/** Texts for a waitlist offer: the free period and the answer deadline (FR-NOTIF-008). */
export function waitlistOfferVars(
  payload: Record<string, unknown>,
  resource: string,
  locale: Locale,
  timeZone: string,
): Record<string, string> | null {
  const date = (value: unknown) => (typeof value === 'string' ? new Date(value) : new Date(Number.NaN));
  const start = date(payload.startsAt);
  const end = date(payload.endsAt);
  const expires = date(payload.expiresAt);
  if ([start, end, expires].some((d) => Number.isNaN(d.getTime()))) return null;
  return {
    resource,
    time: formatPeriod(start, end, locale, timeZone),
    deadline: formatTime(expires, locale, timeZone),
  };
}

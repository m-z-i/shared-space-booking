// What a push message shows and where a tap leads (FR-PWA-004). Pure: used by the service worker
// (src/sw.ts) and unit-tested. The payload comes from the dispatch-notifications Edge Function.

export type PushAction = { action: string; title: string };

export type PushPayload = {
  type?: string;
  title?: string;
  body?: string;
  url?: string;
  reservationId?: string | null;
  /** Replaces an earlier notification about the same thing (e.g. `reminder:<id>`). */
  tag?: string;
  actions?: PushAction[];
};

export type NotificationData = { url: string; checkInUrl?: string };

export type ShownNotification = {
  title: string;
  body: string;
  tag?: string;
  actions: PushAction[];
  data: NotificationData;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIONS = new Set(['checkin']);

/** Only same-origin relative paths are allowed as click targets. */
export function safeUrl(url: unknown): string {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/';
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export function toNotification(payload: PushPayload, fallbackTitle: string): ShownNotification {
  const reservationId =
    typeof payload.reservationId === 'string' && UUID.test(payload.reservationId) ? payload.reservationId : null;
  const actions = (Array.isArray(payload.actions) ? payload.actions : [])
    .filter((a) => ACTIONS.has(text(a.action)) && text(a.title) !== '' && reservationId !== null)
    .map((a) => ({ action: a.action, title: a.title.slice(0, 40) }));
  const tag = text(payload.tag) || (reservationId ? `${text(payload.type) || 'info'}:${reservationId}` : '');
  return {
    title: text(payload.title) || fallbackTitle,
    body: text(payload.body),
    ...(tag ? { tag } : {}),
    actions,
    data: {
      url: safeUrl(payload.url),
      ...(reservationId && actions.length ? { checkInUrl: `/reservations?checkin=${reservationId}` } : {}),
    },
  };
}

/** Sent by the service worker to an open window when a notification is tapped (FR-NOTIF-008). */
export type NotificationClickMessage = { type: 'NOTIFICATION_CLICK'; url: string };

export function notificationClickMessage(url: string): NotificationClickMessage {
  return { type: 'NOTIFICATION_CLICK', url: safeUrl(url) };
}

/** The page to show for a message from the service worker, or null when it is not a tap. */
export function parseNotificationClick(data: unknown): string | null {
  const d = (data ?? {}) as Partial<NotificationClickMessage>;
  return d.type === 'NOTIFICATION_CLICK' && typeof d.url === 'string' ? safeUrl(d.url) : null;
}

/** Where a tap leads: the action's page ("Check in") or the notification's page. */
export function clickTarget(data: unknown, action: string): string {
  const d = (data ?? {}) as Partial<NotificationData>;
  if (action === 'checkin' && typeof d.checkInUrl === 'string') return safeUrl(d.checkInUrl);
  return safeUrl(d.url);
}

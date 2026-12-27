// Push availability on this device and preference values (FR-NOTIF-005, FR-NOTIF-006). Pure.

export const REMINDER_MINUTES = [15, 30, 60] as const;
export type ReminderMinutes = (typeof REMINDER_MINUTES)[number];

export const isReminderMinutes = (value: number): value is ReminderMinutes =>
  (REMINDER_MINUTES as readonly number[]).includes(value);

export type BrowserPushInfo = {
  serviceWorker: boolean;
  pushManager: boolean;
  vapidKey: string | undefined;
  ios: boolean;
  standalone: boolean;
  permission: NotificationPermission | 'unsupported';
};

/**
 * - `ready`: push can be turned on here;
 * - `needsInstall`: iPhone/iPad Safari – push works only from the Home Screen app (iOS 16.4+);
 * - `blocked`: the user blocked notifications for this site in the browser;
 * - `unsupported`: no push in this browser, or push is not configured for the app.
 */
export type PushAvailability = 'ready' | 'needsInstall' | 'blocked' | 'unsupported';

export function pushAvailability(info: BrowserPushInfo): PushAvailability {
  if (info.ios && !info.standalone) return 'needsInstall';
  if (!info.serviceWorker || !info.pushManager || info.permission === 'unsupported' || !info.vapidKey) {
    return 'unsupported';
  }
  return info.permission === 'denied' ? 'blocked' : 'ready';
}

/**
 * Push after installing the app (FR-NOTIF-005), only in the installed app and when this device
 * does not receive push yet:
 * - `prompt`: first launch, permission not decided and not asked before → "Turn on" / "Not now";
 * - `resubscribe`: permission already granted (re-install) and push still on → subscribe silently.
 * A user who turned push off is never subscribed again without their tap.
 */
export function pushOptIn(
  info: BrowserPushInfo,
  state: { asked: boolean; notifyPush: boolean; thisDevice: boolean },
): 'prompt' | 'resubscribe' | null {
  if (!info.standalone || state.thisDevice || pushAvailability(info) !== 'ready') return null;
  if (info.permission === 'granted') return state.notifyPush ? 'resubscribe' : null;
  return state.asked ? null : 'prompt';
}

/** iPhone, iPod and iPad (iPadOS reports itself as a Mac with touch). */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1);
}

/** VAPID public key (base64url) as the bytes `pushManager.subscribe` expects. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

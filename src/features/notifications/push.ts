// Browser push APIs for this device (FR-NOTIF-005). Thin wrapper; decisions live in model.ts.
import { env } from '@/lib/env';
import { base64UrlToBytes, isIosDevice, type BrowserPushInfo } from './model';

export class PushPermissionError extends Error {
  constructor() {
    super('push_permission_denied');
    this.name = 'PushPermissionError';
  }
}

export function browserPushInfo(): BrowserPushInfo {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    serviceWorker: 'serviceWorker' in navigator,
    pushManager: typeof window !== 'undefined' && 'PushManager' in window,
    vapidKey: env?.VITE_VAPID_PUBLIC_KEY,
    ios: isIosDevice(nav.userAgent, nav.maxTouchPoints),
    standalone:
      nav.standalone === true ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches),
    permission: typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  };
}

/** This browser's push subscription, if any. */
export async function deviceSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Ask for permission (only after the user's tap, unless already granted) and subscribe this browser. */
export async function subscribeDevice(): Promise<PushSubscriptionJSON> {
  const vapidKey = env?.VITE_VAPID_PUBLIC_KEY;
  if (!vapidKey) throw new Error('push_not_configured');
  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission !== 'granted') throw new PushPermissionError();
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(vapidKey),
    }));
  return subscription.toJSON();
}

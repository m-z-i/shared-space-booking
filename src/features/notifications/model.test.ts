import { describe, expect, it } from 'vitest';
import {
  base64UrlToBytes,
  isIosDevice,
  isReminderMinutes,
  pushAvailability,
  pushOptIn,
  type BrowserPushInfo,
} from './model';

const browser: BrowserPushInfo = {
  serviceWorker: true,
  pushManager: true,
  vapidKey: 'key',
  ios: false,
  standalone: false,
  permission: 'default',
};

describe('notifications model', () => {
  it('[FR-NOTIF-005] push is offered only where the browser can receive it', () => {
    expect(pushAvailability(browser)).toBe('ready');
    expect(pushAvailability({ ...browser, permission: 'granted' })).toBe('ready');
    expect(pushAvailability({ ...browser, permission: 'denied' })).toBe('blocked');
    expect(pushAvailability({ ...browser, pushManager: false })).toBe('unsupported');
    expect(pushAvailability({ ...browser, vapidKey: undefined })).toBe('unsupported');
    expect(pushAvailability({ ...browser, permission: 'unsupported' })).toBe('unsupported');
  });

  it('[FR-NOTIF-005] on iPhone and iPad push needs the Home Screen app', () => {
    expect(pushAvailability({ ...browser, ios: true, pushManager: false })).toBe('needsInstall');
    expect(pushAvailability({ ...browser, ios: true, standalone: true })).toBe('ready');
    expect(isIosDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
    expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isIosDevice('Mozilla/5.0 (Linux; Android 15; Pixel 7)', 5)).toBe(false);
  });

  it('[FR-NOTIF-005] decodes the VAPID public key', () => {
    expect(Array.from(base64UrlToBytes('AQID_-8'))).toEqual([1, 2, 3, 255, 239]);
  });

  it('[FR-NOTIF-006] reminder lead times are 15, 30 or 60 minutes', () => {
    expect([15, 30, 60].every(isReminderMinutes)).toBe(true);
    expect(isReminderMinutes(45)).toBe(false);
  });

  it('[FR-NOTIF-005] the installed app asks once on its first launch', () => {
    const installed = { ...browser, standalone: true };
    const fresh = { asked: false, notifyPush: true, thisDevice: false };
    expect(pushOptIn(installed, fresh)).toBe('prompt');
    expect(pushOptIn(installed, { ...fresh, asked: true })).toBeNull();
    expect(pushOptIn(browser, fresh)).toBeNull();
    expect(pushOptIn({ ...installed, permission: 'denied' }, fresh)).toBeNull();
    expect(pushOptIn({ ...installed, vapidKey: undefined }, fresh)).toBeNull();
    expect(pushOptIn(installed, { ...fresh, thisDevice: true })).toBeNull();
  });

  it('[FR-NOTIF-005] a re-installed app subscribes again silently while push stays on', () => {
    const granted = { ...browser, standalone: true, permission: 'granted' as const };
    expect(pushOptIn(granted, { asked: true, notifyPush: true, thisDevice: false })).toBe('resubscribe');
    expect(pushOptIn(granted, { asked: false, notifyPush: true, thisDevice: false })).toBe('resubscribe');
    expect(pushOptIn(granted, { asked: false, notifyPush: false, thisDevice: false })).toBeNull();
    expect(pushOptIn(granted, { asked: false, notifyPush: true, thisDevice: true })).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import {
  installKind,
  installPopupKind,
  isIphoneSafari,
  isPhone,
  mayShowAgain,
  NEW_INSTALL_STATE,
  parseInstallState,
  type InstallDevice,
} from './model';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 22, 10);
const android: InstallDevice = { phone: true, standalone: false, canPrompt: true, iosSafari: false };
const iphone: InstallDevice = { phone: true, standalone: false, canPrompt: false, iosSafari: true };
const second = { ...NEW_INSTALL_STATE, visits: 2 };

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

describe('install popup rules', () => {
  it('[FR-PWA-005] phones get the browser dialog on Android and the steps on iPhone Safari', () => {
    expect(installKind(android)).toBe('prompt');
    expect(installKind(iphone)).toBe('ios');
    expect(installKind({ ...android, canPrompt: false })).toBeNull();
  });

  it('[FR-PWA-005] never when installed, on tablets or desktops', () => {
    expect(installKind({ ...android, standalone: true })).toBeNull();
    expect(installKind({ ...iphone, phone: false })).toBeNull();
    expect(isPhone(true, 390)).toBe(true);
    expect(isPhone(true, 744)).toBe(false);
    expect(isPhone(false, 390)).toBe(false);
  });

  it('[FR-PWA-005] only on the home screen and from the second visit', () => {
    expect(installPopupKind(iphone, second, NOW, true)).toBe('ios');
    expect(installPopupKind(iphone, { ...second, visits: 1 }, NOW, true)).toBeNull();
    expect(installPopupKind(iphone, second, NOW, false)).toBeNull();
  });

  it('[BR-025] waits 30 days after a dismissal, stops after 3 and after installing', () => {
    const dismissed = { ...second, dismissals: 1, lastDismissedAt: NOW - 29 * DAY };
    expect(mayShowAgain(dismissed, NOW)).toBe(false);
    expect(mayShowAgain({ ...dismissed, lastDismissedAt: NOW - 30 * DAY }, NOW)).toBe(true);
    expect(mayShowAgain({ ...dismissed, dismissals: 3, lastDismissedAt: NOW - 90 * DAY }, NOW)).toBe(false);
    expect(mayShowAgain({ ...second, installed: true }, NOW)).toBe(false);
  });

  it('[FR-PWA-005] recognises iPhone Safari, not other iOS browsers', () => {
    expect(isIphoneSafari(IPHONE_SAFARI)).toBe(true);
    expect(isIphoneSafari(IPHONE_SAFARI.replace('Version/18.0', 'CriOS/131.0'))).toBe(false);
    expect(isIphoneSafari(`${IPHONE_SAFARI} Instagram 300.0`)).toBe(false);
    expect(isIphoneSafari('Mozilla/5.0 (Linux; Android 15; Pixel 7) Chrome/131.0 Mobile Safari/537.36')).toBe(false);
  });

  it('[BR-025] reads stored state defensively', () => {
    expect(parseInstallState(null)).toEqual(NEW_INSTALL_STATE);
    expect(parseInstallState('not json')).toEqual(NEW_INSTALL_STATE);
    expect(parseInstallState('{"visits":3,"dismissals":1,"lastDismissedAt":5,"installed":true}')).toEqual({
      visits: 3,
      dismissals: 1,
      lastDismissedAt: 5,
      installed: true,
    });
  });
});

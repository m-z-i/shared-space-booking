// Install popup state on this device (FR-PWA-005, BR-025). Small: loaded with the app shell,
// because the browser's install event fires early; the popup itself is loaded on demand.
import { useSyncExternalStore } from 'react';
import {
  installKind,
  installPopupKind,
  isIphoneSafari,
  isPhone,
  parseInstallState,
  type InstallKind,
  type InstallState,
} from './model';

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const STATE_KEY = 'ssb.install.v1';
const VISIT_KEY = 'ssb.install.visit';

let promptEvent: BeforeInstallPromptEvent | null = null;
let captured = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function loadInstallState(): InstallState {
  try {
    return parseInstallState(localStorage.getItem(STATE_KEY));
  } catch {
    return parseInstallState(null);
  }
}

export function saveInstallState(state: InstallState) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Storage blocked: the popup then follows the defaults.
  }
  notify();
}

export function recordDismissal(now = Date.now()) {
  const state = loadInstallState();
  saveInstallState({ ...state, dismissals: state.dismissals + 1, lastDismissedAt: now });
}

export function recordInstalled() {
  promptEvent = null;
  saveInstallState({ ...loadInstallState(), installed: true });
}

export const installPromptEvent = () => promptEvent;

/** Call once at start-up: counts the visit and keeps the browser's install event for later. */
export function captureInstallPrompt() {
  if (captured) return;
  captured = true;
  try {
    if (!sessionStorage.getItem(VISIT_KEY)) {
      sessionStorage.setItem(VISIT_KEY, '1');
      const state = loadInstallState();
      saveInstallState({ ...state, visits: state.visits + 1 });
    }
  } catch {
    // Storage blocked: visits are not counted, so the popup is not shown.
  }
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // shown later by our popup, not as the browser's mini-infobar
    promptEvent = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', recordInstalled);
}

function device() {
  const nav = navigator as Navigator & { standalone?: boolean };
  const media = (query: string) => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  return {
    phone: isPhone(media('(pointer: coarse)'), Math.min(window.screen.width, window.screen.height)),
    standalone: nav.standalone === true || media('(display-mode: standalone)'),
    canPrompt: promptEvent !== null,
    iosSafari: isIphoneSafari(nav.userAgent),
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Which popup to show now, if any (FR-PWA-005). Re-evaluated when the install state changes. */
export function useInstallPopup(onHome: boolean): InstallKind | null {
  return useSyncExternalStore(
    subscribe,
    () => installPopupKind(device(), loadInstallState(), Date.now(), onHome),
    () => null,
  );
}

/** How this device can install the app right now, if at all; for the profile button (FR-PWA-005). */
export function useInstallKind(): InstallKind | null {
  return useSyncExternalStore(
    subscribe,
    () => installKind(device()),
    () => null,
  );
}

/**
 * Open the browser's install dialog. Declining does not count as a popup dismissal (BR-025);
 * accepting ends the popup for good. Returns false when the browser offers no dialog.
 */
export async function promptInstall(): Promise<boolean> {
  const event = promptEvent;
  if (!event) return false;
  await event.prompt();
  const { outcome } = await event.userChoice;
  if (outcome === 'accepted') recordInstalled();
  return true;
}

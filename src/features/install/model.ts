// Install popup on phones: when it may be shown (FR-PWA-005, BR-025). Pure.

/** BR-025: after a dismissal the popup waits this long, and stops after this many dismissals. */
export const INSTALL_WAIT_DAYS = 30;
export const INSTALL_MAX_DISMISSALS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Per device, in local storage. A visit is one browser session of the app. */
export type InstallState = {
  visits: number;
  dismissals: number;
  lastDismissedAt: number | null;
  installed: boolean;
};

export const NEW_INSTALL_STATE: InstallState = { visits: 0, dismissals: 0, lastDismissedAt: null, installed: false };

export type InstallDevice = {
  /** Touch screen with a short side of a phone, not a tablet. */
  phone: boolean;
  /** Already running from the home screen. */
  standalone: boolean;
  /** The browser offered its own install dialog (`beforeinstallprompt`, Android). */
  canPrompt: boolean;
  /** iPhone Safari, which adds apps to the Home Screen from its Share menu. */
  iosSafari: boolean;
};

/** `prompt`: the browser's install dialog; `ios`: Share → Add to Home Screen steps. */
export type InstallKind = 'prompt' | 'ios';

export function installKind(device: InstallDevice): InstallKind | null {
  if (!device.phone || device.standalone) return null;
  if (device.canPrompt) return 'prompt';
  return device.iosSafari ? 'ios' : null;
}

/** BR-025: never again after installing or the last allowed dismissal; otherwise wait after each. */
export function mayShowAgain(state: InstallState, now: number): boolean {
  if (state.installed || state.dismissals >= INSTALL_MAX_DISMISSALS) return false;
  return state.lastDismissedAt === null || now - state.lastDismissedAt >= INSTALL_WAIT_DAYS * DAY_MS;
}

/** FR-PWA-005: on the home screen of a phone browser, from the second visit on. */
export function installPopupKind(
  device: InstallDevice,
  state: InstallState,
  now: number,
  onHome: boolean,
): InstallKind | null {
  if (!onHome || state.visits < 2 || !mayShowAgain(state, now)) return null;
  return installKind(device);
}

/** A phone: touch first and a short side below a small tablet's (iPad mini: 744 px). */
export function isPhone(coarsePointer: boolean, shortSide: number): boolean {
  return coarsePointer && shortSide < 600;
}

/** Safari on iPhone; other iOS browsers and in-app browsers are left out. */
export function isIphoneSafari(userAgent: string): boolean {
  return (
    /iPhone|iPod/.test(userAgent) &&
    userAgent.includes('Safari/') &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram/.test(userAgent)
  );
}

export function parseInstallState(raw: string | null): InstallState {
  try {
    const value = raw ? (JSON.parse(raw) as Partial<InstallState>) : {};
    return {
      visits: typeof value.visits === 'number' ? value.visits : 0,
      dismissals: typeof value.dismissals === 'number' ? value.dismissals : 0,
      lastDismissedAt: typeof value.lastDismissedAt === 'number' ? value.lastDismissedAt : null,
      installed: value.installed === true,
    };
  } catch {
    return NEW_INSTALL_STATE;
  }
}

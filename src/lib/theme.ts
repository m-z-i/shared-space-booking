/** Light, dark or the device setting (FR-PROF-003). Stored on this device and in the profile. */
export type Theme = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'ssb.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function storedTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(value) ? value : 'system';
  } catch {
    return 'system'; // storage blocked
  }
}

function deviceIsDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
}

let unwatch: (() => void) | null = null;

/** Apply a theme now, remember it on this device and follow the device while it is "system". */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  const update = () => root.classList.toggle('dark', theme === 'dark' || (theme === 'system' && deviceIsDark()));
  update();
  root.style.colorScheme = root.classList.contains('dark') ? 'dark' : 'light';

  unwatch?.();
  unwatch = null;
  if (theme === 'system' && typeof window.matchMedia === 'function') {
    const media = window.matchMedia(DARK_QUERY);
    const onChange = () => {
      update();
      root.style.colorScheme = root.classList.contains('dark') ? 'dark' : 'light';
    };
    media.addEventListener('change', onChange);
    unwatch = () => media.removeEventListener('change', onChange);
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // storage blocked: the theme still applies for this visit
  }
}

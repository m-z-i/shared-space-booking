import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, storedTheme, THEME_STORAGE_KEY } from './theme';

function mockDeviceDark(matches: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    get matches() {
      return matches;
    },
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  vi.stubGlobal('matchMedia', () => media);
  return {
    change(next: boolean) {
      matches = next;
      listeners.forEach((fn) => fn());
    },
  };
}

describe('theme', () => {
  afterEach(() => {
    applyTheme('light');
    localStorage.removeItem(THEME_STORAGE_KEY);
    vi.unstubAllGlobals();
  });

  it('[FR-PROF-003] dark mode sets the dark class and remembers the choice', () => {
    applyTheme('dark');

    expect(document.documentElement).toHaveClass('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(storedTheme()).toBe('dark');
  });

  it('[FR-PROF-003] light mode removes the dark class', () => {
    applyTheme('dark');
    applyTheme('light');

    expect(document.documentElement).not.toHaveClass('dark');
    expect(storedTheme()).toBe('light');
  });

  it('[FR-PROF-003] "system" follows the device setting, also when it changes', () => {
    const device = mockDeviceDark(true);
    applyTheme('system');
    expect(document.documentElement).toHaveClass('dark');

    device.change(false);
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('[FR-PROF-003] defaults to the device setting when nothing valid is stored', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'purple');
    expect(storedTheme()).toBe('system');
  });
});

import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { PwaUpdatePrompt } from './PwaUpdatePrompt';

const sw = vi.hoisted(() => ({
  needRefresh: false,
  setNeedRefresh: vi.fn(),
  updateServiceWorker: vi.fn(() => Promise.resolve()),
}));

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [sw.needRefresh, sw.setNeedRefresh],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: sw.updateServiceWorker,
  }),
}));

describe('PwaUpdatePrompt', () => {
  it('[FR-PWA-003] stays hidden while no new version is waiting', () => {
    sw.needRefresh = false;
    renderWithProviders(<PwaUpdatePrompt />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('[FR-PWA-003] offers "Reload" for a new version instead of mixing versions', async () => {
    sw.needRefresh = true;
    renderWithProviders(<PwaUpdatePrompt />);

    expect(screen.getByRole('status')).toHaveTextContent(/new version/i);
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(sw.updateServiceWorker).toHaveBeenCalledWith(true);

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(sw.setNeedRefresh).toHaveBeenCalledWith(false);
  });
});

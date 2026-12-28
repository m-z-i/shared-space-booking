import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  useRouterState,
} from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { notificationClickMessage } from '@/lib/push-notification';
import { createTestQueryClient } from '@/test/render';
import { useNotificationClickRefresh } from './use-notification-click-refresh';

const OFFER = '30000000-0000-4000-8000-000000000001';

function Page() {
  useNotificationClickRefresh();
  const href = useRouterState({ select: (s) => s.location.href });
  const { data } = useQuery({ queryKey: ['waitlist', 'mine'], queryFn: fetchWaitlist, staleTime: Infinity });
  return (
    <p>
      {href} {data}
    </p>
  );
}

let status = 'waiting';
const fetchWaitlist = vi.fn(() => Promise.resolve(status));

function setup() {
  const container = new EventTarget();
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container });
  const root = createRootRoute({ component: Page });
  const routes = ['/', '/reservations'].map((path) => createRoute({ getParentRoute: () => root, path }));
  const router = createRouter({
    routeTree: root.addChildren(routes),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return (data: unknown) => act(() => void container.dispatchEvent(new MessageEvent('message', { data })));
}

describe('tapped notification in an open window', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'serviceWorker');
    status = 'waiting';
  });

  it('[FR-NOTIF-008] fetches the shown data again and opens the offer', async () => {
    const send = setup();
    expect(await screen.findByText('/ waiting')).toBeInTheDocument();

    status = 'offered';
    send(notificationClickMessage(`/reservations?offer=${OFFER}`));

    await waitFor(() => expect(screen.getByText(`/reservations?offer=${OFFER} offered`)).toBeInTheDocument());
  });

  it('[FR-PWA-004] ignores other messages and foreign links', async () => {
    const send = setup();
    expect(await screen.findByText('/ waiting')).toBeInTheDocument();
    const calls = fetchWaitlist.mock.calls.length;

    status = 'offered';
    send({ type: 'SKIP_WAITING' });
    send({ type: 'NOTIFICATION_CLICK', url: 'https://evil.example/' });

    // A foreign link falls back to the start page: the data is refreshed, nothing else opens.
    await waitFor(() => expect(screen.getByText('/ offered')).toBeInTheDocument());
    expect(fetchWaitlist.mock.calls.length).toBe(calls + 1);
  });
});

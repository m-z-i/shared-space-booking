import { describe, expect, it } from 'vitest';
import {
  clickTarget,
  notificationClickMessage,
  parseNotificationClick,
  safeUrl,
  toNotification,
} from './push-notification';

const ID = '20000000-0000-4000-8000-000000000001';

describe('push notifications in the service worker', () => {
  it('[FR-PWA-004] shows the localized texts with a "Check in" action for the check-in prompt', () => {
    const shown = toNotification(
      {
        type: 'checkin_prompt',
        title: 'Check in now',
        body: 'Sauna is yours now.',
        url: '/reservations',
        reservationId: ID,
        tag: `checkin_prompt:${ID}`,
        actions: [{ action: 'checkin', title: 'Check in' }],
      },
      'Booking',
    );
    expect(shown).toEqual({
      title: 'Check in now',
      body: 'Sauna is yours now.',
      tag: `checkin_prompt:${ID}`,
      actions: [{ action: 'checkin', title: 'Check in' }],
      data: { url: '/reservations', checkInUrl: `/reservations?checkin=${ID}` },
    });
  });

  it('[FR-PWA-004] ignores unknown actions, foreign links and malformed ids', () => {
    const shown = toNotification(
      {
        title: '',
        url: 'https://evil.example.com',
        reservationId: 'x',
        actions: [
          { action: 'checkin', title: 'Check in' },
          { action: 'delete', title: 'Delete' },
        ],
      },
      'Booking',
    );
    expect(shown).toEqual({ title: 'Booking', body: '', actions: [], data: { url: '/' } });
    expect(safeUrl('//evil.example.com')).toBe('/');
  });

  it('[FR-PWA-004] a tap opens the reservation page; "Check in" opens it with the check-in request', () => {
    const data = { url: '/reservations', checkInUrl: `/reservations?checkin=${ID}` };
    expect(clickTarget(data, '')).toBe('/reservations');
    expect(clickTarget(data, 'checkin')).toBe(`/reservations?checkin=${ID}`);
    expect(clickTarget(null, 'checkin')).toBe('/');
  });

  it('[FR-NOTIF-008] tells an open window which page a tap opens, same-origin only', () => {
    const message = notificationClickMessage(`/reservations?offer=${ID}`);
    expect(parseNotificationClick(message)).toBe(`/reservations?offer=${ID}`);
    expect(parseNotificationClick({ type: 'NOTIFICATION_CLICK', url: '//evil.example.com' })).toBe('/');
    expect(parseNotificationClick({ type: 'SKIP_WAITING' })).toBeNull();
    expect(parseNotificationClick(null)).toBeNull();
  });
});

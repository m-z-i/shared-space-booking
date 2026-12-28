import { describe, expect, it } from 'vitest';
import {
  chooseDelivery,
  EMAIL_CRITICAL_RESERVE,
  emailBody,
  emailLink,
  parsePgRange,
  pushPayload,
  pushUrl,
  waitlistOfferVars,
} from './dispatch.ts';
import { icsEvent, render } from './messages.ts';

const row = { channel: 'email' as const, critical: false, template: 'booking_confirmation', pushDevices: 1 };

describe('notification dispatcher', () => {
  it('[FR-NOTIF-007] sends e-mail within the budget; past it critical e-mails wait, others go by push', () => {
    expect(chooseDelivery({ ...row, emailBudgetLeft: EMAIL_CRITICAL_RESERVE + 1 })).toBe('email');
    expect(chooseDelivery({ ...row, emailBudgetLeft: 0 })).toBe('push');
    expect(chooseDelivery({ ...row, emailBudgetLeft: 0, pushDevices: 0 })).toBe('drop');
    expect(chooseDelivery({ ...row, template: 'cancelled_by_admin', critical: true, emailBudgetLeft: 0 })).toBe(
      'defer',
    );
  });

  it('[FR-NOTIF-007] keeps the last 20 e-mails of the day for critical ones', () => {
    expect(EMAIL_CRITICAL_RESERVE).toBe(20);
    expect(chooseDelivery({ ...row, emailBudgetLeft: 20 })).toBe('push');
    expect(chooseDelivery({ ...row, emailBudgetLeft: 20, pushDevices: 0 })).toBe('drop');
    expect(chooseDelivery({ ...row, template: 'cancelled_by_admin', critical: true, emailBudgetLeft: 1 })).toBe(
      'email',
    );
  });

  it('[FR-NOTIF-002] a reminder without a push device goes by e-mail, within the non-critical budget', () => {
    const reminder = { ...row, channel: 'push' as const, template: 'reminder', pushDevices: 0 };
    expect(chooseDelivery({ ...reminder, emailBudgetLeft: 100 })).toBe('email');
    expect(chooseDelivery({ ...reminder, emailBudgetLeft: 20 })).toBe('drop');
    expect(chooseDelivery({ ...reminder, pushDevices: 2, emailBudgetLeft: 100 })).toBe('push');
  });

  it('[FR-NOTIF-005] push goes to the devices; without one it is dropped', () => {
    const push = { ...row, channel: 'push' as const, template: 'cancelled_by_admin', emailBudgetLeft: 10 };
    expect(chooseDelivery(push)).toBe('push');
    expect(chooseDelivery({ ...push, pushDevices: 0 })).toBe('drop');
  });

  it('[FR-NOTIF-003] a check-in prompt without a push device goes by e-mail, within the non-critical budget', () => {
    const prompt = { ...row, channel: 'push' as const, template: 'checkin_prompt', pushDevices: 0 };
    expect(chooseDelivery({ ...prompt, emailBudgetLeft: 100 })).toBe('email');
    expect(chooseDelivery({ ...prompt, emailBudgetLeft: 20 })).toBe('drop');
    expect(chooseDelivery({ ...prompt, pushDevices: 1, emailBudgetLeft: 100 })).toBe('push');
  });

  it('[FR-NOTIF-003] the e-mail links to the reservation in the app', () => {
    const id = '11111111-2222-4333-8444-555555555555';
    expect(emailLink('https://app.example.com/', 'checkin_prompt', { reservationId: id })).toBe(
      'https://app.example.com/reservations?highlight=' + id,
    );
    expect(emailLink('https://app.example.com', 'access_removed', {})).toBe('https://app.example.com/');
  });

  it('[FR-NOTIF-001] the e-mail link has readable text and says what it is for, not the raw URL', () => {
    const id = '11111111-2222-4333-8444-555555555555';
    const href = emailLink('https://app.example.com', 'booking_confirmation', { reservationId: id });
    const html = emailBody(render('booking_confirmation', 'en', { resource: 'Sauna', time: 'x' }, true), href);
    expect(html).toContain('To modify or cancel the reservation, use this link.');
    expect(html).toMatch(
      new RegExp(
        `<a href="https://app\\.example\\.com/reservations\\?highlight=${id}" style="[^"]+">Go to reservation details</a>`,
      ),
    );
    expect(html).not.toContain(`>${href}<`);

    const removed = emailBody(render('access_removed', 'en', {}, true), 'https://app.example.com/?a=1&b=2');
    expect(removed).toMatch(/<a href="https:\/\/app\.example\.com\/\?a=1&amp;b=2" style="[^"]+">Open the app<\/a>/);
  });

  it('[FR-NOTIF-001] every e-mailed notification has a localized link text in every language', () => {
    const templates = [
      'access_removed',
      'booking_confirmation',
      'booking_updated',
      'cancelled_by_admin',
      'checkin_prompt',
      'reminder',
      'reservations_transferred',
      'waitlist_offer',
    ] as const;
    for (const locale of ['hu', 'en', 'de', 'fr', 'es'] as const) {
      for (const template of templates) {
        expect(render(template, locale, {}).link, `${locale}/${template}`).toBeTruthy();
      }
    }
  });

  it('[FR-NOTIF-008] a waitlist offer whose devices are gone goes by e-mail', () => {
    const offer = { ...row, channel: 'push' as const, template: 'waitlist_offer', pushDevices: 0 };
    expect(chooseDelivery({ ...offer, emailBudgetLeft: 25 })).toBe('email');
    expect(chooseDelivery({ ...offer, emailBudgetLeft: 0 })).toBe('drop');
  });

  it('[FR-NOTIF-008] renders the offer with period and deadline in the user language', () => {
    const vars = waitlistOfferVars(
      {
        startsAt: '2026-12-23T09:00:00Z',
        endsAt: '2026-12-23T09:30:00Z',
        expiresAt: '2026-12-22T17:30:00Z',
      },
      'Futópad 1',
      'hu',
      'Europe/Budapest',
    );
    expect(vars).toMatchObject({ resource: 'Futópad 1', deadline: '18:30' });
    expect(vars?.time).toContain('10:00–10:30');
    expect(render('waitlist_offer', 'hu', vars ?? {}).body).toContain('18:30');
    expect(waitlistOfferVars({ startsAt: 'x' }, 'Sauna', 'en', 'Europe/Budapest')).toBeNull();
  });

  it('[FR-PWA-004] [FR-NOTIF-008] a tap opens the reservation or the waitlist offer on My reservations', () => {
    const id = '20000000-0000-4000-8000-000000000001';
    expect(pushUrl('reminder', { reservationId: id })).toBe('/reservations?highlight=' + id);
    expect(pushUrl('checkin_prompt', { reservationId: id })).toBe('/reservations?highlight=' + id);
    expect(pushUrl('waitlist_offer', { reservationId: null, entryId: id })).toBe('/reservations?offer=' + id);
    expect(pushUrl('reminder', { reservationId: '../admin' })).toBe('/reservations');
    expect(pushUrl('waitlist_offer')).toBe('/reservations');
    expect(pushUrl('access_removed', { reservationId: id })).toBe('/');
  });

  it('[FR-NOTIF-001] reads reservation periods from Postgres', () => {
    expect(parsePgRange('["2026-12-23 09:00:00+00","2026-12-23 10:00:00+00")')).toEqual({
      start: new Date('2026-12-23T09:00:00Z'),
      end: new Date('2026-12-23T10:00:00Z'),
    });
    expect(parsePgRange('empty')).toBeNull();
  });

  it('[FR-PWA-004] the check-in prompt carries a localized "Check in" action; other pushes do not', () => {
    const id = '20000000-0000-4000-8000-000000000001';
    const prompt = pushPayload(
      'checkin_prompt',
      { title: 'T', body: 'B', action: 'Einchecken' },
      { rowId: 7, reservationId: id },
    );
    expect(prompt).toMatchObject({
      url: `/reservations?highlight=${id}`,
      tag: `checkin_prompt:${id}`,
      reservationId: id,
      actions: [{ action: 'checkin', title: 'Einchecken' }],
    });
    expect(pushPayload('reminder', { title: 'T', body: 'B' }, { rowId: 7, reservationId: id })).not.toHaveProperty(
      'actions',
    );
    expect(pushPayload('access_removed', { title: 'T', body: 'B' }, { rowId: 7, reservationId: null }).tag).toBe(
      'access_removed:7',
    );
  });

  it('[FR-BOOK-010] the calendar update e-mail attaches the same UID with the new SEQUENCE', () => {
    const start = new Date('2026-12-24T16:00:00Z');
    const end = new Date('2026-12-24T17:30:00Z');
    const first = icsEvent({ uid: 'r1', start, end, summary: 'Sauna' }).split('\r\n');
    const update = icsEvent({ uid: 'r1', start, end, summary: 'Sauna', sequence: 3 }).split('\r\n');
    expect(first).toContain('SEQUENCE:0');
    expect(update).toContain('UID:r1@shared-space-booking');
    expect(update).toContain('SEQUENCE:3');
    expect(update).toContain('DTEND:20261224T173000Z');
  });

  it('[FR-BOOK-005] the calendar update e-mail exists in every language', () => {
    for (const locale of ['hu', 'en', 'de', 'fr', 'es'] as const) {
      const message = render('booking_updated', locale, { resource: 'Sauna', time: '24 Dec 17:00–18:30' });
      expect(message.subject).toContain('Sauna');
      expect(message.body).toContain('24 Dec 17:00–18:30');
    }
  });
});

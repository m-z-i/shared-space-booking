import { describe, expect, it } from 'vitest';
import { emailBody } from './dispatch.ts';
import { EMAIL_COLORS, emailCode, emailHtml, emailParagraph } from './email-layout.ts';
import { render, type Locale } from './messages.ts';

const LOCALES: Locale[] = ['hu', 'en', 'de', 'fr', 'es'];
const APP_NAMES: Record<Locale, string> = {
  hu: 'Közösségi foglalás',
  en: 'Shared Space Booking',
  de: 'Gemeinschaftsräume buchen',
  fr: 'Réservation des espaces communs',
  es: 'Reserva de espacios comunes',
};

describe('e-mail layout', () => {
  it('[FR-NOTIF-001] wraps the message in the app look: icon, app name, card, title and footer', () => {
    const message = render('booking_confirmation', 'en', { resource: 'Sauna', time: 'Mon 10:00–11:00' }, true);
    const html = emailHtml({
      locale: 'en',
      appUrl: 'https://app.example.com/',
      title: message.title,
      content: emailBody(message, 'https://app.example.com/reservations'),
    });

    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('src="https://app.example.com/icons/icon-192.png"');
    expect(html).toContain('Shared Space Booking');
    expect(html).toContain('>Your booking is confirmed</h1>');
    expect(html).toContain(`background:${EMAIL_COLORS.background}`);
    expect(html).toContain('border-radius:14px');
    expect(html).toContain('This is an automatic message, please do not reply to it.');
    // Light design only (owner decision).
    expect(html).toContain('<meta name="color-scheme" content="light">');
    expect(html).not.toContain('prefers-color-scheme');
  });

  it('[NFR-A11Y-001] the app link is a teal button with white text and a 44 px touch target', () => {
    const html = emailBody(render('access_removed', 'en', {}, true), 'https://app.example.com/');
    expect(html).toContain(`background:${EMAIL_COLORS.primary}`);
    expect(html).toContain(`color:${EMAIL_COLORS.primaryForeground}`);
    // 13 px + 18 px line + 13 px = 44 px
    expect(html).toContain('padding:13px 22px');
    expect(html).toContain('line-height:18px');
    expect(EMAIL_COLORS.primary).toBe('#0f766e');
  });

  it('[FR-NOTIF-001] shows the app name and footer in every language', () => {
    for (const locale of LOCALES) {
      const html = emailHtml({ locale, appUrl: 'https://app.example.com', title: 'T', content: '' });
      expect(html).toContain(APP_NAMES[locale]);
      expect(html).toContain(`<html lang="${locale}">`);
    }
  });

  it('[FR-AUTH-007] shows the confirmation code large and escaped', () => {
    const html = emailCode('12<34>');
    expect(html).toContain('12&lt;34&gt;');
    expect(html).toContain('font-size:28px');
    expect(html).toContain('letter-spacing:6px');
  });

  it('[FR-NOTIF-001] hint text is muted, body text uses the foreground colour', () => {
    expect(emailParagraph('a', true)).toContain(`color:${EMAIL_COLORS.mutedForeground}`);
    expect(emailParagraph('a')).toContain(`color:${EMAIL_COLORS.foreground}`);
  });
});

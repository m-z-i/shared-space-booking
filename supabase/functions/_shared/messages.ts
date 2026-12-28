import de from './i18n/de/notifications.json' with { type: 'json' };
import en from './i18n/en/notifications.json' with { type: 'json' };
import es from './i18n/es/notifications.json' with { type: 'json' };
import fr from './i18n/fr/notifications.json' with { type: 'json' };
import hu from './i18n/hu/notifications.json' with { type: 'json' };

export type Locale = 'hu' | 'en' | 'de' | 'fr' | 'es';
export type Template = keyof typeof en;
/**
 * `action`: label of a push action button, e.g. "Check in" (FR-PWA-004).
 * `hint` / `link`: in e-mails, what the app link is for and its text (FR-NOTIF-001).
 */
type Message = { subject: string; title: string; body: string; action?: string; hint?: string; link?: string };

const CATALOG: Record<Locale, Record<Template, Message>> = { hu, en, de, fr, es };
/** Fallback only; the complex timezone is `settings.timezone` (FR-ADM-003). */
export const DEFAULT_TIMEZONE = 'Europe/Budapest';

export function asLocale(value: unknown): Locale {
  return value === 'en' || value === 'de' || value === 'fr' || value === 'es' ? value : 'hu';
}

export function isTemplate(value: string): value is Template {
  return value in en;
}

/** Localized text from a `{ "hu": "...", "en": "..." }` JSON object (fallback hu → en). */
export function localized(value: unknown, locale: Locale): string {
  if (!value || typeof value !== 'object') return '';
  const v = value as Record<string, unknown>;
  for (const key of [locale, 'hu', 'en']) if (typeof v[key] === 'string' && v[key]) return v[key] as string;
  return '';
}

export function formatPeriod(start: Date, end: Date, locale: Locale, timeZone = DEFAULT_TIMEZONE): string {
  const date = new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const time = new Intl.DateTimeFormat(locale, { timeZone, hour: '2-digit', minute: '2-digit' });
  return `${date.format(start)} ${time.format(start)}–${time.format(end)}`;
}

export function formatTime(value: Date, locale: Locale, timeZone = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat(locale, { timeZone, hour: '2-digit', minute: '2-digit' }).format(value);
}

/** Fill `{{placeholders}}`; values are HTML-escaped for e-mail bodies. */
export function render(template: Template, locale: Locale, vars: Record<string, string>, escape = false): Message {
  const msg = CATALOG[locale][template];
  const fill = (s: string) =>
    s.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => {
      const value = vars[k] ?? '';
      return escape ? escapeHtml(value) : value;
    });
  return {
    subject: fill(msg.subject),
    title: fill(msg.title),
    body: fill(msg.body),
    ...(msg.action ? { action: fill(msg.action) } : {}),
    ...(msg.hint ? { hint: fill(msg.hint) } : {}),
    ...(msg.link ? { link: fill(msg.link) } : {}),
  };
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Minimal iCalendar event for the confirmation and update e-mails (FR-BOOK-006). The same `UID`
 * with a higher `SEQUENCE` makes calendar apps update the existing event (FR-BOOK-005, FR-BOOK-010).
 */
export function icsEvent(opts: { uid: string; start: Date; end: Date; summary: string; sequence?: number }): string {
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');
  const clean = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/([,;\\])/g, '\\$1');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//shared-space-booking//EN',
    'BEGIN:VEVENT',
    `UID:${opts.uid}@shared-space-booking`,
    `SEQUENCE:${Math.max(0, Math.trunc(opts.sequence ?? 0))}`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(opts.start)}`,
    `DTEND:${fmt(opts.end)}`,
    `SUMMARY:${clean(opts.summary)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

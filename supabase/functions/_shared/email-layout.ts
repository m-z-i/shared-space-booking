// E-mail layout in the app's look (FR-NOTIF-001, 10-ui-ux-guidelines "Branding"/"Design system").
// E-mail clients ignore <style> blocks, SVG and CSS variables: table layout, inline styles, hex values
// of the light tokens in src/index.css, and the hosted PNG app icon. Light design only (owner decision).
import de from './i18n/de/email.json' with { type: 'json' };
import en from './i18n/en/email.json' with { type: 'json' };
import es from './i18n/es/email.json' with { type: 'json' };
import fr from './i18n/fr/email.json' with { type: 'json' };
import hu from './i18n/hu/email.json' with { type: 'json' };
import { escapeHtml, type Locale } from './messages.ts';

const CHROME: Record<Locale, { appName: string; footer: string }> = { hu, en, de, fr, es };

/** Light tokens of src/index.css converted from OKLCH to hex. */
export const EMAIL_COLORS = {
  background: '#f7fbfa',
  card: '#ffffff',
  foreground: '#121921',
  mutedForeground: '#5c646f',
  border: '#e0e5eb',
  secondary: '#ebf4f2',
  primary: '#0f766e', // white text 5.5:1 (NFR-A11Y-001)
  primaryForeground: '#ffffff',
} as const;

const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
const c = EMAIL_COLORS;

/** A paragraph of already escaped text. */
export function emailParagraph(html: string, muted = false): string {
  return `<p style="margin:0 0 16px;font-size:${muted ? 14 : 16}px;line-height:1.5;color:${
    muted ? c.mutedForeground : c.foreground
  }">${html}</p>`;
}

/** The app link as a teal button, at least 44 px high (NFR-A11Y-001). `text` is already escaped. */
export function emailButton(href: string, text: string): string {
  const url = escapeHtml(href);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 0"><tr>
<td style="border-radius:10px;background:${c.primary}"><a href="${url}" style="display:inline-block;padding:13px 22px;min-height:18px;font-family:${FONT};font-size:16px;font-weight:600;line-height:18px;color:${c.primaryForeground};text-decoration:none;border-radius:10px">${text}</a></td>
</tr></table>`;
}

/** A one-time code, large and spaced so it is easy to read and type. */
export function emailCode(code: string): string {
  return `<p style="margin:0 0 16px;padding:14px 16px;border-radius:10px;background:${c.secondary};text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:28px;font-weight:700;letter-spacing:6px;color:${c.foreground}">${escapeHtml(code)}</p>`;
}

/**
 * Full HTML document: app icon and name, a white rounded card with the title and `content`
 * (already escaped HTML from the helpers above) and a muted footer.
 */
export function emailHtml(opts: { locale: Locale; appUrl: string; title: string; content: string }): string {
  const chrome = CHROME[opts.locale];
  const base = opts.appUrl.replace(/\/+$/, '');
  const appName = escapeHtml(chrome.appName);
  return `<!doctype html>
<html lang="${opts.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${opts.title}</title></head>
<body style="margin:0;padding:0;background:${c.background};font-family:${FONT};color:${c.foreground}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${c.background}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td style="padding:0 4px 16px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle"><img src="${escapeHtml(base)}/icons/icon-192.png" width="40" height="40" alt="" style="display:block;border:0;border-radius:10px"></td>
<td style="vertical-align:middle;padding-left:12px;font-family:${FONT};font-size:17px;font-weight:600;color:${c.foreground}">${appName}</td>
</tr></table></td></tr>
<tr><td style="background:${c.card};border:1px solid ${c.border};border-radius:14px;padding:28px 24px;box-shadow:0 1px 3px rgba(18,25,33,0.06)">
<h1 style="margin:0 0 16px;font-family:${FONT};font-size:22px;font-weight:600;line-height:1.3;color:${c.foreground}">${opts.title}</h1>
${opts.content}
</td></tr>
<tr><td style="padding:16px 4px 0;font-family:${FONT};font-size:12px;line-height:1.5;color:${c.mutedForeground}">${appName} · ${escapeHtml(chrome.footer)}</td></tr>
</table></td></tr></table>
</body></html>`;
}

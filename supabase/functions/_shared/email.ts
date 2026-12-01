import { escapeHtml } from './messages.ts';
import { requireEnv } from './http.ts';

type Mail = {
  to: string;
  subject: string;
  title: string;
  body: string;
  attachment?: { name: string; content: string };
};

/** Send a transactional e-mail through the Brevo HTTP API (free plan: 300/day). */
export async function sendEmail(mail: Mail): Promise<void> {
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;line-height:1.5">
<h1 style="font-size:20px">${escapeHtml(mail.title)}</h1><p>${mail.body}</p></body></html>`;

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': requireEnv('BREVO_API_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { email: requireEnv('MAIL_FROM_ADDRESS'), name: Deno.env.get('MAIL_FROM_NAME') ?? 'Booking' },
      to: [{ email: mail.to }],
      subject: mail.subject,
      htmlContent: html,
      ...(mail.attachment
        ? { attachment: [{ name: mail.attachment.name, content: btoa(mail.attachment.content) }] }
        : {}),
    }),
  });
  if (!response.ok) throw new Error(`brevo_${response.status}`);
}

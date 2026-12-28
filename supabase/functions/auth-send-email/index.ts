// Supabase Auth "Send Email" hook (ADR-0005, ADR-0014, FR-AUTH-007).
// Sends the 6-digit confirmation code (registration, forgotten password) via Brevo in the user's
// language – only while e-mail + password is switched on and only to whitelisted e-mails.
// Otherwise the request is dropped silently with the same answer (no user enumeration).
// No sign-in link is sent: e-mailed links or codes are not a way to sign in (FR-AUTH-002).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { Webhook } from 'npm:standardwebhooks@1.0.0';
import { sendEmail } from '../_shared/email.ts';
import { emailCode, emailHtml, emailParagraph } from '../_shared/email-layout.ts';
import { json, requireEnv } from '../_shared/http.ts';
import { asLocale, render } from '../_shared/messages.ts';

type HookPayload = {
  user: { id: string; email: string; user_metadata?: { locale?: string } };
  email_data: {
    token: string;
    token_hash: string;
    redirect_to: string;
    email_action_type: string;
    site_url: string;
  };
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const raw = await req.text();
  let payload: HookPayload;
  try {
    const secret = requireEnv('SEND_EMAIL_HOOK_SECRET').replace('v1,whsec_', '');
    payload = new Webhook(secret).verify(raw, Object.fromEntries(req.headers)) as HookPayload;
  } catch {
    return json({ error: { http_code: 401, message: 'invalid signature' } }, 401);
  }

  const email = payload.user.email.trim().toLowerCase();
  const db = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: settings } = await db.from('settings').select('email_password_enabled').maybeSingle();
  if (!settings?.email_password_enabled) return json({}); // switched off – same response as success

  const { data: allowed } = await db.from('allowed_emails').select('active').eq('email', email).maybeSingle();
  if (!allowed?.active) return json({}); // silently drop – same response as success

  const locale = asLocale(payload.user.user_metadata?.locale);
  const message = render('login_code', locale, { code: payload.email_data.token }, true);
  try {
    await sendEmail({
      to: email,
      subject: message.subject,
      html: emailHtml({
        locale,
        appUrl: Deno.env.get('APP_URL') ?? payload.email_data.site_url,
        title: message.title,
        content: emailParagraph(message.body) + emailCode(payload.email_data.token),
      }),
    });
  } catch {
    return json({ error: { http_code: 502, message: 'email provider error' } }, 502);
  }

  // Count towards the daily e-mail budget (FR-NOTIF-007).
  await db.from('notification_outbox').insert({
    channel: 'email',
    template: 'login_code',
    status: 'sent',
    sent_at: new Date().toISOString(),
  });

  return json({});
});

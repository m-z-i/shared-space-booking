// Supabase Auth "Send Email" hook (ADR-0005, FR-AUTH-002).
// Sends login links/codes via Brevo in the user's language – only to whitelisted e-mails.
// Non-whitelisted recipients are dropped silently (no user enumeration).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { Webhook } from 'npm:standardwebhooks@1.0.0';
import { sendEmail } from '../_shared/email.ts';
import { json, requireEnv } from '../_shared/http.ts';
import { asLocale, escapeHtml, render } from '../_shared/messages.ts';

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

  const { data: allowed } = await db.from('allowed_emails').select('active').eq('email', email).maybeSingle();
  if (!allowed?.active) return json({}); // silently drop – same response as success

  const locale = asLocale(payload.user.user_metadata?.locale);
  const { token, token_hash, redirect_to, email_action_type } = payload.email_data;
  const link = new URL(`${requireEnv('SUPABASE_URL')}/auth/v1/verify`);
  link.searchParams.set('token', token_hash);
  link.searchParams.set('type', email_action_type);
  link.searchParams.set('redirect_to', redirect_to);

  const message = render('login_code', locale, { code: token }, true);
  try {
    await sendEmail({
      to: email,
      subject: message.subject,
      title: message.title,
      body: `${message.body}<br><br><a href="${escapeHtml(link.toString())}">${escapeHtml(link.toString())}</a>`,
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

// Dispatches due rows from public.notification_outbox (push + e-mail) – ADR-0009, FR-NOTIF-*.
// Invoked by pg_cron via pg_net only when due rows exist. Auth: shared secret header.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { sendEmail } from '../_shared/email.ts';
import { emailHtml } from '../_shared/email-layout.ts';
import {
  chooseDelivery,
  emailBody,
  emailLink,
  parsePgRange,
  pushPayload,
  waitlistOfferVars,
} from '../_shared/dispatch.ts';
import { json, requireEnv, timingSafeEqual } from '../_shared/http.ts';
import {
  asLocale,
  DEFAULT_TIMEZONE,
  formatPeriod,
  icsEvent,
  isTemplate,
  localized,
  render,
  type Locale,
} from '../_shared/messages.ts';

type OutboxRow = {
  id: number;
  user_id: string | null;
  reservation_id: string | null;
  channel: 'email' | 'push';
  template: string;
  payload: Record<string, unknown>;
  critical: boolean;
  attempts: number;
};

const MAX_ATTEMPTS = 5;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!timingSafeEqual(req.headers.get('x-cron-secret') ?? '', requireEnv('CRON_SECRET'))) {
    return json({ error: 'unauthorized' }, 401);
  }

  const db = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  webpush.setVapidDetails(requireEnv('VAPID_SUBJECT'), requireEnv('VAPID_PUBLIC_KEY'), requireEnv('VAPID_PRIVATE_KEY'));

  const { data: rows, error } = await db.rpc('claim_due_notifications', { p_limit: 50 });
  if (error) return json({ error: 'claim_failed' }, 500);

  const { data: settings } = await db.from('settings').select('email_daily_budget, timezone').single();
  const { data: sentToday } = await db.rpc('emails_sent_today');
  let emailBudgetLeft = (settings?.email_daily_budget ?? 280) - (sentToday ?? 0);
  const appUrl = requireEnv('APP_URL');
  const timeZone = settings?.timezone ?? DEFAULT_TIMEZONE;

  let sent = 0;
  for (const row of (rows ?? []) as OutboxRow[]) {
    try {
      if (!row.user_id || !isTemplate(row.template)) throw new Error('invalid_row');

      const { data: profile } = await db.from('profiles').select('email, locale').eq('id', row.user_id).single();
      if (!profile) throw new Error('profile_missing');
      const locale: Locale = asLocale(profile.locale);

      let vars: Record<string, string> = {
        reason: String(row.payload.reason ?? ''),
        count: String(row.payload.count ?? ''),
      };
      let ics: string | undefined;
      if (row.reservation_id) {
        const { data: r } = await db
          .from('reservations')
          .select('id, period, calendar_sequence, resources(name)')
          .eq('id', row.reservation_id)
          .single();
        const period = r ? parsePgRange(String(r.period)) : null;
        if (r && period) {
          const resource = localized((r.resources as { name?: unknown } | null)?.name, locale);
          vars = { ...vars, resource, time: formatPeriod(period.start, period.end, locale, timeZone) };
          if (row.template === 'booking_confirmation' || row.template === 'booking_updated') {
            ics = icsEvent({
              uid: r.id,
              start: period.start,
              end: period.end,
              summary: resource,
              sequence: r.calendar_sequence,
            });
          }
        }
      }
      if (row.template === 'waitlist_offer') {
        const { data: res } = await db
          .from('resources')
          .select('name')
          .eq('key', String(row.payload.resourceKey ?? ''))
          .single();
        const offer = waitlistOfferVars(row.payload, localized(res?.name, locale), locale, timeZone);
        if (!offer) throw new Error('invalid_payload');
        vars = { ...vars, ...offer };
      }

      const { data: subs } = await db
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .eq('user_id', row.user_id);
      const delivery = chooseDelivery({
        channel: row.channel,
        critical: row.critical,
        template: row.template,
        emailBudgetLeft,
        pushDevices: subs?.length ?? 0,
      });

      if (delivery === 'defer') {
        // FR-NOTIF-007: critical e-mails wait for the next day's budget instead of being dropped.
        await db
          .from('notification_outbox')
          .update({ status: 'pending', send_after: new Date(Date.now() + 6 * 3600_000).toISOString() })
          .eq('id', row.id);
        continue;
      }
      if (delivery === 'drop') {
        await db.from('notification_outbox').update({ status: 'cancelled', last_error: 'no_channel' }).eq('id', row.id);
        continue;
      }

      if (delivery === 'push') {
        const message = render(row.template, locale, vars);
        const body = JSON.stringify(
          pushPayload(row.template, message, {
            rowId: row.id,
            reservationId: row.reservation_id,
            entryId: row.payload.entryId,
          }),
        );
        for (const sub of subs ?? []) {
          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              body,
              { TTL: 3600 },
            );
            await db.from('push_subscriptions').update({ last_used_at: new Date().toISOString() }).eq('id', sub.id);
          } catch (err) {
            // FR-NOTIF-005: subscriptions the push service no longer knows are removed.
            const status = (err as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('id', sub.id);
          }
        }
      } else {
        const message = render(row.template, locale, vars, true);
        const link = emailLink(appUrl, row.template, {
          reservationId: row.reservation_id,
          entryId: row.payload.entryId,
        });
        await sendEmail({
          to: profile.email,
          subject: message.subject,
          html: emailHtml({ locale, appUrl, title: message.title, content: emailBody(message, link) }),
          ...(ics ? { attachment: { name: 'reservation.ics', content: ics } } : {}),
        });
        emailBudgetLeft--;
      }

      await db
        .from('notification_outbox')
        .update({ status: 'sent', sent_at: new Date().toISOString(), channel: delivery, last_error: null })
        .eq('id', row.id);
      sent++;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown';
      const retry = row.attempts < MAX_ATTEMPTS;
      await db
        .from('notification_outbox')
        .update({
          status: retry ? 'pending' : 'failed',
          last_error: message.slice(0, 200),
          send_after: new Date(Date.now() + 2 ** row.attempts * 60_000).toISOString(),
        })
        .eq('id', row.id);
    }
  }

  return json({ processed: rows?.length ?? 0, sent });
});

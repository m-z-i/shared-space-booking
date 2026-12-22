import { http, HttpResponse } from 'msw/http';
import { openingHoursFixture, resourcesFixture } from '../fixtures';

/** Row returned by `get_my_account()` for the signed-in test user. */
export const accountFixture = {
  id: '00000000-0000-4000-8000-000000000002',
  email: 'tenant1@example.com',
  full_name: 'Anna' as string | null,
  phone: null,
  profile_public: false,
  locale: 'en',
  theme: 'system',
  apartment_code: 'A12' as string | null,
  role: 'tenant',
};

/** Default handlers for the Supabase REST/Auth APIs used in component tests. */
export const handlers = [
  http.get('*/rest/v1/resources', () => HttpResponse.json(resourcesFixture)),
  http.get('*/rest/v1/resource_opening_hours', () => HttpResponse.json(openingHoursFixture)),
  http.get('*/rest/v1/settings', () =>
    HttpResponse.json({
      time_step_minutes: 5,
      booking_grace_minutes: 10,
      max_future_bookings: 3,
      timezone: 'Europe/Budapest',
    }),
  ),
  http.post('*/rest/v1/rpc/get_occupancy', () => HttpResponse.json([])),
  http.get('*/rest/v1/reservations', () => HttpResponse.json([])),
  http.get('*/rest/v1/waitlist_entries', () => HttpResponse.json([])),
  http.post('*/rest/v1/rpc/email_password_enabled', () => HttpResponse.json(false)),
  http.post('*/rest/v1/rpc/get_my_account', () => HttpResponse.json([accountFixture])),
  http.post('*/auth/v1/logout', () => new HttpResponse(null, { status: 204 })),
  // Admin area (FR-ADM-001…004): empty by default.
  http.get('*/rest/v1/allowed_emails', () => HttpResponse.json([])),
  // A single row is the signed-in user's notification settings (FR-NOTIF-006); a list is the admin view.
  http.get('*/rest/v1/profiles', ({ request }) =>
    request.headers.get('accept')?.includes('vnd.pgrst.object')
      ? HttpResponse.json({ notify_push: true, notify_email_confirmation: true, reminder_minutes: 30 })
      : HttpResponse.json([]),
  ),
  http.get('*/rest/v1/push_subscriptions', () => HttpResponse.json([])),
  http.get('*/rest/v1/maintenance_windows', () => HttpResponse.json([])),
  http.get('*/rest/v1/audit_log', () => HttpResponse.json([])),
  http.post('*/rest/v1/rpc/admin_overview', () =>
    HttpResponse.json({ emailsSentToday: 0, emailDailyBudget: 100, lastBackup: null }),
  ),
];

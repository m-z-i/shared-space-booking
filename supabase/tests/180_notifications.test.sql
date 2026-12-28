-- Notification scheduling, preferences and push devices
-- Requirements: FR-NOTIF-001, FR-NOTIF-002, FR-NOTIF-003, FR-NOTIF-005, FR-NOTIF-006, FR-NOTIF-008
begin;
select plan(17);

update public.settings set max_future_bookings = 10, max_per_resource_per_day = 5 where id;
select tests.create_tenant(u || '@example.com') from unnest(array['nt1', 'nt2', 'ntw']) as u;

-- nt1 books bike-1 tomorrow 10:00–11:00.
select tests.authenticate_as('nt1@example.com');
select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(1, '10:00'), tests.local_ts(1, '11:00'));
select tests.clear_authentication();

create temporary view nt1_outbox as
  select o.template, o.channel::text as channel, o.status::text as status, o.send_after, o.reservation_id
    from public.notification_outbox o
   where o.user_id = tests.user_id('nt1@example.com');
grant select on nt1_outbox to public;

-- Booking --------------------------------------------------------------------------------------
select results_eq(
  $$ select channel, status from nt1_outbox where template = 'booking_confirmation' $$,
  $$ values ('email', 'pending') $$,
  '[FR-NOTIF-001] a booking queues one confirmation e-mail'
);
select results_eq(
  $$ select channel, send_after from nt1_outbox where template = 'reminder' $$,
  $$ values ('push', tests.local_ts(1, '10:00') - interval '60 minutes') $$,
  '[FR-NOTIF-002] a push reminder is due 60 minutes before the start by default'
);
select is(
  (select count(*)::int from nt1_outbox where template = 'reminder' and channel = 'email'),
  0,
  '[FR-NOTIF-002] reminders are queued as push; the dispatcher falls back to e-mail without a device'
);
select results_eq(
  $$ select channel, send_after from nt1_outbox where template = 'checkin_prompt' $$,
  $$ values ('push', tests.local_ts(1, '10:00')) $$,
  '[FR-NOTIF-003] a check-in prompt is due at the start of the reservation'
);

-- Preferences ----------------------------------------------------------------------------------
select tests.authenticate_as('nt1@example.com');
update public.profiles set reminder_minutes = 15 where id = auth.uid();
select tests.clear_authentication();
select results_eq(
  $$ select send_after from nt1_outbox where template = 'reminder' and status = 'pending' $$,
  $$ values (tests.local_ts(1, '10:00') - interval '15 minutes') $$,
  '[FR-NOTIF-006] a new lead time moves the reminders of upcoming reservations'
);

select tests.authenticate_as('nt1@example.com');
update public.profiles set notify_push = false where id = auth.uid();
select tests.clear_authentication();
select is(
  (select count(*)::int from nt1_outbox where template in ('reminder', 'checkin_prompt')),
  0,
  '[FR-NOTIF-006] turning push off withdraws unsent reminders and check-in prompts'
);
select is(
  (select count(*)::int from nt1_outbox where template = 'booking_confirmation'),
  1,
  '[FR-NOTIF-006] the confirmation e-mail is not affected by the push setting'
);

select tests.authenticate_as('nt1@example.com');
update public.profiles set notify_push = true where id = auth.uid();
select tests.clear_authentication();
select results_eq(
  $$ select template, send_after from nt1_outbox where status = 'pending' and channel = 'push' order by send_after $$,
  $$ values ('reminder', tests.local_ts(1, '10:00') - interval '15 minutes'),
            ('checkin_prompt', tests.local_ts(1, '10:00')) $$,
  '[FR-NOTIF-006] turning push back on queues them again with the chosen lead time'
);

select tests.authenticate_as('nt1@example.com');
update public.profiles set notify_email_confirmation = false where id = auth.uid();
select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(2, '10:00'), tests.local_ts(2, '11:00'));
select tests.clear_authentication();
select is(
  (select count(*)::int from nt1_outbox where template = 'booking_confirmation'),
  1,
  '[FR-NOTIF-006] no confirmation e-mail when the user turned it off'
);

-- Push devices ---------------------------------------------------------------------------------
select throws_ok(
  $$ select public.save_push_subscription('https://push.example.com/anon', 'p256dh', 'auth') $$,
  'SSB00', null, '[FR-NOTIF-005] only signed-in residents can register a device'
);

select tests.authenticate_as('nt1@example.com');
select lives_ok(
  $$ select public.save_push_subscription('https://push.example.com/nt1-phone', 'p256dh', 'auth', 'Phone') $$,
  '[FR-NOTIF-005] a resident registers a device'
);
select public.save_push_subscription('https://push.example.com/nt1-laptop', 'p256dh', 'auth', 'Laptop');
select is(
  (select count(*)::int from public.push_subscriptions),
  2,
  '[FR-NOTIF-005] a resident can receive push on several devices'
);
select tests.clear_authentication();

select tests.authenticate_as('nt2@example.com');
select is_empty(
  $$ select id from public.push_subscriptions $$,
  '[FR-NOTIF-005] residents do not see other residents'' devices'
);
delete from public.push_subscriptions where endpoint = 'https://push.example.com/nt1-phone';
select tests.clear_authentication();
select is(
  (select count(*)::int from public.push_subscriptions where user_id = tests.user_id('nt1@example.com')),
  2,
  '[FR-NOTIF-005] residents cannot remove other residents'' devices'
);

select tests.authenticate_as('nt1@example.com');
delete from public.push_subscriptions where endpoint = 'https://push.example.com/nt1-phone';
select is(
  (select count(*)::int from public.push_subscriptions),
  1,
  '[FR-NOTIF-005] a resident can remove their own device'
);
select tests.clear_authentication();

-- Waitlist offer channel -----------------------------------------------------------------------
-- ntw has a device but turned push off: the offer goes by e-mail (FR-NOTIF-008).
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values (tests.user_id('ntw@example.com'), 'https://push.example.com/ntw', 'p256dh', 'auth');
update public.profiles set notify_push = false where id = tests.user_id('ntw@example.com');

select tests.authenticate_as('nt2@example.com');
select public.create_reservation(tests.resource_id('treadmill-2'), tests.local_ts(3, '10:00'), tests.local_ts(3, '10:30'));
select tests.clear_authentication();
select tests.authenticate_as('ntw@example.com');
select public.join_waitlist(tests.resource_id('treadmill-2'), tests.local_ts(3, '10:00'), tests.local_ts(3, '10:30'));
select tests.clear_authentication();
select tests.authenticate_as('nt2@example.com');
select public.cancel_reservation((select id from public.reservations where user_id = auth.uid()), null);
select tests.clear_authentication();
select public.process_waitlist();

select results_eq(
  $$ select channel::text from public.notification_outbox
      where user_id = tests.user_id('ntw@example.com') and template = 'waitlist_offer' $$,
  $$ values ('email') $$,
  '[FR-NOTIF-008] the offer goes by e-mail when the user turned push off'
);

update public.profiles set notify_push = true where id = tests.user_id('ntw@example.com');
select is(
  (select count(*)::int from public.notification_outbox
    where user_id = tests.user_id('ntw@example.com') and template = 'waitlist_offer'),
  1,
  '[FR-NOTIF-008] changing push settings does not resend an offer'
);

select * from finish();
rollback;

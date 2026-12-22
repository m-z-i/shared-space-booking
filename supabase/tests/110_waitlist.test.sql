-- Waitlist: join, FIFO offers, accept, decline, expiry, limits, privacy
-- Requirements: FR-BOOK-008, FR-NOTIF-008, BR-012, BR-018, NFR-SEC-002
begin;
select plan(31);

update public.settings set max_future_bookings = 10, max_per_resource_per_day = 1 where id;
select tests.create_tenant(u || '@example.com')
  from unnest(array['holder1', 'holder2', 'holder3', 'wa', 'wb', 'wc', 'wd', 'we', 'wf', 'wg']) as u;

-- wb has a push subscription, wa has none (FR-NOTIF-008 channel choice).
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values (tests.user_id('wb@example.com'), 'https://push.example.com/wb', 'p256dh', 'auth');

-- Arrange: treadmill-1 day 2 10:00-10:30 is taken by holder1.
select tests.authenticate_as('holder1@example.com');
select public.create_reservation(tests.resource_id('treadmill-1'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30'));
select tests.clear_authentication();

-- Join ----------------------------------------------------------------------------------
select tests.authenticate_as('wa@example.com');
select throws_ok(
  $$ select public.join_waitlist(tests.resource_id('pool'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30')) $$,
  'SSB26', null, '[FR-BOOK-008] the pool (unlimited capacity) has no waitlist'
);
select throws_ok(
  $$ select public.join_waitlist(tests.resource_id('treadmill-1'), tests.local_ts(2, '10:03'), tests.local_ts(2, '10:30')) $$,
  'SSB02', null, '[BR-018] a waitlist period follows the booking rules'
);
select is(
  (select status::text from public.join_waitlist(tests.resource_id('treadmill-1'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30'))),
  'waiting',
  '[FR-BOOK-008] a tenant can join the waitlist for a taken period'
);
select tests.clear_authentication();

select tests.authenticate_as('wb@example.com');
select lives_ok(
  $$ select public.join_waitlist(tests.resource_id('treadmill-1'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30')) $$,
  '[FR-BOOK-008] a second tenant queues behind the first'
);
select is(
  (select count(*)::integer from public.waitlist_entries),
  1,
  '[FR-BOOK-008] tenants see only their own waitlist entries'
);
select throws_ok(
  $$ update public.waitlist_entries set status = 'offered' $$,
  '42501', null, '[NFR-SEC-002] tenants cannot write waitlist entries directly'
);
select throws_ok(
  $$ select public.offer_waitlist(tests.resource_id('treadmill-1')) $$,
  '42501', null, '[NFR-SEC-002] tenants cannot run offer matching directly'
);
select tests.clear_authentication();

-- FIFO offer -------------------------------------------------------------------------------
select tests.authenticate_as('holder1@example.com');
select public.cancel_reservation(
  (select id from public.reservations where user_id = auth.uid()), null);
select tests.clear_authentication();
select public.process_waitlist();

select results_eq(
  $$ select u.email::text, w.status::text
       from public.waitlist_entries w join auth.users u on u.id = w.user_id
      where w.resource_id = tests.resource_id('treadmill-1') order by w.queue_no $$,
  $$ values ('wa@example.com', 'offered'), ('wb@example.com', 'waiting') $$,
  '[BR-018] when the period frees up, only the first waiting tenant gets an offer'
);
select ok(
  (select offer_expires_at between now() + interval '29 minutes' and now() + interval '31 minutes'
     from public.waitlist_entries where user_id = tests.user_id('wa@example.com')),
  '[BR-018] the offer is valid for the configured offer time (30 min)'
);
select results_eq(
  $$ select channel::text, template from public.notification_outbox
      where user_id = tests.user_id('wa@example.com') and template = 'waitlist_offer' $$,
  $$ values ('email', 'waitlist_offer') $$,
  '[FR-NOTIF-008] one offer notification, by e-mail without a push subscription'
);

-- Decline passes the offer on ---------------------------------------------------------------
select tests.authenticate_as('wa@example.com');
select is(
  (select status::text from public.decline_waitlist_offer(
     (select id from public.waitlist_entries where user_id = auth.uid()))),
  'declined',
  '[FR-BOOK-008] a tenant can decline an offer'
);
select tests.clear_authentication();
select is(
  (select status::text from public.waitlist_entries where user_id = tests.user_id('wb@example.com')),
  'offered',
  '[BR-018] after a decline the next waiting tenant gets the offer'
);
select results_eq(
  $$ select channel::text from public.notification_outbox
      where user_id = tests.user_id('wb@example.com') and template = 'waitlist_offer' $$,
  $$ values ('push') $$,
  '[FR-NOTIF-008] the offer goes by push when a subscription exists'
);

-- Accept -----------------------------------------------------------------------------------
select tests.authenticate_as('wa@example.com');
select throws_ok(
  $$ select public.accept_waitlist_offer((select id from public.waitlist_entries where user_id = auth.uid())) $$,
  'SSB28', null, '[FR-NOTIF-008] a declined offer can no longer be accepted'
);
select tests.clear_authentication();

select tests.authenticate_as('wb@example.com');
select is(
  (select status::text from public.accept_waitlist_offer(
     (select id from public.waitlist_entries where user_id = auth.uid()))),
  'accepted',
  '[FR-BOOK-008] accepting an offer succeeds'
);
select results_eq(
  $$ select r.status::text, w.reservation_id = r.id
       from public.reservations r join public.waitlist_entries w on w.user_id = r.user_id
      where r.user_id = auth.uid() $$,
  $$ values ('booked', true) $$,
  '[FR-BOOK-008] accepting creates the reservation and links it to the entry'
);
select tests.clear_authentication();

-- Expiry and rule failure on accept --------------------------------------------------------------
-- treadmill-2 day 2 11:00-11:30 taken by holder2; wc, wd, we queue in that order.
select tests.authenticate_as('holder2@example.com');
select public.create_reservation(tests.resource_id('treadmill-2'), tests.local_ts(2, '11:00'), tests.local_ts(2, '11:30'));
select tests.clear_authentication();
select tests.authenticate_as('wc@example.com');
select public.join_waitlist(tests.resource_id('treadmill-2'), tests.local_ts(2, '11:00'), tests.local_ts(2, '11:30'));
select tests.clear_authentication();
select tests.authenticate_as('wd@example.com');
select public.create_reservation(tests.resource_id('bike-2'), tests.local_ts(5, '08:00'), tests.local_ts(5, '08:30'));
select public.join_waitlist(tests.resource_id('treadmill-2'), tests.local_ts(2, '11:00'), tests.local_ts(2, '11:30'));
select tests.clear_authentication();
select tests.authenticate_as('we@example.com');
select public.join_waitlist(tests.resource_id('treadmill-2'), tests.local_ts(2, '11:00'), tests.local_ts(2, '11:30'));
select tests.clear_authentication();

select tests.authenticate_as('holder2@example.com');
select public.cancel_reservation((select id from public.reservations where user_id = auth.uid()), null);
select tests.clear_authentication();
select public.process_waitlist();

update public.waitlist_entries set offer_expires_at = now() - interval '1 second'
 where user_id = tests.user_id('wc@example.com');
select public.process_waitlist();
select results_eq(
  $$ select u.email::text, w.status::text
       from public.waitlist_entries w join auth.users u on u.id = w.user_id
      where w.resource_id = tests.resource_id('treadmill-2') order by w.queue_no $$,
  $$ values ('wc@example.com', 'expired'), ('wd@example.com', 'offered'), ('we@example.com', 'waiting') $$,
  '[BR-018] an expired offer passes to the next waiting tenant'
);
select is(
  (select status::text from public.notification_outbox
    where dedupe_key = 'waitlist_offer:' || (select id from public.waitlist_entries where user_id = tests.user_id('wc@example.com'))),
  'cancelled',
  '[FR-NOTIF-008] an unsent notification of an expired offer is withdrawn'
);

-- wd already holds one future reservation; with N = 1 accepting breaks BR-006.
update public.settings set max_future_bookings = 1 where id;
select tests.authenticate_as('wd@example.com');
select results_eq(
  $$ select status::text, decline_reason from public.accept_waitlist_offer(
       (select id from public.waitlist_entries where user_id = auth.uid())) $$,
  $$ values ('declined', 'SSB07') $$,
  '[FR-BOOK-008] accepting that breaks a rule is declined with the rule''s code'
);
select is(
  (select count(*)::integer from public.reservations where user_id = auth.uid()
      and resource_id = tests.resource_id('treadmill-2')),
  0,
  '[FR-BOOK-008] no reservation is created when accepting breaks a rule'
);
select tests.clear_authentication();
select is(
  (select status::text from public.waitlist_entries where user_id = tests.user_id('we@example.com')),
  'offered',
  '[FR-BOOK-008] after a failed accept the offer passes to the next tenant'
);

-- Whole period only ----------------------------------------------------------------------------
update public.settings set max_future_bookings = 10 where id;
select tests.authenticate_as('holder3@example.com');
select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(3, '10:00'), tests.local_ts(3, '10:30'));
select tests.clear_authentication();
select tests.authenticate_as('holder1@example.com');
select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(3, '10:30'), tests.local_ts(3, '11:00'));
select tests.clear_authentication();
select tests.authenticate_as('wf@example.com');
select public.join_waitlist(tests.resource_id('bike-1'), tests.local_ts(3, '10:00'), tests.local_ts(3, '11:00'));
select tests.clear_authentication();
select tests.authenticate_as('holder3@example.com');
select public.cancel_reservation((select id from public.reservations where user_id = auth.uid()), null);
select tests.clear_authentication();
select public.process_waitlist();
select is(
  (select status::text from public.waitlist_entries where user_id = tests.user_id('wf@example.com')),
  'waiting',
  '[BR-018] no offer is made when only part of the period is free'
);

-- Shared resource: places for the whole party ----------------------------------------------------
insert into public.reservations (resource_id, user_id, period, exclusive, party_size)
values (tests.resource_id('gym'), tests.user_id('holder3@example.com'),
        tstzrange(tests.local_ts(4, '18:00'), tests.local_ts(4, '19:00')), false, 5);
select tests.authenticate_as('wg@example.com');
select is(
  (select status::text from public.join_waitlist(tests.resource_id('gym'), tests.local_ts(4, '18:00'), tests.local_ts(4, '19:00'), 2)),
  'waiting',
  '[BR-018] a tenant can wait for places with guests'
);
select tests.clear_authentication();
update public.reservations set party_size = 4 where user_id = tests.user_id('holder3@example.com')
   and resource_id = tests.resource_id('gym');
select public.process_waitlist();
select is(
  (select status::text from public.waitlist_entries where user_id = tests.user_id('wg@example.com')),
  'waiting',
  '[BR-018] one free place is not offered to a party of two'
);
update public.reservations set party_size = 3 where user_id = tests.user_id('holder3@example.com')
   and resource_id = tests.resource_id('gym');
select public.process_waitlist();
select is(
  (select status::text from public.waitlist_entries where user_id = tests.user_id('wg@example.com')),
  'offered',
  '[BR-018] the offer is made once the whole party fits'
);

-- Limit, leave, start passed ---------------------------------------------------------------------
update public.settings set max_future_bookings = 1 where id;
select tests.authenticate_as('wf@example.com');
select throws_ok(
  $$ select public.join_waitlist(tests.resource_id('treadmill-1'), tests.local_ts(6, '10:00'), tests.local_ts(6, '10:30')) $$,
  'SSB27', null, '[BR-018] at most N active waitlist entries per tenant (N = BR-006 limit)'
);
select throws_ok(
  $$ select public.leave_waitlist((select id from public.waitlist_entries w
       where w.user_id = tests.user_id('wg@example.com'))) $$,
  'SSB29', null, '[FR-BOOK-008] a tenant cannot leave another tenant''s entry'
);
select is(
  (select status::text from public.leave_waitlist((select id from public.waitlist_entries where user_id = auth.uid()))),
  'cancelled',
  '[FR-BOOK-008] a tenant can leave their own waitlist entry'
);
select tests.clear_authentication();

insert into public.waitlist_entries (resource_id, user_id, period, exclusive)
values (tests.resource_id('elliptical-1'), tests.user_id('wf@example.com'),
        tstzrange(now() - interval '10 minutes', now() + interval '20 minutes'), true);
select public.process_waitlist();
select is(
  (select count(*)::integer from public.waitlist_entries
    where user_id = tests.user_id('wf@example.com') and resource_id = tests.resource_id('elliptical-1')),
  0,
  '[BR-018] entries whose requested start has passed are removed without an offer'
);

-- BR-012: removing a tenant from the whitelist deletes their entries -----------------------------
update public.allowed_emails set active = false where email = 'we@example.com';
select is(
  (select count(*)::integer from public.waitlist_entries where user_id = tests.user_id('we@example.com')),
  0,
  '[BR-012] waitlist entries are deleted when access is removed'
);
select tests.authenticate_as('we@example.com');
select throws_ok(
  $$ select public.join_waitlist(tests.resource_id('treadmill-1'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30')) $$,
  'SSB00', null, '[FR-AUTH-003] a removed tenant cannot join a waitlist'
);
select tests.clear_authentication();

select * from finish();
rollback;

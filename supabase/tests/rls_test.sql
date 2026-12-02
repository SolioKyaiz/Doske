-- Access-rule tests: every policy gets an allowed case and a denied case.
-- Run with scripts/test-db.sh (plain Postgres + auth_stub.sql). Fails on the first broken rule.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null

create schema tests;
grant usage on schema tests to public;

create function tests.ok(cond boolean, what text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', what; end if;
  raise notice 'ok - %', what;
end; $$;

-- Runs a statement and passes only if it raises an error.
create function tests.denied(stmt text, what text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok - % (denied: %)', what, sqlerrm;
    return;
  end;
  raise exception 'FAIL: % was allowed', what;
end; $$;
grant execute on all functions in schema tests to public;

create function tests.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;
grant execute on function tests.act_as(uuid) to public;

-- Fixture ------------------------------------------------------------------
insert into auth.users (id, email, is_anonymous) values
  ('00000000-0000-0000-0000-000000000001', null,            true),   -- guest
  ('00000000-0000-0000-0000-000000000002', 'b@example.com', false),
  ('00000000-0000-0000-0000-000000000003', 'c@example.com', false);

insert into public.content_releases (version) values (1);
insert into public.situations (id, slug, title_en) values
  ('10000000-0000-0000-0000-000000000001', 'greetings', 'Greetings');
insert into public.phrases (id, code, situation_id, ky_text, translit, en_text, formality, addressee, content_version) values
  ('20000000-0000-0000-0000-000000000001', 'TH-01', '10000000-0000-0000-0000-000000000001', 'Рахмат', 'Rakhmat', 'Thank you', 'neutral', 'any', 1),
  ('20000000-0000-0000-0000-000000000002', 'TH-03', '10000000-0000-0000-0000-000000000001', 'Эчтеке эмес', 'Echteke emes', 'You''re welcome', 'neutral', 'any', 1);
insert into public.phrase_audio (phrase_id, variant, source, storage_path, duration_ms, reviewed_at) values
  ('20000000-0000-0000-0000-000000000001', 'normal', 'recorded', 'a/th-01.m4a', 900, now()),
  ('20000000-0000-0000-0000-000000000001', 'slow',   'cloned',   'a/th-01-slow.m4a', 1400, null);
insert into public.phrase_links (from_phrase_id, to_phrase_id) values
  ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002');
insert into public.leagues (id, week, tier, cohort) values
  ('30000000-0000-0000-0000-000000000001', '2026-11-30', 1, 1);
insert into public.league_members (league_id, user_id, week_xp) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 40),
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 55);
insert into public.battles (id, challenger, opponent, seed) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 42);
insert into public.battle_turns (battle_id, user_id, prompt_index, score) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 0, 80);
insert into public.entitlements (user_id, product, is_active) values
  ('00000000-0000-0000-0000-000000000002', 'premium', true);
update public.profiles set username = 'bekzat' where user_id = '00000000-0000-0000-0000-000000000002';

-- Profiles follow auth.users -----------------------------------------------
select tests.ok((select count(*) = 3 from public.profiles), 'a profile is created for each new user');
select tests.ok((select is_guest from public.profiles where user_id = '00000000-0000-0000-0000-000000000001'), 'anonymous sign-up starts as a guest');
select tests.ok((select not is_guest from public.profiles where user_id = '00000000-0000-0000-0000-000000000002'), 'email sign-up is not a guest');

-- Logged-out anon role -----------------------------------------------------
begin;
set local role anon;
select tests.denied('select * from public.phrases', 'logged-out role reading phrases');
select tests.denied('select * from public.public_profiles', 'logged-out role reading usernames');
rollback;

-- Guest learner (user 1) ---------------------------------------------------
begin;
select tests.act_as('00000000-0000-0000-0000-000000000001');
select tests.ok((select count(*) = 2 from public.phrases), 'guest reads phrases');
select tests.ok((select count(*) = 1 from public.phrase_links), 'guest reads question-answer links');
select tests.ok((select count(*) = 1 from public.phrase_audio), 'only checked audio is visible');
select tests.ok((select count(*) = 1 from public.profiles), 'learner sees only own profile');
select tests.ok((select count(*) = 1 from public.public_profiles where username = 'bekzat'), 'usernames are public to signed-in learners');

update public.profiles set username = 'islambek' where user_id = '00000000-0000-0000-0000-000000000001';
select tests.ok((select username = 'islambek' from public.profiles), 'learner sets own username');
select tests.denied($$update public.profiles set username = 'bekzat' where user_id = '00000000-0000-0000-0000-000000000001'$$, 'taking a username that is already used');
select tests.denied($$update public.profiles set username = 'Bad Name!' where user_id = '00000000-0000-0000-0000-000000000001'$$, 'username with spaces or capitals');
rollback;

begin;
select tests.act_as('00000000-0000-0000-0000-000000000001');
update public.profiles set display_name = 'hacked' where user_id = '00000000-0000-0000-0000-000000000002';
select set_config('role', 'postgres', true);
select tests.ok((select display_name is null from public.profiles where user_id = '00000000-0000-0000-0000-000000000002'), 'learner cannot edit another profile');
rollback;

begin;
select tests.act_as('00000000-0000-0000-0000-000000000001');
select tests.denied('update public.profiles set is_guest = false', 'learner flipping own is_guest');
rollback;

begin;
select tests.act_as('00000000-0000-0000-0000-000000000001');
insert into public.review_logs (id, user_id, phrase_id, card_type, rating, source, reviewed_at)
values ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
        '20000000-0000-0000-0000-000000000001', 'listen_meaning', 3, 'review', now());
select tests.ok((select count(*) = 1 from public.review_logs), 'learner logs own review');
select tests.denied($$insert into public.review_logs (id, user_id, phrase_id, card_type, rating, source, reviewed_at)
  values (gen_random_uuid(), '00000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'listen_meaning', 3, 'review', now())$$,
  'learner logging a review as someone else');
update public.review_logs set rating = 1;
delete from public.review_logs;
select tests.ok((select count(*) = 1 and min(rating) = 3 from public.review_logs), 'review log is append-only (no edits, no deletes)');
rollback;

begin;
select tests.act_as('00000000-0000-0000-0000-000000000001');
select tests.denied($$insert into public.xp_events (user_id, kind, amount) values ('00000000-0000-0000-0000-000000000001', 'review', 1000)$$, 'learner granting own XP');
rollback;

begin;
select tests.act_as('00000000-0000-0000-0000-000000000001');
select tests.denied($$insert into public.entitlements (user_id, product, is_active) values ('00000000-0000-0000-0000-000000000001', 'premium', true)$$, 'learner granting own premium');
select tests.ok((select count(*) = 0 from public.entitlements), 'learner cannot see another learner''s entitlement');
select tests.denied($$select public.consume_daily_quota('00000000-0000-0000-0000-000000000001', 'speech_check')$$, 'learner calling the quota function directly');
rollback;

-- Leagues and battles ------------------------------------------------------
begin;
select tests.act_as('00000000-0000-0000-0000-000000000001');
select tests.ok((select count(*) = 2 from public.league_members), 'league member sees the standings');
select tests.ok((select count(*) = 1 from public.battles), 'player sees own battle');
select tests.ok((select count(*) = 1 from public.battle_turns), 'player sees the opponent''s turns');
rollback;

begin;
select tests.act_as('00000000-0000-0000-0000-000000000003');
select tests.ok((select count(*) = 0 from public.league_members), 'non-member sees no standings');
select tests.ok((select count(*) = 0 from public.leagues), 'non-member sees no league');
select tests.ok((select count(*) = 0 from public.battles), 'outsider sees no battle');
select tests.ok((select count(*) = 0 from public.battle_turns), 'outsider sees no battle turns');
select tests.ok((select count(*) = 0 from public.battle_queue), 'battle queue is hidden');
rollback;

-- Reports ------------------------------------------------------------------
begin;
select tests.act_as('00000000-0000-0000-0000-000000000003');
insert into public.user_reports (reporter_id, reported_user_id, reason)
values ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000002', 'rude username');
select tests.ok((select count(*) = 0 from public.user_reports), 'reports cannot be read back');
select tests.denied($$insert into public.user_reports (reporter_id, reported_user_id, reason)
  values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'x')$$, 'filing a report as someone else');
rollback;

-- Daily limits (server side) -----------------------------------------------
begin;
select tests.ok((select bool_and(public.consume_daily_quota('00000000-0000-0000-0000-000000000003', 'speech_check')) from generate_series(1, 10)), 'free learner gets 10 checks');
select tests.ok((select not public.consume_daily_quota('00000000-0000-0000-0000-000000000003', 'speech_check')), 'free learner is stopped at check 11');
select tests.ok((select bool_and(public.consume_daily_quota('00000000-0000-0000-0000-000000000003', 'new_phrase')) from generate_series(1, 5)), 'free learner gets 5 new phrases');
select tests.ok((select not public.consume_daily_quota('00000000-0000-0000-0000-000000000003', 'new_phrase')), 'free learner is stopped at phrase 6');
select tests.ok((select bool_and(public.consume_daily_quota('00000000-0000-0000-0000-000000000002', 'new_phrase')) from generate_series(1, 50)), 'premium learner has no phrase cap');
select tests.ok((select bool_and(public.consume_daily_quota('00000000-0000-0000-0000-000000000002', 'speech_check')) from generate_series(1, 200)), 'premium learner gets 200 checks');
select tests.ok((select not public.consume_daily_quota('00000000-0000-0000-0000-000000000002', 'speech_check')), 'premium learner is stopped at check 201');
rollback;

-- Guest upgrade ------------------------------------------------------------
begin;
update auth.users set is_anonymous = false, email = 'a@example.com' where id = '00000000-0000-0000-0000-000000000001';
select tests.ok((select not is_guest from public.profiles where user_id = '00000000-0000-0000-0000-000000000001'), 'linking an email turns the guest into a full account');
rollback;

\echo 'All RLS tests passed'

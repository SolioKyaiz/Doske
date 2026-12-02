-- Doske initial schema.
-- Content tables are read-only for learners; user tables are append-only logs where possible.
-- Every table has row-level security on and denies by default. Server functions use the
-- service role, which bypasses RLS, for every write a learner may not make directly.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.formality as enum ('casual', 'formal', 'neutral');
create type public.addressee as enum ('one', 'group', 'any');
create type public.audio_variant as enum ('normal', 'slow', 'syllable');
create type public.audio_source as enum ('recorded', 'cloned');
create type public.card_type as enum ('listen_meaning', 'english_say', 'cyrillic_read');
create type public.review_source as enum ('review', 'speech', 'story');
create type public.battle_status as enum ('waiting', 'active', 'finished', 'expired');
create type public.phrase_link_kind as enum ('answer');

-- ---------------------------------------------------------------------------
-- Content
-- ---------------------------------------------------------------------------
create table public.content_releases (
  version       integer primary key,
  manifest      jsonb not null default '{}'::jsonb,
  published_at  timestamptz not null default now()
);

create table public.situations (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  title_en    text not null,
  sort_order  integer not null default 0,
  is_premium  boolean not null default false
);

create table public.phrases (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,            -- the sheet's ID, e.g. GR-01
  situation_id     uuid not null references public.situations (id),
  ky_text          text not null,
  translit         text not null,
  en_text          text not null,
  formality        public.formality not null,
  addressee        public.addressee not null,
  family_id        text,                             -- forms of one phrase share this
  usage_note       text,
  culture_note     text,
  syllables        text[] not null default '{}',
  tags             text[] not null default '{}',
  level            integer not null default 1 check (level between 1 and 10),
  content_version  integer not null references public.content_releases (version)
);
create index phrases_situation_idx on public.phrases (situation_id);
create index phrases_family_idx on public.phrases (family_id) where family_id is not null;

create table public.phrase_audio (
  phrase_id     uuid not null references public.phrases (id) on delete cascade,
  variant       public.audio_variant not null,
  source        public.audio_source not null,
  storage_path  text not null,
  duration_ms   integer not null check (duration_ms > 0),
  reviewed_at   timestamptz,                         -- null = not yet checked by a native speaker
  primary key (phrase_id, variant)
);

create table public.phrase_links (
  from_phrase_id  uuid not null references public.phrases (id) on delete cascade,
  to_phrase_id    uuid not null references public.phrases (id) on delete cascade,
  kind            public.phrase_link_kind not null default 'answer',
  primary key (from_phrase_id, to_phrase_id, kind),
  check (from_phrase_id <> to_phrase_id)
);

create table public.stories (
  id        uuid primary key default gen_random_uuid(),
  slug      text not null unique,
  title_en  text not null
);

create table public.story_nodes (
  story_id          uuid not null references public.stories (id) on delete cascade,
  node_id           text not null,
  speaker           text not null,
  phrase_id         uuid references public.phrases (id),
  accepted_answers  jsonb not null default '[]'::jsonb,
  next              jsonb not null default '[]'::jsonb,
  primary key (story_id, node_id)
);

-- ---------------------------------------------------------------------------
-- Learners
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  username      text check (username ~ '^[a-z0-9_]{3,20}$'),
  is_guest      boolean not null default true,
  display_name  text check (char_length(display_name) <= 40),
  daily_goal    integer not null default 5 check (daily_goal in (3, 5, 10)),
  timezone      text not null default 'Asia/Bishkek',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (username) where username is not null;

create table public.review_logs (
  id           uuid primary key,                     -- generated on the phone, so retries are harmless
  user_id      uuid not null references auth.users (id) on delete cascade,
  phrase_id    uuid not null references public.phrases (id),
  card_type    public.card_type not null,
  rating       smallint not null check (rating between 1 and 4),
  source       public.review_source not null,
  reviewed_at  timestamptz not null
);
create index review_logs_user_time_idx on public.review_logs (user_id, reviewed_at);

create table public.cards (
  user_id     uuid not null references auth.users (id) on delete cascade,
  phrase_id   uuid not null references public.phrases (id),
  card_type   public.card_type not null,
  due         timestamptz not null,
  stability   double precision not null,
  difficulty  double precision not null,
  reps        integer not null default 0,
  lapses      integer not null default 0,
  primary key (user_id, phrase_id, card_type)
);

create table public.speech_attempts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  phrase_id   uuid not null references public.phrases (id),
  transcript  text not null,
  score       smallint not null check (score between 0 and 100),
  word_marks  jsonb not null,
  audio_path  text,                                  -- null unless the learner opted in
  created_at  timestamptz not null default now()
);
create index speech_attempts_user_time_idx on public.speech_attempts (user_id, created_at);

create table public.xp_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('review', 'speech', 'lesson', 'battle_win', 'streak_bonus')),
  amount      integer not null check (amount > 0),
  ref_id      uuid,
  created_at  timestamptz not null default now()
);
create index xp_events_user_time_idx on public.xp_events (user_id, created_at);

create table public.daily_usage (
  user_id        uuid not null references auth.users (id) on delete cascade,
  day            date not null,                      -- in the learner's own timezone
  new_phrases    integer not null default 0 check (new_phrases >= 0),
  speech_checks  integer not null default 0 check (speech_checks >= 0),
  primary key (user_id, day)
);

create table public.leagues (
  id      uuid primary key default gen_random_uuid(),
  week    date not null,                             -- Monday of the league week
  tier    integer not null check (tier between 1 and 10),
  cohort  integer not null,
  unique (week, tier, cohort)
);

create table public.league_members (
  league_id  uuid not null references public.leagues (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  week_xp    integer not null default 0,
  rank       integer,
  primary key (league_id, user_id)
);
create index league_members_user_idx on public.league_members (user_id);

create table public.battles (
  id          uuid primary key default gen_random_uuid(),
  challenger  uuid not null references auth.users (id) on delete cascade,
  opponent    uuid references auth.users (id) on delete set null,  -- null = recorded past turn
  seed        integer not null,
  status      public.battle_status not null default 'waiting',
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '48 hours'
);

create table public.battle_turns (
  battle_id     uuid not null references public.battles (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  prompt_index  smallint not null check (prompt_index between 0 and 9),
  score         smallint not null check (score between 0 and 100),
  primary key (battle_id, user_id, prompt_index)
);

create table public.battle_queue (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  level      integer not null,
  queued_at  timestamptz not null default now()
);

create table public.entitlements (
  user_id     uuid not null references auth.users (id) on delete cascade,
  product     text not null,
  is_active   boolean not null,
  expires_at  timestamptz,
  updated_at  timestamptz not null default now(),
  primary key (user_id, product)
);

create table public.push_tokens (
  user_id   uuid not null references auth.users (id) on delete cascade,
  token     text not null,
  platform  text not null check (platform in ('ios', 'android')),
  primary key (user_id, token)
);

create table public.user_reports (
  id                uuid primary key default gen_random_uuid(),
  reporter_id       uuid not null references auth.users (id) on delete cascade,
  reported_user_id  uuid not null references auth.users (id) on delete cascade,
  reason            text not null check (char_length(reason) between 1 and 500),
  created_at        timestamptz not null default now(),
  check (reporter_id <> reported_user_id)
);

-- ---------------------------------------------------------------------------
-- Profiles follow auth.users: created on sign-up, is_guest kept in step
-- ---------------------------------------------------------------------------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, is_guest)
  values (new.id, coalesce(new.is_anonymous, false));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.handle_user_upgraded() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
     set is_guest = coalesce(new.is_anonymous, false), updated_at = now()
   where user_id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_upgraded
  after update of is_anonymous on auth.users
  for each row when (old.is_anonymous is distinct from new.is_anonymous)
  execute function public.handle_user_upgraded();

-- ---------------------------------------------------------------------------
-- Premium and daily limits (called only by server functions)
-- ---------------------------------------------------------------------------
create function public.is_premium(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.entitlements e
     where e.user_id = p_user and e.is_active
       and (e.expires_at is null or e.expires_at > now())
  );
$$;

-- Counts one use if the learner is under today's cap and returns true; returns false at the cap.
-- Free: 5 new phrases and 10 speech checks a day. Premium: no phrase cap, 200 checks (fair use).
create function public.consume_daily_quota(p_user uuid, p_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_day     date;
  v_premium boolean := public.is_premium(p_user);
  v_cap     integer;
  v_used    integer;
begin
  if p_kind not in ('new_phrase', 'speech_check') then
    raise exception 'unknown quota kind: %', p_kind;
  end if;

  select (now() at time zone p.timezone)::date into v_day
    from public.profiles p where p.user_id = p_user;
  if v_day is null then
    raise exception 'no profile for user %', p_user;
  end if;

  v_cap := case
    when p_kind = 'new_phrase'   and v_premium then null
    when p_kind = 'new_phrase'                 then 5
    when p_kind = 'speech_check' and v_premium then 200
    else 10
  end;

  insert into public.daily_usage (user_id, day) values (p_user, v_day)
  on conflict (user_id, day) do nothing;

  select case when p_kind = 'new_phrase' then u.new_phrases else u.speech_checks end
    into v_used
    from public.daily_usage u
   where u.user_id = p_user and u.day = v_day
     for update;

  if v_cap is not null and v_used >= v_cap then
    return false;
  end if;

  update public.daily_usage u
     set new_phrases   = u.new_phrases   + (p_kind = 'new_phrase')::int,
         speech_checks = u.speech_checks + (p_kind = 'speech_check')::int
   where u.user_id = p_user and u.day = v_day;
  return true;
end;
$$;

revoke execute on function public.is_premium(uuid) from public, anon, authenticated;
revoke execute on function public.consume_daily_quota(uuid, text) from public, anon, authenticated;

-- Helper for league policies; security definer avoids a policy that queries its own table.
create function public.is_league_member(p_league uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.league_members m
     where m.league_id = p_league and m.user_id = (select auth.uid())
  );
$$;

-- Usernames are public (leagues, battles); nothing else about a learner is.
create view public.public_profiles as
  select user_id, username from public.profiles where username is not null;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.content_releases enable row level security;
alter table public.situations       enable row level security;
alter table public.phrases          enable row level security;
alter table public.phrase_audio     enable row level security;
alter table public.phrase_links     enable row level security;
alter table public.stories          enable row level security;
alter table public.story_nodes      enable row level security;
alter table public.profiles         enable row level security;
alter table public.review_logs      enable row level security;
alter table public.cards            enable row level security;
alter table public.speech_attempts  enable row level security;
alter table public.xp_events        enable row level security;
alter table public.daily_usage      enable row level security;
alter table public.leagues          enable row level security;
alter table public.league_members   enable row level security;
alter table public.battles          enable row level security;
alter table public.battle_turns     enable row level security;
alter table public.battle_queue     enable row level security;
alter table public.entitlements     enable row level security;
alter table public.push_tokens      enable row level security;
alter table public.user_reports     enable row level security;

-- Content: any signed-in learner (guests included) reads; only the service role writes.
create policy "content readable" on public.content_releases for select to authenticated using (true);
create policy "content readable" on public.situations       for select to authenticated using (true);
create policy "content readable" on public.phrases          for select to authenticated using (true);
create policy "content readable" on public.phrase_audio     for select to authenticated using (reviewed_at is not null);
create policy "content readable" on public.phrase_links     for select to authenticated using (true);
create policy "content readable" on public.stories          for select to authenticated using (true);
create policy "content readable" on public.story_nodes      for select to authenticated using (true);

-- Profiles: owner reads and updates own row; is_guest and user_id cannot be changed by the owner.
create policy "own profile readable" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own profile editable" on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke update on public.profiles from anon, authenticated;
grant update (username, display_name, daily_goal, timezone, updated_at) on public.profiles to authenticated;

-- Review log: owner inserts and reads; append-only.
create policy "own reviews readable" on public.review_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own reviews insertable" on public.review_logs for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Owner reads; only server functions write.
create policy "own cards readable"        on public.cards           for select to authenticated using (user_id = (select auth.uid()));
create policy "own attempts readable"     on public.speech_attempts for select to authenticated using (user_id = (select auth.uid()));
create policy "own xp readable"           on public.xp_events       for select to authenticated using (user_id = (select auth.uid()));
create policy "own usage readable"        on public.daily_usage     for select to authenticated using (user_id = (select auth.uid()));
create policy "own entitlements readable" on public.entitlements    for select to authenticated using (user_id = (select auth.uid()));

-- Leagues: readable by members of that league.
create policy "league readable by members" on public.leagues for select to authenticated
  using (public.is_league_member(id));
create policy "standings readable by members" on public.league_members for select to authenticated
  using (public.is_league_member(league_id));

-- Battles: the two players read; server writes.
create policy "players read battle" on public.battles for select to authenticated
  using ((select auth.uid()) in (challenger, opponent));
create policy "players read turns" on public.battle_turns for select to authenticated
  using (exists (select 1 from public.battles b where b.id = battle_id));

-- battle_queue: no policies, server only.

-- Push tokens: owner manages own.
create policy "own tokens readable"  on public.push_tokens for select to authenticated using (user_id = (select auth.uid()));
create policy "own tokens insertable" on public.push_tokens for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own tokens deletable" on public.push_tokens for delete to authenticated using (user_id = (select auth.uid()));

-- Reports: anyone signed in files one as themselves; nobody reads them through the API.
create policy "file own report" on public.user_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

-- Nothing is open to the logged-out anon role: guests sign in anonymously first.
revoke all on all tables in schema public from anon;
grant select on public.public_profiles to authenticated;
revoke all on public.public_profiles from anon;

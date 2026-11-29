-- Family leaderboard.
--
-- A league links households (e.g. Jake's and his parents'), so adults in
-- different households can compare training. Normal RLS still keeps every
-- table household-only: other households' data is read only through
-- public.league_board(), which returns adults who opted in, and only the
-- *change* in body metrics for athletes who chose to share it (never raw
-- weight, waist or body fat).

-- Per-athlete opt-ins.
alter table public.athletes add column if not exists on_leaderboard boolean not null default true;
alter table public.athletes add column if not exists share_body_trend boolean not null default false;

-- Smart-scale body fat, logged next to weight and waist.
alter table public.body_metrics add column if not exists body_fat_pct numeric check (body_fat_pct > 0 and body_fat_pct < 75);

create table if not exists public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  join_code text not null unique check (join_code ~ '^[A-Z0-9]{6}$'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.league_members (
  league_id uuid not null references public.leagues (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, household_id)
);
-- One league per household keeps the board simple.
create unique index if not exists league_members_one_per_household on public.league_members (household_id);

-- Weekly challenge results. One row per attempt; the board uses the best per week.
create table if not exists public.challenge_entries (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  week_start date not null,
  challenge_id text not null check (char_length(challenge_id) between 1 and 40),
  value numeric not null check (value > 0 and value <= 10000),
  created_at timestamptz not null default now()
);
create index if not exists challenge_entries_athlete_idx on public.challenge_entries (athlete_id, week_start);

alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
alter table public.challenge_entries enable row level security;

create or replace function public.is_league_member(p_league uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.league_members lm
    join public.household_members m on m.household_id = lm.household_id
    where lm.league_id = p_league and m.user_id = auth.uid()
  );
$$;

drop policy if exists leagues_select on public.leagues;
create policy leagues_select on public.leagues
  for select to authenticated using (public.is_league_member(id));

drop policy if exists league_members_select on public.league_members;
create policy league_members_select on public.league_members
  for select to authenticated using (public.is_league_member(league_id));

-- Leaving: an owner can remove their own household.
drop policy if exists league_members_delete on public.league_members;
create policy league_members_delete on public.league_members
  for delete to authenticated using (public.is_household_owner(household_id));

drop policy if exists challenge_entries_all on public.challenge_entries;
create policy challenge_entries_all on public.challenge_entries
  for all to authenticated
  using (public.is_household_member(public.athlete_household(athlete_id)))
  with check (public.is_household_member(public.athlete_household(athlete_id)));

-- Create a league for the caller's household (owner only). Returns the join code.
create or replace function public.create_league(p_name text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household uuid;
  v_league uuid;
  v_code text;
begin
  select m.household_id into v_household from public.household_members m
  where m.user_id = auth.uid() and m.role = 'owner' order by m.created_at limit 1;
  if v_household is null then raise exception 'Only a household owner can start a league.'; end if;
  if exists (select 1 from public.league_members where household_id = v_household) then
    raise exception 'Your household is already in a league.';
  end if;
  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.leagues where join_code = v_code);
  end loop;
  insert into public.leagues (name, join_code, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'Family league'), v_code, auth.uid())
  returning id into v_league;
  insert into public.league_members (league_id, household_id) values (v_league, v_household);
  return v_code;
end;
$$;

-- Join a league by code (owner only).
create or replace function public.join_league(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household uuid;
  v_league uuid;
begin
  select m.household_id into v_household from public.household_members m
  where m.user_id = auth.uid() and m.role = 'owner' order by m.created_at limit 1;
  if v_household is null then raise exception 'Only a household owner can join a league.'; end if;
  if exists (select 1 from public.league_members where household_id = v_household) then
    raise exception 'Your household is already in a league. Leave it first.';
  end if;
  select id into v_league from public.leagues where join_code = upper(trim(p_code));
  if v_league is null then raise exception 'No league with that code.'; end if;
  insert into public.league_members (league_id, household_id) values (v_league, v_household);
  return v_league;
end;
$$;

-- Everything the board needs, for the caller's league (null when not in one).
create or replace function public.league_board()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_league uuid;
  v_result jsonb;
begin
  select lm.league_id into v_league
  from public.league_members lm
  join public.household_members m on m.household_id = lm.household_id
  where m.user_id = auth.uid()
  limit 1;
  if v_league is null then return null; end if;

  with hh as (
    select household_id from public.league_members where league_id = v_league
  ), ath as (
    select a.* from public.athletes a
    where a.household_id in (select household_id from hh) and a.kind = 'adult' and a.on_leaderboard
  ), sess as (
    select s.id, s.athlete_id, s.workout_id, s.performed_on, s.completed
    from public.sessions s
    where s.athlete_id in (select id from ath) and s.performed_on >= current_date - 400
  ), body as (
    -- Change over (up to) the last 35 days: first vs latest reading, per metric.
    select a.id as athlete_id,
      (select jsonb_build_object(
          'weight_lb', (array_agg(b.bodyweight_lb order by b.measured_on desc) filter (where b.bodyweight_lb is not null))[1]
                     - (array_agg(b.bodyweight_lb order by b.measured_on) filter (where b.bodyweight_lb is not null))[1],
          'waist_in', (array_agg(b.waist_in order by b.measured_on desc) filter (where b.waist_in is not null))[1]
                    - (array_agg(b.waist_in order by b.measured_on) filter (where b.waist_in is not null))[1],
          'body_fat_pct', (array_agg(b.body_fat_pct order by b.measured_on desc) filter (where b.body_fat_pct is not null))[1]
                        - (array_agg(b.body_fat_pct order by b.measured_on) filter (where b.body_fat_pct is not null))[1],
          'days', max(b.measured_on) - min(b.measured_on),
          'readings', count(*))
       from public.body_metrics b
       where b.athlete_id = a.id and b.measured_on >= current_date - 35) as trend
    from ath a where a.share_body_trend
  )
  select jsonb_build_object(
    'league', (select jsonb_build_object('id', l.id, 'name', l.name, 'join_code', l.join_code) from public.leagues l where l.id = v_league),
    'athletes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'name', a.name, 'household_id', a.household_id,
        'household_name', (select h.name from public.households h where h.id = a.household_id),
        'kind', a.kind, 'has_pullup_bar', a.has_pullup_bar, 'has_dip_bars', a.has_dip_bars,
        'custom_rotation', a.custom_rotation,
        'first_session', (select min(s.performed_on) from public.sessions s where s.athlete_id = a.id),
        'share_body_trend', a.share_body_trend) order by a.created_at) from ath a), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(to_jsonb(s) order by s.performed_on) from sess s), '[]'::jsonb),
    'sets', coalesce((select jsonb_agg(jsonb_build_object(
        'session_id', l.session_id, 'exercise_id', l.exercise_id, 'set_number', l.set_number,
        'reps', l.reps, 'weight_lb', l.weight_lb, 'seconds', l.seconds, 'side', l.side))
      from public.set_logs l where l.session_id in (select id from sess)), '[]'::jsonb),
    'challenges', coalesce((select jsonb_agg(jsonb_build_object(
        'athlete_id', c.athlete_id, 'week_start', c.week_start, 'challenge_id', c.challenge_id,
        'value', c.value, 'created_at', c.created_at) order by c.created_at)
      from public.challenge_entries c where c.athlete_id in (select id from ath)), '[]'::jsonb),
    'body', coalesce((select jsonb_agg(jsonb_build_object('athlete_id', b.athlete_id, 'trend', b.trend)) from body b), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function public.is_league_member(uuid) from public, anon;
revoke all on function public.create_league(text) from public, anon;
revoke all on function public.join_league(text) from public, anon;
revoke all on function public.league_board() from public, anon;
grant execute on function public.is_league_member(uuid) to authenticated;
grant execute on function public.create_league(text) to authenticated;
grant execute on function public.join_league(text) to authenticated;
grant execute on function public.league_board() to authenticated;

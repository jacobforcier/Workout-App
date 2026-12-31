-- Workouts in progress. One per athlete, updated as sets are done, so a reload,
-- a back swipe or a closed tab doesn't lose the workout. The row is removed when
-- the workout is saved or discarded. session_id is the id the finished session
-- will get, so saving twice can't create two sessions.

create table if not exists public.session_drafts (
  athlete_id uuid primary key references public.athletes (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  session_id uuid not null,
  workout_id text not null,
  started_at timestamptz not null,
  state jsonb not null check (jsonb_typeof(state) = 'object' and pg_column_size(state) < 200000),
  updated_at timestamptz not null default now()
);
create index if not exists session_drafts_household_idx on public.session_drafts (household_id);

alter table public.session_drafts enable row level security;
revoke all on public.session_drafts from anon;
grant select, insert, update, delete on public.session_drafts to authenticated;

drop policy if exists session_drafts_all on public.session_drafts;
create policy session_drafts_all on public.session_drafts
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id) and public.athlete_household(athlete_id) = household_id);

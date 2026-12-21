-- Workout analyzer: heart rate and a written read for a session, plus each
-- athlete's own heart-rate zones. Private to the person, like food logs: an
-- athlete linked to a login is visible only to that login.

create table if not exists public.session_analysis (
  session_id uuid primary key references public.sessions (id) on delete cascade,
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  -- [[seconds from start, bpm], ...] averaged into short buckets
  hr_samples jsonb check (hr_samples is null or jsonb_typeof(hr_samples) = 'array'),
  hr_avg integer check (hr_avg between 30 and 250),
  hr_peak integer check (hr_peak between 30 and 250),
  calories integer check (calories >= 0),
  -- Written by a coach after a check-in; the app writes its own read when empty.
  coach_read text check (char_length(coach_read) <= 1000),
  updated_at timestamptz not null default now()
);
create index if not exists session_analysis_athlete_idx on public.session_analysis (athlete_id);

alter table public.session_analysis enable row level security;
drop policy if exists session_analysis_all on public.session_analysis;
create policy session_analysis_all on public.session_analysis
  for all to authenticated
  using (public.can_see_athlete_food(athlete_id))
  with check (
    public.can_see_athlete_food(athlete_id)
    and exists (select 1 from public.sessions s where s.id = session_id and s.athlete_id = session_analysis.athlete_id)
  );

-- Lowest bpm of zones 2, 3, 4 and 5. null = not set.
alter table public.athletes add column if not exists hr_zones integer[]
  check (hr_zones is null or cardinality(hr_zones) = 4);

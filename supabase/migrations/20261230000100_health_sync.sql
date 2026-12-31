-- Weight (and body fat) from Apple Health. A web page can't read Health, so an
-- iPhone Shortcut sends readings to sync_body_metrics() with a personal key.
-- The key can only add weight and body fat for its own athlete; it can't read
-- anything. Only its hash is stored.

alter table public.body_metrics add column if not exists source text not null default 'manual' check (source in ('manual', 'health'));

create table if not exists public.body_sync_keys (
  athlete_id uuid primary key references public.athletes (id) on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.body_sync_keys enable row level security;
revoke all on public.body_sync_keys from anon, authenticated;
grant select (athlete_id, created_at, last_used_at), delete on public.body_sync_keys to authenticated;
drop policy if exists body_sync_keys_own on public.body_sync_keys;
create policy body_sync_keys_own on public.body_sync_keys
  for all to authenticated using (public.can_see_athlete_food(athlete_id));

-- Makes a new key (replacing any old one) and returns it, once.
create or replace function public.create_body_sync_key(p_athlete uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.can_see_athlete_food(p_athlete) then
    raise exception 'That profile isn''t yours.';
  end if;
  insert into public.body_sync_keys (athlete_id, key_hash)
  values (p_athlete, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'))
  on conflict (athlete_id) do update set key_hash = excluded.key_hash, created_at = now(), last_used_at = null;
  return v_key;
end;
$$;

-- One reading a day from matching lists of values and dates, one per line, as
-- Shortcuts writes them ("178.2 lb", "2026-12-30T07:01:00-05:00" or
-- "Dec 30, 2026 at 7:01 AM"). Dates are the phone's local time. Stepping on the
-- scale again within half an hour replaces the first try.
create or replace function public.health_readings(p_values text, p_dates text)
returns table (day date, value numeric, is_kg boolean)
language plpgsql
stable
set search_path = public
as $$
declare
  v_values text[] := array(select btrim(x) from regexp_split_to_table(coalesce(p_values, ''), E'[\r\n]+') with ordinality t(x, i) where btrim(x) <> '' order by i);
  v_dates text[] := array(select btrim(x) from regexp_split_to_table(coalesce(p_dates, ''), E'[\r\n]+') with ordinality t(x, i) where btrim(x) <> '' order by i);
begin
  if cardinality(v_values) <> cardinality(v_dates) then
    raise exception 'Got % readings but % dates. Use the Value and the Start Date of the same Health Samples.', cardinality(v_values), cardinality(v_dates);
  end if;
  if cardinality(v_values) > 400 then
    raise exception 'Too many readings at once. Send the last 7 days.';
  end if;
  return query
  with raw as (
    select
      case when d ~ '^\d{4}-\d{2}-\d{2}' then left(d, 19)::timestamp
           else replace(regexp_replace(d, U&'[\00A0\202F]', ' ', 'g'), ' at ', ' ')::timestamp end as at,
      substring(v from '\d+(?:\.\d+)?')::numeric as n,
      v ~* 'kg' as kg
    from unnest(v_values, v_dates) as t(v, d)
  ), timed as (
    select r.*, min(r.at) over (partition by r.at::date) as first_at from raw r where r.n is not null
  )
  select distinct on (t.at::date) t.at::date, t.n, t.kg
  from timed t
  where t.at <= t.first_at + interval '30 minutes'
    and t.at::date between current_date - 400 and current_date + 1
  order by t.at::date, t.at desc;
end;
$$;

create or replace function public.sync_body_metrics(
  p_key text,
  p_weight text default '',
  p_weight_dates text default '',
  p_fat text default '',
  p_fat_dates text default ''
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_athlete uuid;
  v_row uuid;
  v_days integer := 0;
  v_last text := '';
  r record;
begin
  update public.body_sync_keys set last_used_at = now()
  where key_hash = encode(sha256(convert_to(btrim(coalesce(p_key, '')), 'UTF8')), 'hex')
  returning athlete_id into v_athlete;
  if v_athlete is null then
    raise exception 'That key isn''t valid. Make a new one in the app: Progress, Body.';
  end if;

  for r in
    select coalesce(w.day, f.day) as day, w.lb, f.pct
    from (
      select h.day, round(case when h.is_kg then h.value * 2.2046226 else h.value end, 1) as lb
      from public.health_readings(p_weight, p_weight_dates) h
    ) w
    full join (
      select h.day, round(case when h.value <= 1 then h.value * 100 else h.value end, 1) as pct
      from public.health_readings(p_fat, p_fat_dates) h
    ) f on f.day = w.day
    order by 1
  loop
    if r.lb not between 50 and 700 or r.pct not between 2 and 70 then
      raise exception '% on % doesn''t look right, so nothing was saved.', coalesce(r.lb || ' lb', r.pct || '%'), r.day;
    end if;
    select b.id into v_row from public.body_metrics b
    where b.athlete_id = v_athlete and b.measured_on = r.day
    order by b.source = 'manual' desc, b.id limit 1;
    if v_row is null then
      insert into public.body_metrics (athlete_id, measured_on, bodyweight_lb, body_fat_pct, source)
      values (v_athlete, r.day, r.lb, r.pct, 'health');
    else
      -- Numbers typed in the app stay; Health only fills the gaps in them.
      update public.body_metrics b set
        bodyweight_lb = case when b.source = 'health' then coalesce(r.lb, b.bodyweight_lb) else coalesce(b.bodyweight_lb, r.lb) end,
        body_fat_pct = case when b.source = 'health' then coalesce(r.pct, b.body_fat_pct) else coalesce(b.body_fat_pct, r.pct) end
      where b.id = v_row;
    end if;
    v_days := v_days + 1;
    if r.lb is not null then
      v_last := format(' Latest: %s lb, %s.', r.lb, to_char(r.day, 'Mon FMDD'));
    end if;
  end loop;

  if v_days = 0 then return 'Connected, but there were no new readings to send.'; end if;
  return format('Synced %s %s.%s', v_days, case when v_days = 1 then 'day' else 'days' end, v_last);
end;
$$;

revoke all on function public.create_body_sync_key(uuid) from public, anon;
revoke all on function public.health_readings(text, text) from public, anon, authenticated;
revoke all on function public.sync_body_metrics(text, text, text, text, text) from public;
grant execute on function public.create_body_sync_key(uuid) to authenticated;
-- The Shortcut isn't signed in; the key is what lets it in.
grant execute on function public.sync_body_metrics(text, text, text, text, text) to anon, authenticated;

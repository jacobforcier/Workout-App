-- Food logs and nutrition targets are private to the person they belong to.
-- An athlete linked to a login (athletes.user_id) is visible only to that login.
-- Athletes with no login (kids) stay visible to their household, as before.
-- The service role (Claude logging meals) bypasses RLS and is unaffected.

create or replace function public.can_see_athlete_food(athlete_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.athletes a
    where a.id = can_see_athlete_food.athlete_id
      and (
        a.user_id = auth.uid()
        or (a.user_id is null and public.is_household_member(a.household_id))
      )
  );
$$;

drop policy if exists meal_entries_all on public.meal_entries;
create policy meal_entries_all on public.meal_entries
  for all using (public.can_see_athlete_food(athlete_id))
  with check (public.can_see_athlete_food(athlete_id));

drop policy if exists nutrition_targets_all on public.nutrition_targets;
create policy nutrition_targets_all on public.nutrition_targets
  for all using (public.can_see_athlete_food(athlete_id))
  with check (public.can_see_athlete_food(athlete_id));

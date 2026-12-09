-- Nutrition diary: a food catalogue (seeded from INDB and USDA, plus each
-- lifter's own foods), named servings, the daily diary, saved meals, and the
-- RPCs the diary screens call. See docs/superpowers/specs/2026-12-05-nutrition-diary-design.md.
--
-- RLS follows 20261119140000_rls_policy_cleanup.sql: `to authenticated`,
-- `(select auth.uid())` evaluated once per query, explicit WITH CHECK. Every
-- RPC is security invoker, so RLS applies inside it too.
--
-- Diary entries copy the food's nutrition in at log time (snapshot fields), so
-- editing or deleting a food, or removing a whole dataset, never changes past days.
--
-- pg_trgm goes in the `extensions` schema (Supabase's convention; the advisor
-- flags extensions in `public`). Functions that use its operators add
-- `extensions` to their search_path.
--
-- Rollback:
--   drop function public.copy_meal(date, date, text);
--   drop function public.log_saved_meal(uuid, date, text);
--   drop function public.recent_foods(int);
--   drop function public.search_foods(text, int);
--   drop table public.saved_meal_items, public.saved_meals, public.food_log_entries,
--              public.food_servings, public.foods;
--   drop function public.immutable_aliases_text(text[]);
--   alter table public.profiles drop column calorie_target_override,
--                               drop column protein_target_override;
--   (pg_trgm is left installed; nothing else depends on it being absent.)

create extension if not exists pg_trgm with schema extensions;

-- ── Tables ──────────────────────────────────────────────────────────────────

-- Macros are per 100 g. created_by null = shared catalogue row.
create table if not exists public.foods (
  id          uuid primary key default gen_random_uuid(),
  name        text    not null,
  aliases     text[]  not null default '{}',
  source      text    not null check (source in ('indb', 'usda', 'user', 'off')),
  source_ref  text,
  kcal        numeric not null check (kcal >= 0),
  protein_g   numeric not null check (protein_g >= 0),
  carbs_g     numeric not null check (carbs_g >= 0),
  fat_g       numeric not null check (fat_g >= 0),
  fiber_g     numeric check (fiber_g is null or fiber_g >= 0),
  is_verified boolean not null default false,
  created_by  uuid references auth.users(id) on delete cascade,
  barcode     text,
  -- The seed script upserts on this, so it can be re-run safely.
  unique (source, source_ref),
  unique (created_by, barcode)
);

-- No row is needed for grams: the UI always offers them.
create table if not exists public.food_servings (
  id      uuid    primary key default gen_random_uuid(),
  food_id uuid    not null references public.foods(id) on delete cascade,
  label   text    not null,
  grams   numeric not null check (grams > 0)
);

create table if not exists public.food_log_entries (
  id            uuid    primary key default gen_random_uuid(),
  user_id       uuid    not null references auth.users(id) on delete cascade,
  -- The lifter's local date, not a UTC timestamp.
  logged_on     date    not null,
  meal          text    not null check (meal in ('breakfast', 'lunch', 'snacks', 'dinner')),
  -- Null for quick add, and once the food is deleted; the snapshot remains.
  food_id       uuid    references public.foods(id) on delete set null,
  name          text    not null,
  serving_label text,
  quantity      numeric not null check (quantity > 0),
  grams         numeric check (grams is null or grams > 0),
  kcal          numeric not null check (kcal >= 0),
  protein_g     numeric not null check (protein_g >= 0),
  carbs_g       numeric not null check (carbs_g >= 0),
  fat_g         numeric not null check (fat_g >= 0),
  created_at    timestamptz not null default now()
);

create table if not exists public.saved_meals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.saved_meal_items (
  id            uuid    primary key default gen_random_uuid(),
  saved_meal_id uuid    not null references public.saved_meals(id) on delete cascade,
  food_id       uuid    not null references public.foods(id) on delete cascade,
  serving_label text,
  quantity      numeric not null check (quantity > 0),
  grams         numeric not null check (grams > 0),
  position      int     not null
);

-- Bounds catch typos (an extra zero) rather than judge the target.
alter table public.profiles
  add column if not exists calorie_target_override int
    check (calorie_target_override is null or calorie_target_override between 800 and 6000),
  add column if not exists protein_target_override int
    check (protein_target_override is null or protein_target_override between 20 and 400);

-- ── Indexes ─────────────────────────────────────────────────────────────────

-- array_to_string is only STABLE (it calls the element type's output
-- function), so an index can't use it directly. For text[] the result never
-- changes, which makes this wrapper safe to declare IMMUTABLE.
create or replace function public.immutable_aliases_text(p_aliases text[])
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select pg_catalog.array_to_string(p_aliases, ' ')
$$;

create index if not exists idx_foods_name_trgm
  on public.foods using gin (name extensions.gin_trgm_ops);
create index if not exists idx_foods_aliases_trgm
  on public.foods using gin (public.immutable_aliases_text(aliases) extensions.gin_trgm_ops);

create index if not exists idx_food_log_entries_user_logged_on on public.food_log_entries (user_id, logged_on);
-- Foreign-key indexes: the cascades and the child-table policies filter on these.
create index if not exists idx_food_log_entries_food_id    on public.food_log_entries (food_id);
create index if not exists idx_food_servings_food_id       on public.food_servings (food_id);
create index if not exists idx_saved_meals_user_id         on public.saved_meals (user_id);
create index if not exists idx_saved_meal_items_meal_id    on public.saved_meal_items (saved_meal_id);
create index if not exists idx_saved_meal_items_food_id    on public.saved_meal_items (food_id);

-- ── RLS ─────────────────────────────────────────────────────────────────────

alter table public.foods            enable row level security;
alter table public.food_servings    enable row level security;
alter table public.food_log_entries enable row level security;
alter table public.saved_meals      enable row level security;
alter table public.saved_meal_items enable row level security;

-- Catalogue rows are written only by the seed script (service key, run
-- locally). From the app, a lifter writes only their own user/OFF foods.
create policy "users read catalogue and own foods" on public.foods
  for select to authenticated
  using (created_by is null or created_by = (select auth.uid()));
create policy "users insert own foods" on public.foods
  for insert to authenticated
  with check (created_by = (select auth.uid()) and source in ('user', 'off'));
create policy "users update own foods" on public.foods
  for update to authenticated
  using (created_by = (select auth.uid()) and source in ('user', 'off'))
  with check (created_by = (select auth.uid()) and source in ('user', 'off'));
create policy "users delete own foods" on public.foods
  for delete to authenticated
  using (created_by = (select auth.uid()) and source in ('user', 'off'));

-- Servings follow their food: readable where the food is, writable where the
-- food is writable.
create policy "users read servings of visible foods" on public.food_servings
  for select to authenticated
  using (food_id in (
    select f.id from public.foods f
    where f.created_by is null or f.created_by = (select auth.uid())));
create policy "users insert servings of own foods" on public.food_servings
  for insert to authenticated
  with check (food_id in (
    select f.id from public.foods f
    where f.created_by = (select auth.uid()) and f.source in ('user', 'off')));
create policy "users update servings of own foods" on public.food_servings
  for update to authenticated
  using (food_id in (
    select f.id from public.foods f
    where f.created_by = (select auth.uid()) and f.source in ('user', 'off')))
  with check (food_id in (
    select f.id from public.foods f
    where f.created_by = (select auth.uid()) and f.source in ('user', 'off')));
create policy "users delete servings of own foods" on public.food_servings
  for delete to authenticated
  using (food_id in (
    select f.id from public.foods f
    where f.created_by = (select auth.uid()) and f.source in ('user', 'off')));

-- A row may only point at a food the owner can see, so nobody can link (and
-- later cascade through) another lifter's private food by guessing its id.
create policy "users own food log entries" on public.food_log_entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (food_id is null or food_id in (
      select f.id from public.foods f
      where f.created_by is null or f.created_by = (select auth.uid()))));

create policy "users own saved meals" on public.saved_meals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "users own saved meal items" on public.saved_meal_items
  for all to authenticated
  using (saved_meal_id in (select m.id from public.saved_meals m where m.user_id = (select auth.uid())))
  with check (
    saved_meal_id in (select m.id from public.saved_meals m where m.user_id = (select auth.uid()))
    and food_id in (
      select f.id from public.foods f
      where f.created_by is null or f.created_by = (select auth.uid())));

-- ── RPCs ────────────────────────────────────────────────────────────────────

-- Trigram match on name and aliases, plus a substring match so short or
-- partial queries ("pan" → paneer) still hit. Own foods rank first, then foods
-- the caller logged in the last 30 days, then closeness of the match.
-- Queries under 2 characters return nothing: they would match most of the
-- catalogue. %, _ and \ in the query are matched literally, not as wildcards.
create or replace function public.search_foods(p_query text, p_limit int default 20)
returns setof public.foods
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select f.*
  from public.foods f
  where char_length(trim(p_query)) >= 2
    and (f.created_by is null or f.created_by = (select auth.uid()))
    and (f.name % trim(p_query)
         or public.immutable_aliases_text(f.aliases) % trim(p_query)
         or f.name ilike '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%')
  order by
    (f.created_by is not distinct from (select auth.uid())) desc,
    exists (
      select 1 from public.food_log_entries e
      where e.user_id = (select auth.uid())
        and e.food_id = f.id
        and e.logged_on >= current_date - 30) desc,
    greatest(similarity(f.name, trim(p_query)),
             similarity(public.immutable_aliases_text(f.aliases), trim(p_query))) desc,
    f.name
  limit greatest(1, least(p_limit, 50))
$$;

-- Distinct foods by when the caller last logged them, each with the serving
-- and quantity used that time, so re-logging is one tap. Flat columns rather
-- than a nested `foods` composite, so supabase-js gets plain rows.
create or replace function public.recent_foods(p_limit int default 20)
returns table (
  id            uuid,
  name          text,
  aliases       text[],
  source        text,
  source_ref    text,
  kcal          numeric,
  protein_g     numeric,
  carbs_g       numeric,
  fat_g         numeric,
  fiber_g       numeric,
  is_verified   boolean,
  created_by    uuid,
  barcode       text,
  serving_label text,
  quantity      numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  select f.id, f.name, f.aliases, f.source, f.source_ref,
         f.kcal, f.protein_g, f.carbs_g, f.fat_g, f.fiber_g,
         f.is_verified, f.created_by, f.barcode,
         latest.serving_label, latest.quantity
  from (
    select distinct on (e.food_id) e.food_id, e.serving_label, e.quantity, e.created_at
    from public.food_log_entries e
    where e.user_id = (select auth.uid())
      and e.food_id is not null
    order by e.food_id, e.created_at desc
  ) latest
  join public.foods f on f.id = latest.food_id
  order by latest.created_at desc
  limit greatest(1, least(p_limit, 50))
$$;

-- Expands a saved meal into snapshot diary entries. Only the caller's own
-- meal is read, so another user's meal id inserts nothing. Returns rows inserted.
--
-- Date guards here and in copy_meal allow one day of slack for time zones (the
-- DB runs in UTC); the server action checks the lifter's exact local date.
-- They are inlined rather than shared: a helper would need EXECUTE granted to
-- authenticated (these run as the caller), which would expose it as an RPC.
--
-- Each row's created_at is offset by its position, so the diary, which lists
-- a meal's entries by created_at, shows them in the saved meal's order.
create or replace function public.log_saved_meal(p_saved_meal_id uuid, p_logged_on date, p_meal text)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  inserted_count int;
begin
  if p_meal is null or p_meal not in ('breakfast', 'lunch', 'snacks', 'dinner') then
    raise exception 'Unknown meal: %', p_meal;
  end if;
  if p_logged_on is null or p_logged_on > current_date + 1 then
    raise exception 'Cannot log food on a future date: %', p_logged_on;
  end if;

  insert into public.food_log_entries
    (user_id, logged_on, meal, food_id, name, serving_label, quantity, grams,
     kcal, protein_g, carbs_g, fat_g, created_at)
  select (select auth.uid()), p_logged_on, p_meal, f.id, f.name, i.serving_label, i.quantity, i.grams,
         round(f.kcal      * i.grams / 100, 1),
         round(f.protein_g * i.grams / 100, 1),
         round(f.carbs_g   * i.grams / 100, 1),
         round(f.fat_g     * i.grams / 100, 1),
         now() + i.position * interval '1 millisecond'
  from public.saved_meal_items i
  join public.saved_meals m on m.id = i.saved_meal_id
  join public.foods f       on f.id = i.food_id
  where m.id = p_saved_meal_id
    and m.user_id = (select auth.uid());

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

-- Copies the caller's entries for one meal on p_from to the same meal on p_to,
-- snapshot values unchanged and in their original order. Returns rows inserted.
create or replace function public.copy_meal(p_from date, p_to date, p_meal text)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  inserted_count int;
begin
  if p_meal is null or p_meal not in ('breakfast', 'lunch', 'snacks', 'dinner') then
    raise exception 'Unknown meal: %', p_meal;
  end if;
  if p_from is null or p_from > current_date + 1 then
    raise exception 'Cannot copy from a future date: %', p_from;
  end if;
  if p_to is null or p_to > current_date + 1 then
    raise exception 'Cannot log food on a future date: %', p_to;
  end if;
  if p_from = p_to then
    raise exception 'Cannot copy a meal onto the same day: %', p_to;
  end if;

  insert into public.food_log_entries
    (user_id, logged_on, meal, food_id, name, serving_label, quantity, grams,
     kcal, protein_g, carbs_g, fat_g, created_at)
  select (select auth.uid()), p_to, e.meal, e.food_id, e.name, e.serving_label, e.quantity, e.grams,
         e.kcal, e.protein_g, e.carbs_g, e.fat_g,
         now() + (row_number() over (order by e.created_at, e.id)) * interval '1 millisecond'
  from public.food_log_entries e
  where e.user_id = (select auth.uid())
    and e.logged_on = p_from
    and e.meal = p_meal;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke execute on function public.search_foods(text, int)               from public, anon;
revoke execute on function public.recent_foods(int)                     from public, anon;
revoke execute on function public.log_saved_meal(uuid, date, text)      from public, anon;
revoke execute on function public.copy_meal(date, date, text)           from public, anon;
grant execute on function public.search_foods(text, int)                to authenticated;
grant execute on function public.recent_foods(int)                      to authenticated;
grant execute on function public.log_saved_meal(uuid, date, text)       to authenticated;
grant execute on function public.copy_meal(date, date, text)            to authenticated;

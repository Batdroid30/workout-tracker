-- Rank exact and prefix matches above fuzzy ones in search_foods.
--
-- Trigram similarity alone ranked "Soya roti" above "Chapati/Roti" for the
-- query "roti": the shorter name scores higher even though "roti" is an
-- alias of Chapati/Roti. A match tier now sits between the caller's own and
-- recent foods and the similarity score:
--   0  the name, any alias, or any "/"-separated part of the name equals the query
--   1  the name or any alias starts with the query
--   2  everything else
-- Matching and the other ranking keys are unchanged.
--
-- Rollback: re-run the search_foods definition from
-- 20261206120000_nutrition_diary.sql.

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
    case
      when lower(f.name) = lower(trim(p_query))
        or exists (select 1 from unnest(f.aliases) a where lower(a) = lower(trim(p_query)))
        or exists (select 1 from unnest(string_to_array(lower(f.name), '/')) part
                   where trim(part) = lower(trim(p_query)))
        then 0
      when starts_with(lower(f.name), lower(trim(p_query)))
        or exists (select 1 from unnest(f.aliases) a where starts_with(lower(a), lower(trim(p_query))))
        then 1
      else 2
    end,
    greatest(similarity(f.name, trim(p_query)),
             similarity(public.immutable_aliases_text(f.aliases), trim(p_query))) desc,
    f.name
  limit greatest(1, least(p_limit, 50))
$$;

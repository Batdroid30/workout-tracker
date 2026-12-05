-- The coach's daily limit counted messages since midnight in a time zone the
-- browser sends in the tz cookie. A lifter could change that cookie to move
-- "midnight" and get more than the limit in a real day. The limit now counts
-- the last 24 hours, which needs no time zone at all.
--
-- The three-argument version stays for now and ignores its time zone, so the
-- app version deployed before this migration keeps working. Drop it once this
-- app version is live.
--
-- Rollback: re-run 20261202120000_coach_limit_atomic.sql, then
--   drop function public.claim_coach_message(uuid, integer);

create or replace function public.claim_coach_message(p_user_id uuid, p_daily_limit integer)
returns uuid  -- the new usage row, or null when the limit is reached
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_used     integer;
  v_usage_id uuid;
begin
  -- Per-user lock: simultaneous requests queue here and see each other's rows.
  perform pg_advisory_xact_lock(hashtextextended('coach_usage:' || p_user_id::text, 0));

  select count(*) into v_used
  from public.coach_usage
  where user_id = p_user_id and created_at >= now() - interval '24 hours';

  if v_used >= p_daily_limit then
    return null;
  end if;

  insert into public.coach_usage (user_id) values (p_user_id)
  returning id into v_usage_id;
  return v_usage_id;
end;
$$;

revoke all on function public.claim_coach_message(uuid, integer) from public;
grant execute on function public.claim_coach_message(uuid, integer) to authenticated;

create or replace function public.claim_coach_message(p_user_id uuid, p_time_zone text, p_daily_limit integer)
returns uuid
language sql
security invoker
set search_path = public
as $$
  select public.claim_coach_message(p_user_id, p_daily_limit);
$$;

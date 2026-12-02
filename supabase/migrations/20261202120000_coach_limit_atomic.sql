-- The coach's daily message limit counted coach_usage rows, but a row was only
-- written after the coach had finished replying. Several messages sent at once
-- all read the same count and all got through. The day also started at UTC
-- midnight (05:30 in India) instead of the lifter's own midnight.
--
-- claim_coach_message takes a per-user lock, counts today's messages in the
-- lifter's time zone and records the new one in the same transaction, before
-- the coach is called. Simultaneous requests now queue on the lock and see
-- each other's rows.
--
-- coach_usage stays append-only for users (no update grant), so the token
-- counts are filled in afterwards by record_coach_tokens, which can only touch
-- the caller's own rows and never changes how many rows there are.
--
-- Rollback:
--   drop function public.claim_coach_message(uuid, text, integer);
--   drop function public.record_coach_tokens(uuid, integer, integer);

create or replace function public.claim_coach_message(p_user_id uuid, p_time_zone text, p_daily_limit integer)
returns uuid  -- the new usage row, or null when today's limit is reached
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_time_zone text := case
    when exists (select 1 from pg_timezone_names where name = p_time_zone) then p_time_zone
    else 'UTC'
  end;
  v_day_start timestamptz := date_trunc('day', now() at time zone v_time_zone) at time zone v_time_zone;
  v_used      integer;
  v_usage_id  uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('coach_usage:' || p_user_id::text, 0));

  select count(*) into v_used
  from public.coach_usage
  where user_id = p_user_id and created_at >= v_day_start;

  if v_used >= p_daily_limit then
    return null;
  end if;

  insert into public.coach_usage (user_id) values (p_user_id)
  returning id into v_usage_id;
  return v_usage_id;
end;
$$;

revoke all on function public.claim_coach_message(uuid, text, integer) from public;
grant execute on function public.claim_coach_message(uuid, text, integer) to authenticated;

-- security definer because users have no update grant on coach_usage.
-- Scoped to auth.uid(), so a caller can only fill in their own rows.
create or replace function public.record_coach_tokens(p_usage_id uuid, p_tokens_in integer, p_tokens_out integer)
returns void
language sql
security definer
set search_path = public
as $$
  update public.coach_usage
  set tokens_in = p_tokens_in, tokens_out = p_tokens_out
  where id = p_usage_id and user_id = auth.uid();
$$;

revoke all on function public.record_coach_tokens(uuid, integer, integer) from public;
grant execute on function public.record_coach_tokens(uuid, integer, integer) to authenticated;

-- A coach message is claimed against the limit before the coach is called,
-- so a reply that failed still used up one of the lifter's messages.
-- release_coach_message deletes the claim when the reply fails.
--
-- security definer because users have no delete grant on coach_usage. It can
-- only touch the caller's own rows, and only ones whose tokens were never
-- recorded (both still 0, their default), so a finished reply can't be given
-- back to reset the limit.
--
-- Rollback: drop function public.release_coach_message(uuid);

create or replace function public.release_coach_message(p_usage_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.coach_usage
  where id = p_usage_id
    and user_id = auth.uid()
    and tokens_in = 0
    and tokens_out = 0;
$$;

revoke all on function public.release_coach_message(uuid) from public;
grant execute on function public.release_coach_message(uuid) to authenticated;

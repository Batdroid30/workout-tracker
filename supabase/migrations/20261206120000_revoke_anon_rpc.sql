-- These functions are only for signed-in lifters, but Supabase grants execute
-- on new public functions to the anon role directly, so the migrations'
-- "revoke all ... from public" never took it away. Signed-out callers could
-- not change anything (the security definer ones are scoped to auth.uid(),
-- the others run under RLS), but they had no reason to reach them either.
--
-- Rollback: grant execute on each function below to anon.

revoke execute on function public.claim_coach_message(uuid, integer) from anon;
revoke execute on function public.claim_coach_message(uuid, text, integer) from anon;
revoke execute on function public.record_coach_tokens(uuid, integer, integer) from anon;
revoke execute on function public.release_coach_message(uuid) from anon;
revoke execute on function public.transition_coach_proposal(uuid, text, text, text) from anon;
revoke execute on function public.save_workout(uuid, jsonb, jsonb) from anon;

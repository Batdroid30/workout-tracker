-- Applying a coach proposal read its status, applied it, then wrote "applied"
-- back. Two taps at once both read "pending" and both applied it (a routine
-- created twice), and if the status write failed a later tap applied it again.
--
-- transition_coach_proposal moves one proposal from one status to another in
-- a single locked call and reports whether it did. The app claims a proposal
-- (pending -> applied) before applying it and hands it back if the apply
-- fails, so only one tap can ever apply it.
--
-- security invoker: RLS on coach_messages keeps it to the caller's own
-- conversations.
--
-- Rollback: drop function public.transition_coach_proposal(uuid, text, text, text);

create or replace function public.transition_coach_proposal(
  p_message_id  uuid,
  p_proposal_id text,
  p_from        text,
  p_to          text
)
returns boolean  -- false when the proposal is missing or no longer in p_from
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_metadata jsonb;
  v_index    integer;
begin
  if p_to not in ('pending', 'applied', 'dismissed') then
    raise exception 'Unknown proposal status: %', p_to;
  end if;

  select metadata into v_metadata
  from public.coach_messages
  where id = p_message_id
  for update;

  if v_metadata is null then
    return false;
  end if;

  select proposal.position - 1 into v_index
  from jsonb_array_elements(coalesce(v_metadata -> 'proposals', '[]'::jsonb))
    with ordinality as proposal(value, position)
  where proposal.value ->> 'id' = p_proposal_id
    and proposal.value ->> 'status' = p_from;

  if v_index is null then
    return false;
  end if;

  update public.coach_messages
  set metadata = jsonb_set(v_metadata, array['proposals', v_index::text, 'status'], to_jsonb(p_to))
  where id = p_message_id;
  return true;
end;
$$;

revoke all on function public.transition_coach_proposal(uuid, text, text, text) from public;
grant execute on function public.transition_coach_proposal(uuid, text, text, text) to authenticated;

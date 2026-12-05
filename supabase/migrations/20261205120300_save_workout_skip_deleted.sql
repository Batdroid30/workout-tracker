-- A custom exercise deleted while a workout using it was in progress broke
-- the workout_exercises foreign key. The save is all or nothing, so the whole
-- workout failed, and every retry failed the same way until the lifter
-- discarded the session.
--
-- save_workout now skips exercises that no longer exist, the same way it
-- already drops a deleted routine, and returns their ids in
-- skipped_exercise_ids so the app can say which ones weren't saved. Their sets
-- can't be kept: a set has to belong to an exercise.
--
-- Same signature as before, so it replaces the function in place. The app
-- reads skipped_exercise_ids as optional, so either order of migrating and
-- deploying works.
--
-- Rollback: re-run 20261201120000_save_workout_once.sql (from "create or
-- replace function" down).

-- Returns:     { workout_id, started_at, already_saved, skipped_exercise_ids,
--              sets: [{ id, exercise_id, weight_kg, reps, is_warmup, set_number }] }

create or replace function public.save_workout(p_user_id uuid, p_workout jsonb, p_exercises jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row        public.workouts := jsonb_populate_record(null::public.workouts, p_workout);
  v_workout_id uuid;
  v_started_at timestamptz;
  v_saved      boolean := false;
  v_we_id      uuid;
  v_exercise   jsonb;
  v_order      integer := 0;
  v_skipped    jsonb := '[]'::jsonb;
begin
  -- The routine was deleted mid-session: keep the workout, drop the link.
  if v_row.routine_id is not null
     and not exists (select 1 from public.routines where id = v_row.routine_id) then
    v_row.routine_id := null;
  end if;

  insert into public.workouts (
    user_id, client_id, title, started_at, completed_at, duration_seconds,
    bodyweight_kg, routine_id, week_type, is_deload
  ) values (
    p_user_id, v_row.client_id, v_row.title, v_row.started_at, v_row.completed_at, v_row.duration_seconds,
    v_row.bodyweight_kg, v_row.routine_id, v_row.week_type, v_row.is_deload
  )
  on conflict (user_id, client_id) do nothing
  returning id, started_at into v_workout_id, v_started_at;

  if v_workout_id is null then
    -- An earlier attempt already saved this session.
    v_saved := true;
    select id, started_at into v_workout_id, v_started_at
    from public.workouts
    where user_id = p_user_id and client_id = v_row.client_id;
  else
    for v_exercise in
      select entry.value from jsonb_array_elements(p_exercises) with ordinality as entry(value, position)
      order by entry.position
    loop
      -- Deleted mid-session: skip it rather than fail the whole workout.
      if not exists (select 1 from public.exercises where id = (v_exercise->>'exercise_id')::uuid) then
        v_skipped := v_skipped || jsonb_build_array(v_exercise->>'exercise_id');
        continue;
      end if;

      insert into public.workout_exercises (workout_id, exercise_id, order_index, superset_group)
      values (v_workout_id, (v_exercise->>'exercise_id')::uuid, v_order, (v_exercise->>'superset_group')::uuid)
      returning id into v_we_id;
      v_order := v_order + 1;

      insert into public.sets (
        workout_exercise_id, set_number, weight_kg, reps, rpe, is_warmup,
        rpe_source, suggested_weight_kg, suggested_reps, completed_at
      )
      select v_we_id, s.ordinality, r.weight_kg, r.reps, r.rpe, r.is_warmup,
             r.rpe_source, r.suggested_weight_kg, r.suggested_reps, now()
      from jsonb_array_elements(coalesce(v_exercise->'sets', '[]'::jsonb)) with ordinality as s(value, ordinality)
      cross join lateral jsonb_populate_record(null::public.sets, s.value) as r;
    end loop;
  end if;

  return jsonb_build_object(
    'workout_id',    v_workout_id,
    'started_at',    v_started_at,
    'already_saved', v_saved,
    'skipped_exercise_ids', v_skipped,
    'sets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'exercise_id', we.exercise_id, 'weight_kg', s.weight_kg,
        'reps', s.reps, 'is_warmup', coalesce(s.is_warmup, false), 'set_number', s.set_number
      ) order by we.order_index, s.set_number)
      from public.sets s
      join public.workout_exercises we on we.id = s.workout_exercise_id
      where we.workout_id = v_workout_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.save_workout(uuid, jsonb, jsonb) from public;
grant execute on function public.save_workout(uuid, jsonb, jsonb) to authenticated;

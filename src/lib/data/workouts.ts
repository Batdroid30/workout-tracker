import { cache } from 'react'
import { z } from 'zod'
import { getSupabaseServer } from '@/lib/supabase/server'
import { DatabaseError } from '@/lib/errors'
import { calculate1RM } from '@/lib/algorithms'
import { setVolume, workoutBodyweight } from '@/lib/load'
import type { PRType } from '@/types/database'
import type { FinishPayload } from '@/lib/workout-session'
import type { WeekKind } from '@/lib/suggestions/types'
import type { WorkoutItem } from '@/types/workout-history'
import { splitPage, type HistoryCursor } from './history-page'

// ── Helpers ───────────────────────────────────────────────────────────────────

function groupPRTypesBySet(rows: { set_id: string; pr_type: PRType }[]): Map<string, PRType[]> {
  const map = new Map<string, PRType[]>()
  rows.forEach(pr => {
    const existing = map.get(pr.set_id) ?? []
    existing.push(pr.pr_type)
    map.set(pr.set_id, existing)
  })
  return map
}

function attachPRTypes<T extends { workout_exercises: any[] }>(
  workouts: T[],
  prSetMap: Map<string, PRType[]>,
): (T & { prTypes: PRType[] })[] {
  return workouts.map(w => {
    const typeSet = new Set<PRType>()
    w.workout_exercises.forEach((we: any) => {
      ;(we.sets ?? []).forEach((s: any) => {
        prSetMap.get(s.id)?.forEach(t => typeSet.add(t))
      })
    })
    return { ...w, prTypes: Array.from(typeSet) }
  })
}

// ── Read functions ────────────────────────────────────────────────────────────
// React cache() deduplicates calls within a single request.
// No persistent server-side cache — every page load gets fresh data.

// Home's "Latest" card falls back to this when there is no recent PR.
export const getLastCompletedWorkout = cache(async (userId: string) => {
  const supabase = await getSupabaseServer()

  const { data, error } = await supabase
    .from('workouts')
    .select(`
      id, title, started_at, duration_seconds, bodyweight_kg,
      workout_exercises (
        exercise:exercises ( name ),
        sets ( weight_kg, reps, is_warmup )
      )
    `)
    .eq('user_id', userId)
    .not('completed_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw new DatabaseError('Failed to fetch last completed workout', error)
  return data
})

const HISTORY_PAGE_SIZE = 20

type DataClient = Awaited<ReturnType<typeof getSupabaseServer>>

function isPRType(value: string): value is PRType {
  return value === 'best_weight' || value === 'best_volume' || value === 'best_1rm'
}

// Filters by the page's workout ids (at most HISTORY_PAGE_SIZE uuids) rather than
// every set id, which would put hundreds of uuids in the request URL.
async function fetchPRSetMapForWorkouts(
  supabase: DataClient,
  uid: string,
  workoutIds: string[],
): Promise<Map<string, PRType[]>> {
  if (workoutIds.length === 0) return new Map()
  const { data, error } = await supabase
    .from('personal_records')
    .select('set_id, pr_type, sets!inner(workout_exercises!inner(workout_id))')
    .eq('user_id', uid)
    .in('sets.workout_exercises.workout_id', workoutIds)
  if (error) throw new DatabaseError('Failed to fetch history personal records', error)

  const rows = (data ?? []).flatMap(pr =>
    pr.set_id !== null && isPRType(pr.pr_type) ? [{ set_id: pr.set_id, pr_type: pr.pr_type }] : [],
  )
  return groupPRTypesBySet(rows)
}

export async function getWorkoutHistoryPage(
  userId: string,
  cursor: HistoryCursor | null,
): Promise<{ workouts: WorkoutItem[]; hasMore: boolean }> {
  const supabase = await getSupabaseServer()

  // Fetch one row beyond the page so hasMore needs no separate count query.
  let query = supabase
    .from('workouts')
    .select(`
      id, title, started_at, duration_seconds, bodyweight_kg,
      workout_exercises (
        exercise:exercises ( name, muscle_group, secondary_muscles ),
        sets ( id, weight_kg, reps, is_warmup )
      )
    `)
    .eq('user_id', userId)
    .order('started_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(HISTORY_PAGE_SIZE + 1)

  if (cursor) {
    // Keyset paging: rows strictly after the cursor, with id breaking timestamp ties.
    // Unlike OFFSET, deleting an already-loaded row cannot make a row get skipped.
    // Normalised to UTC "Z" form so the value has no characters PostgREST treats specially.
    const startedAt = new Date(cursor.startedAt).toISOString()
    query = query.or(`started_at.lt.${startedAt},and(started_at.eq.${startedAt},id.lt.${cursor.id})`)
  }

  const { data, error } = await query

  if (error) {
    console.error('Failed to fetch workout history:', error.message)
    throw new DatabaseError('Failed to fetch workout history', error)
  }

  const { items, hasMore } = splitPage(data ?? [], HISTORY_PAGE_SIZE)
  const prSetMap = await fetchPRSetMapForWorkouts(supabase, userId, items.map(w => w.id))

  return { workouts: attachPRTypes(items, prSetMap), hasMore }
}

/** Volume of a `sets` row joined with workout_exercises → exercise name and workout bodyweight. */
function setVolumeFromRow(set: any): number {
  const we       = Array.isArray(set.workout_exercises) ? set.workout_exercises[0] : set.workout_exercises
  const exercise = Array.isArray(we?.exercise) ? we.exercise[0] : we?.exercise
  const workout  = Array.isArray(we?.workouts) ? we.workouts[0] : we?.workouts
  return setVolume(Number(set.weight_kg) || 0, Number(set.reps) || 0, exercise?.name ?? '', workoutBodyweight(workout?.bodyweight_kg))
}

export const getWorkoutsSummary = cache(async (userId: string) => {
  const supabase = await getSupabaseServer()

  // Summed in SQL: downloading every set grew with history and was cut off
  // at PostgREST's 1000-row limit. Uses the same volume rule as setVolume().
  const { data, error } = await supabase.rpc('get_workout_totals', { p_user_id: userId }).single()

  if (error) throw new DatabaseError('Failed to fetch workout totals', error)

  // numeric arrives from PostgREST as a string
  return { totalWorkouts: Number(data.total_workouts), totalVolume: Number(data.total_volume) }
})

export const getVolumeHistory = cache(async (
  userId: string,
  weeks = 8,
): Promise<{ date: string; volume: number }[]> => {
  const supabase = await getSupabaseServer()

  const since = new Date()
  since.setDate(since.getDate() - weeks * 7)

  const { data, error } = await supabase
    .from('sets')
    .select(`
      weight_kg,
      reps,
      completed_at,
      workout_exercises!inner(exercise:exercises(name), workouts!inner(user_id, bodyweight_kg))
    `)
    .eq('workout_exercises.workouts.user_id', userId)
    .gte('completed_at', since.toISOString())
    .order('completed_at', { ascending: true })

  if (error) throw new DatabaseError('Failed to fetch volume history', error)
  if (!data) return []

  const volumeByDate = data.reduce((acc: Record<string, number>, set: any) => {
    if (!set.completed_at) return acc
    const date = new Date(set.completed_at).toISOString().split('T')[0]
    acc[date] = (acc[date] || 0) + setVolumeFromRow(set)
    return acc
  }, {})

  return Object.entries(volumeByDate).map(([date, volume]) => ({ date, volume }))
})

export const getExercise1RMHistory = cache(async (
  userId: string,
  exerciseId: string,
): Promise<{ date: string; value: number }[]> => {
  const supabase = await getSupabaseServer()

  const { data, error } = await supabase
    .from('sets')
    .select(`
      weight_kg,
      reps,
      completed_at,
      workout_exercises!inner(exercise_id, workouts!inner(user_id))
    `)
    .eq('workout_exercises.workouts.user_id', userId)
    .eq('workout_exercises.exercise_id', exerciseId)
    .order('completed_at', { ascending: true })

  if (error) throw new DatabaseError('Failed to fetch 1RM history', error)
  if (!data) return []

  const best1RMByDate = data.reduce((acc: Record<string, number>, set) => {
    if (!set.completed_at) return acc
    const date = new Date(set.completed_at).toISOString().split('T')[0]
    const e1rm = calculate1RM(set.weight_kg || 0, set.reps || 0)
    if (!acc[date] || e1rm > acc[date]) acc[date] = e1rm
    return acc
  }, {})

  return Object.entries(best1RMByDate).map(([date, value]) => ({ date, value }))
})

export const getWorkoutById = cache(async (workoutId: string, userId: string) => {
  const supabase = await getSupabaseServer()

  const { data, error } = await supabase
    .from('workouts')
    .select(`
      id,
      user_id,
      title,
      started_at,
      completed_at,
      duration_seconds,
      notes,
      bodyweight_kg,
      workout_exercises (
        id,
        exercise_id,
        order_index,
        exercise:exercises ( id, name, muscle_group, secondary_muscles, equipment ),
        sets (
          id,
          set_number,
          weight_kg,
          reps,
          rpe,
          is_warmup
        )
      )
    `)
    .order('order_index', { foreignTable: 'workout_exercises', ascending: true })
    .order('set_number', { foreignTable: 'workout_exercises.sets', ascending: true })
    .eq('id', workoutId)
    .single()

  if (error) {
    console.error('Failed to fetch workout details:', error.message)
    throw new DatabaseError('Failed to fetch workout details', error)
  }

  return data
})

// ── Write functions ───────────────────────────────────────────────────────────

export interface SavedSetForPR {
  id: string
  exerciseId: string
  exerciseName: string
  weight_kg: number
  reps: number
  is_warmup: boolean
  set_number: number
}

export interface WorkoutWeek {
  weekType: WeekKind | null
  isDeload: boolean | null
}

const SavedWorkoutSchema = z.object({
  workout_id: z.string(),
  started_at: z.string(),
  already_saved: z.boolean(),
  // Optional: the function only sends it from 20261205120300 on.
  skipped_exercise_ids: z.array(z.string()).default([]),
  sets: z.array(z.object({
    id: z.string(),
    exercise_id: z.string(),
    weight_kg: z.number(),
    reps: z.number(),
    is_warmup: z.boolean(),
    set_number: z.number(),
  })),
})

function toWorkoutRow(workout: FinishPayload, week: WorkoutWeek) {
  // workout.started_at is a Date in the active-workout store; the DB column
  // is a timestamptz expecting an ISO string.
  const startedAt = new Date(workout.started_at)
  return {
    client_id: workout.client_id ?? null,
    title: workout.title,
    started_at: startedAt.toISOString(),
    completed_at: new Date().toISOString(),
    bodyweight_kg: workout.bodyweight_kg ?? null,
    routine_id: workout.routine_id ?? null,
    week_type: week.weekType,
    is_deload: week.isDeload,
    duration_seconds: Math.floor((Date.now() - startedAt.getTime()) / 1000),
  }
}

function toExerciseRows(workout: FinishPayload) {
  return workout.exercises.map(entry => ({
    exercise_id: entry.exercise.id,
    superset_group: entry.superset_group ?? null,
    sets: entry.sets.filter(set => set.completed).map(set => ({
      weight_kg: set.weight_kg,
      reps: set.reps,
      rpe: set.rpe,
      is_warmup: set.is_warmup,
      rpe_source: set.rpe_source ?? null,
      suggested_weight_kg: set.suggested_weight_kg ?? null,
      suggested_reps: set.suggested_reps ?? null,
    })),
  }))
}

// One database call, so the workout is saved completely or not at all. The
// session's client_id makes a retry return the copy already saved instead of
// adding a second one (see migration 20261201120000_save_workout_once.sql).
export async function saveActiveWorkout(userId: string, workout: FinishPayload, week: WorkoutWeek) {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase.rpc('save_workout', {
    p_user_id: userId,
    p_workout: toWorkoutRow(workout, week),
    p_exercises: toExerciseRows(workout),
  })
  if (error) throw new DatabaseError('Failed to save workout', error)

  const saved = SavedWorkoutSchema.safeParse(data)
  if (!saved.success) throw new DatabaseError('Unexpected reply when saving workout', saved.error)

  const exerciseNames = new Map(workout.exercises.map(entry => [entry.exercise.id, entry.exercise.name]))
  const savedSets: SavedSetForPR[] = saved.data.sets.map(set => ({
    id: set.id,
    exerciseId: set.exercise_id,
    exerciseName: exerciseNames.get(set.exercise_id) ?? '',
    weight_kg: set.weight_kg,
    reps: set.reps,
    is_warmup: set.is_warmup,
    set_number: set.set_number,
  }))

  return {
    workout: { id: saved.data.workout_id, started_at: saved.data.started_at },
    savedSets,
    alreadySaved: saved.data.already_saved,
    skippedExerciseNames: saved.data.skipped_exercise_ids.map(id => exerciseNames.get(id) ?? 'an exercise'),
  }
}

export async function deleteWorkout(workoutId: string, userId: string): Promise<void> {
  const supabase = await getSupabaseServer()

  const { error } = await supabase
    .from('workouts')
    .delete()
    .eq('id', workoutId)
    .eq('user_id', userId)

  if (error) {
    console.error('Failed to delete workout:', error.message)
    throw new DatabaseError('Failed to delete workout', error)
  }
}

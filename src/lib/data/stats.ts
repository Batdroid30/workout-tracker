import { cache } from 'react'
import { getSupabaseServer } from '@/lib/supabase/server'
import { calculate1RM } from '@/lib/algorithms'
import { prCandidates, beatsPR, isAssisted, effectiveLoad, workoutBodyweight } from '@/lib/load'
import type { PRType, PRCheckResult } from '@/types/database'
import { DatabaseError } from '@/lib/errors'
import { recentSessionsFrom, type RecentSession } from '@/lib/lift-range'

const RECENT_SESSION_COUNT = 5

// ── Types ─────────────────────────────────────────────────────────────────────

export interface PREvaluationResult {
  exerciseName: string
  prType: PRType
  oldValue: number | null
  newValue: number
}

// ── Helpers ───────────────────────────────────────────────────────────────────

// calculate1RM is imported from @/lib/algorithms (Epley + Brzycki averaged)

// ── Cached read functions ─────────────────────────────────────────────────────

export const getExerciseProgression = cache(async (userId: string, exerciseId: string) => {
  const supabase = await getSupabaseServer()

  const { data: prs, error: prsError } = await supabase
    .from('personal_records')
    .select('*')
    .eq('user_id', userId)
    .eq('exercise_id', exerciseId)
  if (prsError) throw new DatabaseError(`Failed to fetch personal records: ${prsError.message}`, prsError)

  const { data: workouts, error: workoutsError } = await supabase
    .from('workouts')
    .select(`
      id,
      started_at,
      bodyweight_kg,
      workout_exercises!inner (
        exercise_id,
        exercise:exercises ( name ),
        sets ( weight_kg, reps, is_warmup, set_number, completed_at )
      )
    `)
    .eq('user_id', userId)
    .eq('workout_exercises.exercise_id', exerciseId)
    .order('started_at', { ascending: true })
  if (workoutsError) throw new DatabaseError(`Failed to fetch exercise history: ${workoutsError.message}`, workoutsError)

  const progressionData: { date: string; maxWeight: number; best1RM: number; volume: number }[] = []

  workouts?.forEach(w => {
    let maxW = 0, best1 = 0, vol = 0
    const dateStr = new Date(w.started_at).toISOString().split('T')[0]
    const bodyweightKg = workoutBodyweight(w.bodyweight_kg)
    w.workout_exercises.forEach(we => {
      const exerciseName: string = (Array.isArray(we.exercise) ? we.exercise[0] : we.exercise)?.name ?? ''
      const assisted = isAssisted(exerciseName)
      we.sets.forEach(s => {
        // Only completed sets count, the same rule Progress uses, so both pages agree.
        if (!s.is_warmup && s.completed_at && s.weight_kg && s.reps) {
          const wgt = Number(s.weight_kg), reps = Number(s.reps)
          // For assisted lifts "maxWeight" is the best (lowest) assistance of the day
          if (assisted ? (maxW === 0 || wgt < maxW) : wgt > maxW) maxW = wgt
          const load = effectiveLoad(wgt, exerciseName, bodyweightKg)
          const e1rm = calculate1RM(load, reps)
          if (e1rm > best1) best1 = e1rm
          vol += load * reps
        }
      })
    })
    if (maxW > 0 || best1 > 0) {
      progressionData.push({ date: dateStr, maxWeight: maxW, best1RM: Math.round(best1 * 10) / 10, volume: vol })
    }
  })

  const sessions: RecentSession[] = recentSessionsFrom(
    (workouts ?? []).map(workout => ({
      id: workout.id,
      startedAt: workout.started_at,
      sets: workout.workout_exercises.flatMap(entry => entry.sets ?? []).filter(set => set.completed_at),
    })),
    RECENT_SESSION_COUNT,
  )

  return { prs: prs || [], progression: progressionData, sessions }
})

/**
 * Returns a map of set_id → PR types achieved on that set.
 * Used by the workout history detail page to badge individual sets.
 * Filters by workout id rather than set ids, so the page can run it
 * alongside the workout fetch instead of after it.
 */
export async function getWorkoutSetPRs(workoutId: string, userId: string): Promise<Map<string, string[]>> {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('personal_records')
    .select('pr_type, set_id, sets!inner(workout_exercises!inner(workout_id))')
    .eq('user_id', userId)
    .eq('sets.workout_exercises.workout_id', workoutId)

  if (error) throw new DatabaseError(`Failed to fetch workout PRs: ${error.message}`, error)

  const prMap = new Map<string, string[]>()
  data?.forEach(pr => {
    if (!pr.set_id) return
    const existing = prMap.get(pr.set_id) ?? []
    prMap.set(pr.set_id, [...existing, pr.pr_type])
  })

  return prMap
}

export const getWeeklyMuscleGroupStats = cache(async (userId: string) => {
  const supabase = await getSupabaseServer()

  const sevenDaysAgo = new Date()
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

  const { data: workouts } = await supabase
    .from('workouts')
    .select(`
      started_at,
      workout_exercises (
        exercise:exercises ( muscle_group, secondary_muscles ),
        sets ( id, is_warmup )
      )
    `)
    .eq('user_id', userId)
    .gte('started_at', sevenDaysAgo.toISOString())

  const muscleCounts: Record<string, number> = {
    chest: 0, back: 0, shoulders: 0, biceps: 0, triceps: 0, forearms: 0,
    quads: 0, hamstrings: 0, glutes: 0, calves: 0, core: 0, traps: 0, lats: 0
  }
  workouts?.forEach(w => {
    w.workout_exercises.forEach(we => {
      const group = we.exercise?.muscle_group
      const secondaries: string[] = we.exercise?.secondary_muscles ?? []
      const validSets = we.sets?.filter(s => !s.is_warmup).length || 0
      if (!group || validSets === 0) return

      muscleCounts[group] = (muscleCounts[group] || 0) + validSets

      // Secondary muscles credited at 50% — compounds provide a partial stimulus
      // to secondary movers, not a full training stimulus (RP methodology).
      // Accumulate as float; ceil is applied once when building the return array.
      for (const secondary of secondaries) {
        if (secondary in muscleCounts) {
          muscleCounts[secondary] = (muscleCounts[secondary] || 0) + validSets * 0.5
        }
      }
    })
  })

  return Object.keys(muscleCounts).map(group => ({
    subject: group.toUpperCase(),
    A: Math.ceil(muscleCounts[group]),
    fullMark: Math.max(10, ...Object.values(muscleCounts).map(Math.ceil)),
  }))
})

// ── Write functions (never cached) ────────────────────────────────────────────

// The PRs currently held by these sets. Used when a retried Finish finds the
// workout already saved: the first attempt recorded its PRs, so evaluating
// again finds nothing new. The value each one beat is no longer known.
export async function getPRsHeldBySets(
  userId: string,
  sets: Array<{ id: string; exerciseName: string }>,
): Promise<PREvaluationResult[]> {
  if (sets.length === 0) return []
  const exerciseNameBySet = new Map(sets.map(set => [set.id, set.exerciseName]))

  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('personal_records')
    .select('pr_type, value, set_id')
    .eq('user_id', userId)
    .in('set_id', sets.map(set => set.id))

  if (error) throw new DatabaseError('Failed to fetch personal records for workout', error)
  return (data ?? []).map(record => ({
    exerciseName: exerciseNameBySet.get(record.set_id ?? '') ?? '',
    prType:       record.pr_type as PRType,
    oldValue:     null,
    newValue:     Number(record.value),
  }))
}

export async function evaluateAndSavePRs(
  userId: string,
  workoutId: string,
  achievedAt: string,
  sets: Array<{
    id: string
    exerciseId: string
    exerciseName: string
    weight_kg: number
    reps: number
    is_warmup: boolean
  }>,
): Promise<PREvaluationResult[]> {
  const supabase = await getSupabaseServer()

  const { data: existingPRs } = await supabase
    .from('personal_records')
    .select('exercise_id, pr_type, value')
    .eq('user_id', userId)

  const prMap = new Map<string, number>()
  existingPRs?.forEach(pr => {
    prMap.set(`${pr.exercise_id}|${pr.pr_type}`, Number(pr.value))
  })

  const brokenPRs: PREvaluationResult[] = []

  // Keyed by `exerciseId|prType` — one entry per type per exercise.
  // Using a Map prevents duplicate rows when the same PR type is beaten
  // twice in one workout (e.g. set 3 then set 5 both beat chest best_1rm).
  // Without this, the batch upsert would contain two INSERT attempts for
  // the same (user_id, exercise_id, pr_type) and hit the unique constraint.
  type PRInsert = {
    user_id:     string
    exercise_id: string
    pr_type:     string
    reps:        number
    value:       number
    set_id:      string
    achieved_at: string
  }
  const upsertMap = new Map<string, PRInsert>()

  for (const set of sets) {
    if (set.is_warmup || !set.weight_kg || !set.reps) continue

    const weight = Number(set.weight_kg)
    const reps   = Number(set.reps)

    for (const check of prCandidates(weight, reps, set.exerciseName)) {
      const key          = `${set.exerciseId}|${check.type}`
      const currentValue = prMap.get(key)

      if (beatsPR(check.value, currentValue, check.type, set.exerciseName)) {
        brokenPRs.push({
          exerciseName: set.exerciseName,
          prType:       check.type,
          oldValue:     currentValue || null,
          newValue:     check.value,
        })
        // Advance the local bar — subsequent sets in this workout compare
        // against the new value, not the old DB value.
        prMap.set(key, check.value)

        // Overwrite any earlier entry for this key so only the highest
        // value from this workout session ends up in the batch.
        const entry: PRInsert = {
          user_id:     userId,
          exercise_id: set.exerciseId,
          pr_type:     check.type,
          reps,
          value:       check.value,
          set_id:      set.id,
          achieved_at: achievedAt,
        }
        upsertMap.set(key, entry)
      }
    }
  }

  if (upsertMap.size > 0) {
    const { error: upsertErr } = await supabase
      .from('personal_records')
      .upsert(Array.from(upsertMap.values()), {
        onConflict: 'user_id,exercise_id,pr_type',
      })
    if (upsertErr) throw new Error(`Failed to save PRs: ${upsertErr.message}`)
  }

  return brokenPRs
}

export async function evaluateAndSaveAllPRs(userId: string): Promise<void> {
  const supabase = await getSupabaseServer()

  const { data: allSets, error } = await supabase
    .from('sets')
    .select(`
      id, weight_kg, reps, is_warmup, completed_at,
      workout_exercises!inner (
        exercise_id,
        exercise:exercises ( name ),
        workouts!inner ( user_id, started_at )
      )
    `)
    .eq('workout_exercises.workouts.user_id', userId)
    .order('completed_at', { ascending: true })

  if (error) throw new Error(`Failed to fetch sets for PR recalculation: ${error.message}`)
  if (!allSets || allSets.length === 0) return

  const prMap = new Map<string, { value: number; set_id: string; achieved_at: string; reps: number }>()

  for (const set of allSets) {
    if (set.is_warmup || !set.weight_kg || !set.reps) continue
    const weight = Number(set.weight_kg), reps = Number(set.reps)
    const we = Array.isArray(set.workout_exercises) ? set.workout_exercises[0] : (set.workout_exercises as any)
    if (!we) continue
    const exerciseId = we.exercise_id
    const exercise = Array.isArray(we.exercise) ? we.exercise[0] : (we.exercise as any)
    const exerciseName: string = exercise?.name ?? ''
    const workout = Array.isArray(we.workouts) ? we.workouts[0] : (we.workouts as any)
    const achievedAt = workout?.started_at || set.completed_at

    for (const check of prCandidates(weight, reps, exerciseName)) {
      const key = `${exerciseId}|${check.type}`
      const cur = prMap.get(key)
      if (beatsPR(check.value, cur?.value, check.type, exerciseName)) prMap.set(key, { value: check.value, set_id: set.id, achieved_at: achievedAt, reps })
    }
  }

  const newPRsToUpsert = Array.from(prMap.entries()).map(([key, data]) => {
    const [exercise_id, pr_type] = key.split('|')
    return {
      user_id: userId, exercise_id, pr_type,
      value: data.value, reps: data.reps, set_id: data.set_id, achieved_at: data.achieved_at,
    }
  })

  if (newPRsToUpsert.length > 0) {
    const { error: upsertErr } = await supabase
      .from('personal_records')
      .upsert(newPRsToUpsert, { onConflict: 'user_id,exercise_id,pr_type' })
    if (upsertErr) throw new Error(`Failed to save PRs: ${upsertErr.message}`)
  }
}

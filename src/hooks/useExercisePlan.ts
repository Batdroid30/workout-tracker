'use client'

import { useMemo } from 'react'
import useSWR from 'swr'
import { useTrainingCycle } from '@/hooks/useTrainingCycle'
import { useWeightStep } from '@/hooks/useWeightStep'
import { FALLBACK_BODYWEIGHT_KG } from '@/lib/load'
import {
  fetchSuggestionHistory, fetchSuggestionProfile, fetchTodayReadinessAverage,
} from '@/lib/data/suggestion-history'
import {
  buildPlanContext, buildPlanData, historyOptions, settleSideLookups, toHookResult,
  type ExercisePlanResult,
} from '@/lib/suggestions/exercise-plan-input'
import { useWorkoutStore } from '@/store/workout.store'
import type { ActiveExercise } from '@/types/database'

const SWR_OPTIONS = { revalidateOnFocus: false }

/** Today's planned sets for one exercise, live-adjusted for completed sets, in display (storage) space. */
export function useExercisePlan(exercise: ActiveExercise): ExercisePlanResult {
  const exerciseId = exercise.exercise.id
  const options = historyOptions(exercise.exercise)
  const todayBodyweightKg = useWorkoutStore(s => s.userBodyweight) ?? FALLBACK_BODYWEIGHT_KG
  const { cycle, isLoading: isCycleLoading, error: cycleError } = useTrainingCycle()

  // Side lookups only fine-tune the plan: a failure is logged and falls back to a default.
  const profile = useSWR('user-profile-for-suggestions', fetchSuggestionProfile, sideLookupOptions('profile'))
  const readiness = useSWR('readiness-today', fetchTodayReadinessAverage, sideLookupOptions('readiness'))
  const step = useWeightStep(exerciseId)
  const history = useSWR(
    `suggestion-history-${exerciseId}-${options.isAssisted ? 'assisted' : 'load'}-${options.isBodyweightOnly ? 'bw' : 'kg'}`,
    () => fetchSuggestionHistory(exerciseId, options),
    SWR_OPTIONS,
  )

  const side = settleSideLookups({ profile, readiness, step })
  const isReady = history.data !== undefined && side !== null && !isCycleLoading
  // `side` is a new object each render; its fields are the stable inputs.
  const sideProfile = side?.profile
  const weightStep = side?.weightStep ?? null
  const readinessAverage = side?.readinessAverage ?? null

  const data = useMemo(() => {
    if (!isReady || !history.data || !sideProfile) return null
    const ctx = buildPlanContext({ exercise, cycle, profile: sideProfile, weightStep, readinessAverage })
    return buildPlanData({ history: history.data, ctx, exercise, todayBodyweightKg, now: new Date() })
  }, [isReady, history.data, cycle, sideProfile, weightStep, readinessAverage, exercise, todayBodyweightKg])

  // A failed cycle fetch must not fall back to the no-cycle week; that fallback is for users without a cycle.
  const failures = { history: history.error, cycle: cycleError }
  const isFatal = Boolean(history.error)
  return toHookResult(data, failures, !isReady && !isFatal)
}

function sideLookupOptions(name: string) {
  return { ...SWR_OPTIONS, onError: (error: unknown) => console.error(`Suggestion ${name} lookup failed; using the default`, error) }
}

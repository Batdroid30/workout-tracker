import { suggestRepSum } from '@/lib/algorithms'
import { assistanceFor, isAssisted, isWeightedBodyweight } from '@/lib/load'
import type { TrainingCycle } from '@/lib/training-cycle'
import type {
  ActiveExercise, ActiveSet, Exercise, ExperienceLevel, TrainingGoal, TrainingPhase,
} from '@/types/database'
import { sessionEfforts } from './effort'
import { hitRate, type HitRate } from './hit-rate'
import { adjustRemainingSets } from './live'
import { buildReason, noCycleContext, planExercise, withWeekOverrides } from './plan-exercise'
import { defaultWeightStep, toEquipmentKind } from './steps'
import { toStorageSets, type LoadKind } from './storage-space'
import type {
  ExercisePlan, LoggedSet, PastSession, PlanContext, PlanExplanation, SetSuggestion,
} from './types'

export interface SuggestionProfile {
  training_goal: TrainingGoal | null
  experience_level: ExperienceLevel | null
  training_phase: TrainingPhase | null
}

export interface ExercisePlanData {
  plan: ExercisePlan | null
  previous: PastSession | null
  hitRate: HitRate | null
}

export interface ExercisePlanResult extends ExercisePlanData {
  isLoading: boolean
  error: Error | null
}

interface PlanContextArgs {
  exercise: ActiveExercise
  cycle: TrainingCycle | null
  profile: SuggestionProfile
  weightStep: number | null
  readinessAverage: number | null
}

interface ResolvePlanArgs {
  history: PastSession[]
  ctx: PlanContext
  exercise: ActiveExercise
  todayBodyweightKg: number
  now: Date
}

function loadKindFor(exercise: Exercise): LoadKind {
  if (isAssisted(exercise.name)) return 'assisted'
  if (isWeightedBodyweight(exercise.name, exercise.equipment)) return 'weighted'
  return exercise.equipment?.toLowerCase() === 'bodyweight' ? 'bodyweight-only' : 'load'
}

export function historyOptions(exercise: Exercise): { isAssisted: boolean; isBodyweightOnly: boolean } {
  const kind = loadKindFor(exercise)
  return { isAssisted: kind === 'assisted', isBodyweightOnly: kind === 'bodyweight-only' }
}

function workingSets(exercise: ActiveExercise): ActiveSet[] {
  return exercise.sets.filter(set => !set.is_warmup)
}

function weekScheme(cycle: TrainingCycle | null, goal: TrainingGoal | null) {
  if (!cycle) return noCycleContext(goal)
  const { kind, repRange, rpeTarget } = cycle.scheme
  return { weekKind: kind, repRange: { ...repRange }, rpeTarget }
}

export function buildPlanContext(
  { exercise, cycle, profile, weightStep, readinessAverage }: PlanContextArgs,
): PlanContext {
  const equipment = toEquipmentKind(exercise.exercise.equipment)
  return {
    ...weekScheme(cycle, profile.training_goal),
    isDeloadWeek: cycle?.isDeloadWeek ?? false,
    phase: profile.training_phase,
    experience: profile.experience_level,
    movement: exercise.exercise.movement_pattern === 'isolation' ? 'isolation' : 'compound',
    equipment,
    weightStepKg: weightStep ?? defaultWeightStep(equipment),
    isBodyweightOnly: historyOptions(exercise.exercise).isBodyweightOnly,
    plannedSets: Math.max(workingSets(exercise).length, 1),
    readinessAverage,
  }
}

// Holding assistance (or added weight) constant across a bodyweight change means the load moves
// with bodyweight, so past loads are restated at today's bodyweight before planning.
function rebaseToToday(history: PastSession[], todayBodyweightKg: number): PastSession[] {
  return history.map(session => {
    const shift = todayBodyweightKg - session.bodyweightKg
    const rebase = (kg: number) => Math.max(0, kg + shift)
    const sets = session.sets.map(set => ({
      ...set,
      weightKg: rebase(set.weightKg),
      suggestedWeightKg: set.suggestedWeightKg === null ? null : rebase(set.suggestedWeightKg),
    }))
    return { ...session, sets }
  })
}

function toLoadKg(weightKg: number, kind: LoadKind, bodyweightKg: number): number {
  if (kind === 'assisted') return Math.max(0, bodyweightKg - weightKg)
  return kind === 'bodyweight-only' ? 0 : weightKg
}

function fromLoadKg(loadKg: number, kind: LoadKind, bodyweightKg: number): number {
  return kind === 'assisted' ? assistanceFor(loadKg, bodyweightKg) : loadKg
}

function completedLoggedSets(exercise: ActiveExercise, kind: LoadKind, bodyweightKg: number): LoggedSet[] {
  return workingSets(exercise)
    .filter(set => set.completed)
    .map(set => ({
      weightKg: toLoadKg(set.weight_kg, kind, bodyweightKg),
      reps: set.reps,
      rpe: set.rpe,
      rpeSource: set.rpe_source ?? null,
      suggestedWeightKg: set.suggested_weight_kg == null ? null : toLoadKg(set.suggested_weight_kg, kind, bodyweightKg),
      suggestedReps: set.suggested_reps ?? null,
    }))
}

function loggedSetFromLoad(set: LoggedSet, kind: LoadKind, bodyweightKg: number): LoggedSet {
  const convert = (kg: number) => fromLoadKg(kg, kind, bodyweightKg)
  return {
    ...set,
    weightKg: convert(set.weightKg),
    suggestedWeightKg: set.suggestedWeightKg === null ? null : convert(set.suggestedWeightKg),
  }
}

function isRepSum(exercise: ActiveExercise): boolean {
  return exercise.progression_model === 'rep_sum' && exercise.rep_sum_target != null
}

function totalReps(sets: LoggedSet[]): number {
  return sets.reduce((sum, set) => sum + set.reps, 0)
}

function assistedRepSumReason(first: SetSuggestion, referenceSets: LoggedSet[], repSumTarget: number): string {
  const prevTotalReps = totalReps(referenceSets)
  if (prevTotalReps >= repSumTarget) {
    return `Hit ${repSumTarget} total reps last session — drop assistance to ${first.weightKg} kg and rebuild.`
  }
  const remaining = repSumTarget - prevTotalReps
  return `Rep bank: ${prevTotalReps}/${repSumTarget} last session — same assistance (${first.weightKg} kg), ${remaining} more reps to earn a drop.`
}

function planRepSum(history: PastSession[], ctx: PlanContext, repSumTarget: number): ExercisePlan | null {
  // Spec 6.12: a deload session's reduced work would wrongly reset the rep bank.
  const reference = history.find(session => !session.isDeload)
  const lastSet = reference?.sets.at(-1)
  if (!reference || !lastSet) return null
  const prevTotalReps = totalReps(reference.sets)
  const suggestions = Array.from({ length: ctx.plannedSets }, (_, position) => {
    const last = reference.sets[position] ?? lastSet
    return suggestRepSum({
      lastWeight: last.weightKg, lastReps: last.reps, exerciseType: ctx.movement,
      experienceLevel: ctx.experience, dupRpeTarget: ctx.rpeTarget,
      repSumTarget, prevTotalReps,
    })
  })
  return {
    sets: suggestions.map((suggestion): SetSuggestion => ({
      weightKg: suggestion.weight_kg, reps: suggestion.target_reps, repsMax: null,
      rpeTarget: suggestion.rpe_target, role: 'straight', optional: false,
    })),
    explanation: {
      rule: prevTotalReps >= repSumTarget ? 'weight-up' : 'hold-match',
      referenceDate: reference.startedAt,
      referenceWeekKind: reference.weekKind,
      referenceSets: reference.sets,
      effortSources: sessionEfforts(reference.sets).map(effort => effort.source),
      modifiers: [],
      confidence: 'medium',
      reason: suggestions[0].reason,
      weekKind: ctx.weekKind,
      repRange: ctx.repRange,
      isDeloadWeek: ctx.isDeloadWeek,
      isReferenceNewest: reference.startedAt === history[0]?.startedAt,
    },
  }
}

interface LoadSpaceArgs {
  history: PastSession[]
  ctx: PlanContext
  exercise: ActiveExercise
  completed: LoggedSet[]
  now: Date
}

function planInLoadSpace({ history, ctx, exercise, completed, now }: LoadSpaceArgs): ExercisePlan | null {
  // A deload week still deloads rep_sum exercises, as the old suggestion engine did.
  if (isRepSum(exercise) && !ctx.isDeloadWeek) {
    return planRepSum(history, ctx, exercise.rep_sum_target ?? 0)
  }
  const plan = planExercise(history, ctx, now)
  if (!plan) return null
  return { ...plan, sets: adjustRemainingSets(plan, completed, ctx, history) }
}

interface StorageExplanationArgs {
  exercise: ActiveExercise
  ctx: PlanContext
  kind: LoadKind
  todayBodyweightKg: number
}

function storageReason(
  explanation: PlanExplanation, sets: SetSuggestion[], referenceSets: LoggedSet[], args: StorageExplanationArgs,
): string {
  const { exercise, ctx, kind } = args
  const [first] = sets
  if (isRepSum(exercise) && !ctx.isDeloadWeek) {
    return kind === 'assisted' && first
      ? assistedRepSumReason(first, referenceSets, exercise.rep_sum_target ?? 0)
      : explanation.reason
  }
  // Rebuilt from the final sets so the copy always matches the numbers on screen.
  const rangeMax = withWeekOverrides(ctx).repRange.max
  if (kind === 'weighted') {
    // Weighted lifts read in added weight, like the chip: "Same +12 kg", not "Same 92 kg".
    const toAdded = (weightKg: number) => Math.round((weightKg - args.todayBodyweightKg) * 100) / 100
    return buildReason(
      explanation.rule, explanation.modifiers,
      sets.map(set => ({ ...set, weightKg: toAdded(set.weightKg) })),
      referenceSets.map(set => ({ ...set, weightKg: toAdded(set.weightKg) })),
      { style: 'added', rangeMax },
    )
  }
  return buildReason(explanation.rule, explanation.modifiers, sets, referenceSets, {
    style: kind === 'assisted' ? 'assistance' : 'load',
    rangeMax,
  })
}

/** Restates the explanation in storage space so its copy matches what is shown on each set. */
function storageExplanation(
  explanation: PlanExplanation, sets: SetSuggestion[], args: StorageExplanationArgs,
): PlanExplanation {
  const referenceSets = args.kind === 'assisted'
    ? explanation.referenceSets.map(set => loggedSetFromLoad(set, 'assisted', args.todayBodyweightKg))
    : explanation.referenceSets
  return { ...explanation, referenceSets, reason: storageReason(explanation, sets, referenceSets, args) }
}

function isRebasedToToday(kind: LoadKind): boolean {
  return kind === 'assisted' || kind === 'weighted'
}

/** The plan for today in storage space (assistance, bodyweight + added, or kg), adjusted for completed sets. */
export function resolveExercisePlan(
  { history, ctx, exercise, todayBodyweightKg, now }: ResolvePlanArgs,
): ExercisePlan | null {
  const kind = loadKindFor(exercise.exercise)
  const plannedHistory = isRebasedToToday(kind) ? rebaseToToday(history, todayBodyweightKg) : history
  const completed = completedLoggedSets(exercise, kind, todayBodyweightKg)
  const plan = planInLoadSpace({ history: plannedHistory, ctx, exercise, completed, now })
  if (!plan) return null
  const sets = toStorageSets(plan.sets, {
    kind, todayBodyweightKg, stepKg: ctx.weightStepKg, referenceSets: plan.explanation.referenceSets,
  })
  const explanation = storageExplanation(plan.explanation, sets, { exercise, ctx, kind, todayBodyweightKg })
  return { sets, explanation }
}

/** Newest session back in storage space with its own bodyweight, so it reads as it was logged. */
export function toPreviousSession(history: PastSession[], exercise: Exercise): PastSession | null {
  const [newest] = history
  if (!newest) return null
  const kind = loadKindFor(exercise)
  return { ...newest, sets: newest.sets.map(set => loggedSetFromLoad(set, kind, newest.bodyweightKg)) }
}

function toError(error: unknown): Error | null {
  if (error === null || error === undefined) return null
  return error instanceof Error ? error : new Error(String(error))
}

/** The lookups a plan can't do without: history, and the training cycle that sets the week. */
export interface PlanFailures {
  history?: unknown
  cycle?: unknown
}

export function toHookResult(data: ExercisePlanData | null, failures: PlanFailures, isLoading: boolean): ExercisePlanResult {
  const historyFailure = toError(failures.history)
  if (historyFailure || !data) return { plan: null, previous: null, hitRate: null, isLoading, error: historyFailure }
  const hasSuggestedSets = data.hitRate !== null && data.hitRate.total > 0
  const hitRateShown = hasSuggestedSets ? data.hitRate : null
  // Without the cycle the week type is a guess, so no plan — but last time is still true.
  const cycleFailure = toError(failures.cycle)
  if (cycleFailure) return { ...data, plan: null, hitRate: hitRateShown, isLoading, error: cycleFailure }
  return { ...data, hitRate: hitRateShown, isLoading, error: null }
}

interface Lookup<T> { data: T | undefined; error: unknown }

export interface SideLookups {
  profile: Lookup<SuggestionProfile>
  readiness: Lookup<number | null>
  step: Lookup<number | null>
}

export interface SideValues {
  profile: SuggestionProfile
  readinessAverage: number | null
  weightStep: number | null
}

const DEFAULT_PROFILE: SuggestionProfile = { training_goal: null, experience_level: null, training_phase: null }

function isSettled<T>(lookup: Lookup<T>): boolean {
  return lookup.data !== undefined || lookup.error !== undefined
}

/**
 * Profile, readiness and weight step only fine-tune a plan, so a failed one falls
 * back to its default instead of hiding the plan. Null while any is still loading.
 */
export function settleSideLookups({ profile, readiness, step }: SideLookups): SideValues | null {
  if (!isSettled(profile) || !isSettled(readiness) || !isSettled(step)) return null
  return {
    profile: profile.data ?? DEFAULT_PROFILE,
    readinessAverage: readiness.data ?? null,
    weightStep: step.data ?? null,
  }
}

export function buildPlanData(args: ResolvePlanArgs): ExercisePlanData {
  return {
    plan: resolveExercisePlan(args),
    previous: toPreviousSession(args.history, args.exercise.exercise),
    hitRate: hitRate(args.history),
  }
}

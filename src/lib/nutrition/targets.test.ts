import { describe, expect, it } from 'vitest'
import { resolveCalculatedTargets, resolveNutritionTargets } from './targets'
import { calculateNutritionTargets } from '@/lib/algorithms'
import type { Profile } from '@/types/database'

const baseProfile: Profile = {
  id: 'u1', first_name: null, last_name: null, avatar_url: null,
  rest_timer_seconds: 90, weekly_goal_sessions: 4, updated_at: null,
  training_goal: null, training_phase: 'cutting', training_style: null,
  experience_level: null, phase_started_at: null,
  cycle_started_at: null, break_prompt_dismissed_at: null,
  height_cm: 180, age_years: 30, sex: 'male',
  calorie_target_override: null, protein_target_override: null,
}

const computed = calculateNutritionTargets({
  weightKg: 80, heightCm: 180, ageYears: 30, sex: 'male',
  weeklyGoalSessions: 4, trainingPhase: 'cutting',
})

describe('resolveNutritionTargets', () => {
  it('uses both overrides when set', () => {
    const profile = { ...baseProfile, calorie_target_override: 2500, protein_target_override: 180 }
    expect(resolveNutritionTargets(profile, 80)).toEqual({ calories: 2500, proteinG: 180, isCustom: true })
  })

  it('falls back per field when only calories is overridden', () => {
    const profile = { ...baseProfile, calorie_target_override: 2500 }
    expect(resolveNutritionTargets(profile, 80)).toEqual({
      calories: 2500, proteinG: computed?.proteinGrams, isCustom: true,
    })
  })

  it('uses computed targets without overrides', () => {
    expect(resolveNutritionTargets(baseProfile, 80)).toEqual({
      calories: computed?.targetCalories, proteinG: computed?.proteinGrams, isCustom: false,
    })
  })

  it('returns null when height is missing and nothing is overridden', () => {
    expect(resolveNutritionTargets({ ...baseProfile, height_cm: null }, 80)).toBeNull()
  })

  it('returns null for a null profile', () => {
    expect(resolveNutritionTargets(null, 80)).toBeNull()
  })
})

describe('resolveCalculatedTargets', () => {
  it('ignores overrides', () => {
    const profile = { ...baseProfile, calorie_target_override: 2500, protein_target_override: 180 }
    expect(resolveCalculatedTargets(profile, 80)).toEqual({
      calories: computed?.targetCalories, proteinG: computed?.proteinGrams, isCustom: false,
    })
  })

  it('returns null when body stats are missing, even with overrides', () => {
    const profile = { ...baseProfile, height_cm: null, calorie_target_override: 2500, protein_target_override: 180 }
    expect(resolveCalculatedTargets(profile, 80)).toBeNull()
  })
})

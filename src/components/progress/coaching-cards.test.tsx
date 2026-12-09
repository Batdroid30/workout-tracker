import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NutritionTargetsCard } from './NutritionTargetsCard'
import { MostImprovedCard } from './MostImprovedCard'
import type { Profile } from '@/types/database'

const profile: Profile = {
  id: 'u1', first_name: null, last_name: null, avatar_url: null,
  rest_timer_seconds: 90, weekly_goal_sessions: 4, updated_at: null,
  training_goal: null, training_phase: 'bulking', training_style: null,
  experience_level: null, phase_started_at: null,
  cycle_started_at: null, break_prompt_dismissed_at: null,
  height_cm: 178, age_years: 30, sex: 'male',
  calorie_target_override: null, protein_target_override: null,
}

describe('NutritionTargetsCard', () => {
  it('shows daily calories and protein for the current phase', () => {
    const markup = renderToStaticMarkup(<NutritionTargetsCard profile={profile} latestWeightKg={80} />)
    expect(markup).toContain('Nutrition targets')
    expect(markup).toContain('kcal/day')
    expect(markup).toMatch(/\d+g/)
    expect(markup).toContain('Bulk phase · 80 kg')
  })

  it('shows a custom calorie target with a caption saying so', () => {
    const markup = renderToStaticMarkup(
      <NutritionTargetsCard profile={{ ...profile, calorie_target_override: 2500 }} latestWeightKg={80} />,
    )
    expect(markup).toContain('2,500')
    expect(markup).toContain('Custom targets')
    expect(markup).not.toContain('Bulk phase')
  })

  it('links to the food diary', () => {
    const markup = renderToStaticMarkup(<NutritionTargetsCard profile={profile} latestWeightKg={80} />)
    expect(markup).toContain('href="/nutrition"')
    expect(markup).toContain('Open food diary')
  })

  it('asks for profile details it needs', () => {
    const markup = renderToStaticMarkup(<NutritionTargetsCard profile={{ ...profile, height_cm: null }} latestWeightKg={80} />)
    expect(markup).toContain('href="/account"')
    expect(markup).not.toContain('kcal/day')
  })
})

describe('MostImprovedCard', () => {
  it('names the lift and its gain', () => {
    const markup = renderToStaticMarkup(
      <MostImprovedCard exercise={{ exerciseName: 'Squat', muscleGroup: 'quads', improvementPct: 8, previousBest: 120, recentBest: 129.6 }} />,
    )
    expect(markup).toContain('Most improved lift')
    expect(markup).toContain('Squat')
    expect(markup).toContain('120.0 → 129.6 kg e1RM')
    expect(markup).toContain('+8%')
  })
})

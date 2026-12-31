export type AthleteKind = 'adult' | 'kid'
export type Side = 'left' | 'right' | 'both'

export interface Household {
  id: string
  name: string
  created_at: string
}

export interface HouseholdMember {
  user_id: string
  household_id: string
  role: 'owner' | 'adult'
  created_at: string
}

export interface HouseholdInvite {
  id: string
  household_id: string
  email: string
  created_at: string
  accepted_at: string | null
}

export interface Athlete {
  id: string
  household_id: string
  name: string
  kind: AthleteKind
  current_bell_lb: number
  available_bells_lb: number[]
  has_pullup_bar: boolean
  has_dip_bars: boolean
  /** Monday-first weekly plan (workout id or null = rest). null = default rotation. */
  custom_rotation: (string | null)[] | null
  /** The login this profile belongs to; null for kids and anyone without a login. */
  user_id: string | null
  /** Shown on the family leaderboard (adults only). */
  on_leaderboard: boolean
  /** Share the change in weight, waist and body fat (never the raw numbers) on the leaderboard. */
  share_body_trend: boolean
  /** Lowest bpm of heart-rate zones 2, 3, 4 and 5. null = not set. */
  hr_zones: number[] | null
  created_at: string
}

export type AthleteInput = Omit<Athlete, 'id' | 'household_id' | 'created_at' | 'user_id' | 'hr_zones'>

export interface SessionRow {
  id: string
  household_id: string
  athlete_id: string
  workout_id: string
  performed_on: string
  started_at: string | null
  duration_sec: number | null
  bell_lb: number | null
  rpe: number | null
  feel: number | null
  trained_fasted: boolean | null
  notes: string | null
  completed: boolean
}

export interface SetLog {
  id: string
  session_id: string
  exercise_id: string
  set_number: number
  reps: number | null
  weight_lb: number | null
  seconds: number | null
  side: Side
  rest_sec: number | null
  /** True when the athlete changed the pre-filled numbers; null on sets saved before this was tracked. */
  edited: boolean | null
}

export type SetLogInput = Omit<SetLog, 'id' | 'session_id'>

export interface SessionWithLogs extends SessionRow {
  set_logs: SetLog[]
}

/** Heart rate and a written read for one session. Only the athlete's own login can see it. */
export interface SessionAnalysis {
  session_id: string
  athlete_id: string
  /** [seconds from start, bpm] pairs. */
  hr_samples: [number, number][] | null
  hr_avg: number | null
  hr_peak: number | null
  calories: number | null
  coach_read: string | null
}

export interface Benchmark {
  id: string
  athlete_id: string
  test_id: string
  tested_on: string
  value: number
  notes: string | null
}

export interface BodyMetric {
  id: string
  athlete_id: string
  measured_on: string
  bodyweight_lb: number | null
  waist_in: number | null
  body_fat_pct: number | null
  /** 'health' = sent from Apple Health; 'manual' = typed in (never overwritten by a sync). */
  source: 'manual' | 'health'
}

export interface NutritionTargets {
  athlete_id: string
  kcal: number
  protein_g: number
  fat_g: number | null
  carbs_g: number | null
  fiber_g: number | null
  flex_kcal: number
  window_start: string | null
  window_end: string | null
  notes: string | null
}

export type MealSlot = 'meal_1' | 'meal_2' | 'meal_3' | 'flex' | 'other'
export type MealStatus = 'planned' | 'eaten' | 'skipped'

export interface MealEntry {
  id: string
  athlete_id: string
  eaten_on: string
  meal: MealSlot
  position: number
  food_id: string | null
  name: string
  amount_label: string | null
  grams: number | null
  kcal: number
  protein_g: number
  fat_g: number | null
  carbs_g: number | null
  fiber_g: number | null
  status: MealStatus
  notes: string | null
}

export interface Food {
  id: string
  household_id: string
  name: string
  brand: string | null
  serving_label: string
  serving_g: number | null
  kcal: number
  protein_g: number
  fat_g: number | null
  carbs_g: number | null
  fiber_g: number | null
  source: string | null
}

export type RecipeCategory = 'breakfast' | 'lunch' | 'meal_3' | 'dinner' | 'snack' | 'dessert' | 'other'

export interface RecipeIngredient {
  item: string
  amount?: string
  note?: string
}

export interface Recipe {
  id: string
  household_id: string
  name: string
  summary: string | null
  source_name: string | null
  source_url: string | null
  category: RecipeCategory
  servings: number
  serving_label: string | null
  prep_minutes: number | null
  ingredients: RecipeIngredient[]
  steps: string[]
  notes: string | null
  kcal: number | null
  protein_g: number | null
  fat_g: number | null
  carbs_g: number | null
  fiber_g: number | null
  tags: string[]
}

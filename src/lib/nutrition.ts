import { addDays, type ISODate } from './dates'
import type { Food, MealEntry, MealSlot, MealStatus, NutritionTargets, Recipe } from './types'

export interface Macros {
  kcal: number
  protein_g: number
  fat_g: number
  carbs_g: number
  fiber_g: number
}

export const MEAL_SLOTS: { slot: MealSlot; label: string }[] = [
  { slot: 'meal_1', label: 'Meal 1' },
  { slot: 'meal_2', label: 'Meal 2' },
  { slot: 'meal_3', label: 'Meal 3' },
  { slot: 'flex', label: 'Flex' },
  { slot: 'other', label: 'Other' },
]

const ZERO: Macros = { kcal: 0, protein_g: 0, fat_g: 0, carbs_g: 0, fiber_g: 0 }

export function sumMacros(entries: MealEntry[]): Macros {
  return entries.reduce<Macros>(
    (acc, e) => ({
      kcal: acc.kcal + Number(e.kcal),
      protein_g: acc.protein_g + Number(e.protein_g),
      fat_g: acc.fat_g + Number(e.fat_g ?? 0),
      carbs_g: acc.carbs_g + Number(e.carbs_g ?? 0),
      fiber_g: acc.fiber_g + Number(e.fiber_g ?? 0),
    }),
    { ...ZERO },
  )
}

export interface DaySummary {
  /** Everything not skipped: what the day adds up to if the plan holds. */
  planned: Macros
  /** Only entries marked eaten. */
  eaten: Macros
  /** Calories still open in the day's flex budget (target minus planned meals). Never negative. */
  flexLeft: number | null
  /** Calories over target once everything planned is counted. 0 when under. */
  overBy: number
}

export function summarizeDay(entries: MealEntry[], targets: NutritionTargets | null): DaySummary {
  const live = entries.filter((e) => e.status !== 'skipped')
  const planned = sumMacros(live)
  const eaten = sumMacros(live.filter((e) => e.status === 'eaten'))
  if (!targets) return { planned, eaten, flexLeft: null, overBy: 0 }
  const gap = targets.kcal - planned.kcal
  return { planned, eaten, flexLeft: Math.max(0, Math.round(gap)), overBy: Math.max(0, Math.round(-gap)) }
}

export function groupBySlot(entries: MealEntry[]): { slot: MealSlot; label: string; entries: MealEntry[] }[] {
  return MEAL_SLOTS.map((s) => ({ ...s, entries: entries.filter((e) => e.meal === s.slot) })).filter((g) => g.entries.length > 0)
}

// ---------------------------------------------------------------------------
// Weekly averages

export type DayState = 'counted' | 'unticked' | 'partial' | 'none' | 'today' | 'future'

export interface NutritionDay {
  date: ISODate
  eaten: Macros
  /** Food still marked as planned. */
  unticked: number
  state: DayState
}

export interface NutritionWeek {
  days: NutritionDay[]
  /** Per day, over counted days only. null when there are none. */
  average: Macros | null
  counted: number
  proteinDays: number
}

/**
 * A week of eating. Only finished, fully ticked-off days count toward the
 * average: today, days with planned food left over, and days with under half
 * the calorie target logged would all drag it down.
 */
export function nutritionWeek(entries: MealEntry[], weekStart: ISODate, today: ISODate, targets: NutritionTargets | null): NutritionWeek {
  const days = Array.from({ length: 7 }, (_, i): NutritionDay => {
    const date = addDays(weekStart, i)
    const mine = entries.filter((e) => e.eaten_on === date)
    const eaten = sumMacros(mine.filter((e) => e.status === 'eaten'))
    const unticked = mine.filter((e) => e.status === 'planned').length
    const state: DayState =
      date > today
        ? 'future'
        : date === today
          ? 'today'
          : unticked > 0
            ? 'unticked'
            : eaten.kcal === 0
              ? 'none'
              : targets && eaten.kcal < targets.kcal / 2
                ? 'partial'
                : 'counted'
    return { date, eaten, unticked, state }
  })
  const counted = days.filter((d) => d.state === 'counted')
  const avg = (k: keyof Macros) => counted.reduce((n, d) => n + d.eaten[k], 0) / counted.length
  return {
    days,
    average: counted.length
      ? { kcal: avg('kcal'), protein_g: avg('protein_g'), fat_g: avg('fat_g'), carbs_g: avg('carbs_g'), fiber_g: avg('fiber_g') }
      : null,
    counted: counted.length,
    proteinDays: targets ? counted.filter((d) => Math.round(d.eaten.protein_g) >= targets.protein_g).length : 0,
  }
}

// ---------------------------------------------------------------------------
// Adding and editing

/** Something that can be added to a day: an earlier entry, a library food, or a recipe serving. */
export interface Pick {
  key: string
  name: string
  label: string | null
  grams: number | null
  kcal: number
  protein_g: number
  fat_g: number | null
  carbs_g: number | null
  fiber_g: number | null
  food_id: string | null
  /** An estimate, not label numbers. */
  approx: boolean
}

const num = (n: number | null) => (n === null ? null : Number(n))
const isApprox = (...texts: (string | null)[]) => texts.some((t) => /approx|estimat/i.test(t ?? ''))

export function pickFromEntry(e: MealEntry): Pick {
  return {
    key: `entry:${e.id}`,
    name: e.name,
    label: e.amount_label,
    grams: num(e.grams),
    kcal: Number(e.kcal),
    protein_g: Number(e.protein_g),
    fat_g: num(e.fat_g),
    carbs_g: num(e.carbs_g),
    fiber_g: num(e.fiber_g),
    food_id: e.food_id,
    approx: isApprox(e.notes),
  }
}

export function pickFromFood(f: Food): Pick {
  return {
    key: `food:${f.id}`,
    name: f.name,
    label: f.serving_label,
    grams: num(f.serving_g),
    kcal: Number(f.kcal),
    protein_g: Number(f.protein_g),
    fat_g: num(f.fat_g),
    carbs_g: num(f.carbs_g),
    fiber_g: num(f.fiber_g),
    food_id: f.id,
    approx: isApprox(f.source),
  }
}

/** One serving. Recipes without numbers can't be added. */
export function pickFromRecipe(r: Recipe): Pick | null {
  if (r.kcal === null || r.protein_g === null) return null
  return {
    key: `recipe:${r.id}`,
    name: r.name,
    label: r.serving_label ?? '1 serving',
    grams: null,
    kcal: Number(r.kcal),
    protein_g: Number(r.protein_g),
    fat_g: num(r.fat_g),
    carbs_g: num(r.carbs_g),
    fiber_g: num(r.fiber_g),
    food_id: null,
    approx: true,
  }
}

/** Foods from earlier entries, most often eaten first, each at its latest amount. `entries` must be newest first. */
export function usualFoods(entries: MealEntry[]): Pick[] {
  const seen = new Map<string, { pick: Pick; n: number }>()
  for (const e of entries) {
    if (e.status === 'skipped') continue
    const key = e.name.trim().toLowerCase()
    const found = seen.get(key)
    if (found) found.n++
    else seen.set(key, { pick: pickFromEntry(e), n: 1 })
  }
  return [...seen.values()].sort((a, b) => b.n - a.n).map((x) => x.pick)
}

/** Every word typed has to appear in the name. */
export function matches(name: string, search: string): boolean {
  const n = name.toLowerCase()
  return search.toLowerCase().split(/\s+/).filter(Boolean).every((w) => n.includes(w))
}

const r1 = (n: number) => Math.round(n * 10) / 10
const r2 = (n: number) => Math.round(n * 100) / 100

/** "3 eggs" × 2 → "6 eggs"; "150 g (3 eggs)" → "300 g"; "1/2 cup" × 2 → "2 × 1/2 cup". */
export function scaleLabel(label: string | null, grams: number | null, factor: number): string | null {
  if (factor === 1) return label
  const only = label?.match(/^(\d+(?:\.\d+)?)(\s*[a-z][^\d]*)$/i)
  if (only) {
    const n = Number(only[1]) * factor
    return `${/^\s*g\b/i.test(only[2]) ? Math.round(n) : r2(n)}${only[2]}`
  }
  if (grams !== null) return `${Math.round(grams * factor)} g`
  return `${r2(factor)} × ${label ?? '1 serving'}`
}

export function scalePick(p: Pick, factor: number): Pick {
  if (factor === 1) return p
  const s = (n: number | null) => (n === null ? null : r1(n * factor))
  return {
    ...p,
    label: scaleLabel(p.label, p.grams, factor),
    grams: s(p.grams),
    kcal: Math.round(p.kcal * factor),
    protein_g: r1(p.protein_g * factor),
    fat_g: s(p.fat_g),
    carbs_g: s(p.carbs_g),
    fiber_g: s(p.fiber_g),
  }
}

export function entryFromPick(p: Pick, at: { athleteId: string; day: ISODate; meal: MealSlot; position: number; status: MealStatus }): Omit<MealEntry, 'id'> {
  return {
    athlete_id: at.athleteId,
    eaten_on: at.day,
    meal: at.meal,
    position: at.position,
    food_id: p.food_id,
    name: p.name,
    amount_label: p.label,
    grams: p.grams,
    kcal: p.kcal,
    protein_g: p.protein_g,
    fat_g: p.fat_g,
    carbs_g: p.carbs_g,
    fiber_g: p.fiber_g,
    status: at.status,
    notes: p.approx ? 'approx.' : null,
  }
}

export const nextPosition = (entries: MealEntry[], meal: MealSlot) => Math.max(0, ...entries.filter((e) => e.meal === meal).map((e) => e.position)) + 1

/** The same meal the last time it was eaten, before `day`. `entries` must be newest day first. */
export function lastMeal(entries: MealEntry[], meal: MealSlot, day: ISODate): { date: ISODate; entries: MealEntry[] } | null {
  const mine = entries.filter((e) => e.meal === meal && e.eaten_on < day && e.status === 'eaten')
  return mine.length ? { date: mine[0].eaten_on, entries: mine.filter((e) => e.eaten_on === mine[0].eaten_on) } : null
}

export function mealForHour(hour: number): MealSlot {
  return hour < 10 ? 'meal_1' : hour < 15 ? 'meal_2' : hour < 20 ? 'meal_3' : 'other'
}

/** A number typed in a food form: null when blank, undefined when it can't be right. */
export function foodNumber(value: string, max: number): number | null | undefined {
  if (value.trim() === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined
}

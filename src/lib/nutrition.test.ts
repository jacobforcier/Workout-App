import { describe, expect, it } from 'vitest'
import { groupBySlot, lastMeal, nutritionWeek, pickFromEntry, scaleLabel, scalePick, summarizeDay, sumMacros, usualFoods } from './nutrition'
import { matches } from './search'
import type { MealEntry, NutritionTargets } from './types'

function entry(over: Partial<MealEntry>): MealEntry {
  return {
    id: Math.random().toString(36),
    athlete_id: 'a',
    eaten_on: '2026-11-10',
    meal: 'meal_1',
    position: 0,
    food_id: null,
    name: 'Food',
    amount_label: null,
    grams: null,
    kcal: 100,
    protein_g: 10,
    fat_g: null,
    carbs_g: null,
    fiber_g: null,
    status: 'planned',
    notes: null,
    ...over,
  }
}

const targets: NutritionTargets = {
  athlete_id: 'a',
  kcal: 2050,
  protein_g: 180,
  fat_g: null,
  carbs_g: null,
  fiber_g: null,
  flex_kcal: 200,
  window_start: null,
  window_end: null,
  notes: null,
}

describe('nutrition', () => {
  it('sums macros, treating missing values as zero', () => {
    const m = sumMacros([entry({ kcal: 230, protein_g: 42, fat_g: 3 }), entry({ kcal: 95, protein_g: 0 })])
    expect(m).toEqual({ kcal: 325, protein_g: 42, fat_g: 3, carbs_g: 0, fiber_g: 0 })
  })

  it('counts planned and eaten separately and ignores skipped', () => {
    const s = summarizeDay(
      [entry({ kcal: 600, status: 'eaten' }), entry({ kcal: 800 }), entry({ kcal: 500, status: 'skipped' })],
      targets,
    )
    expect(s.planned.kcal).toBe(1400)
    expect(s.eaten.kcal).toBe(600)
    expect(s.flexLeft).toBe(650)
    expect(s.overBy).toBe(0)
  })

  it('reports how far over target the day runs', () => {
    const s = summarizeDay([entry({ kcal: 2200 })], targets)
    expect(s.flexLeft).toBe(0)
    expect(s.overBy).toBe(150)
  })

  it('has no flex figure without targets', () => {
    expect(summarizeDay([entry({})], null).flexLeft).toBeNull()
  })

  it('groups entries in meal order and drops empty slots', () => {
    const g = groupBySlot([entry({ meal: 'flex' }), entry({ meal: 'meal_2' })])
    expect(g.map((x) => x.slot)).toEqual(['meal_2', 'flex'])
  })
})

describe('weekly averages', () => {
  const day = (eaten_on: string, kcal: number, status: MealEntry['status'] = 'eaten') => entry({ eaten_on, kcal, protein_g: kcal / 10, status })
  const w = nutritionWeek(
    [
      day('2026-12-21', 2000),
      day('2026-12-22', 1700),
      day('2026-12-23', 1500),
      day('2026-12-23', 300, 'planned'),
      day('2026-12-24', 600),
      day('2026-12-26', 900),
    ],
    '2026-12-21',
    '2026-12-26',
    targets,
  )
  it('leaves out today, unticked days, half-logged days and empty days', () => {
    expect(w.days.map((d) => d.state)).toEqual(['counted', 'counted', 'unticked', 'partial', 'none', 'today', 'future'])
    expect(w.average?.kcal).toBe(1850)
    expect([w.counted, w.proteinDays]).toEqual([2, 1])
  })
  it('has no average without a full day', () => {
    expect(nutritionWeek([], '2026-12-21', '2026-12-26', targets).average).toBeNull()
  })
})

describe('adding food', () => {
  it('scales amounts the way people write them', () => {
    expect(scaleLabel('3 eggs', 150, 2 / 3)).toBe('2 eggs')
    expect(scaleLabel('150 g cooked', 150, 1.2)).toBe('180 g cooked')
    expect(scaleLabel('150 g (3 eggs)', 150, 2)).toBe('300 g')
    expect(scaleLabel('1/2 cup', null, 2)).toBe('2 × 1/2 cup')
    expect(scaleLabel('52 g whey + 12 g PB2', null, 0.5)).toBe('0.5 × 52 g whey + 12 g PB2')
    expect(scaleLabel(null, null, 1)).toBeNull()
  })
  it('scales the numbers and keeps unknown ones unknown', () => {
    const p = scalePick(pickFromEntry(entry({ grams: 200, kcal: 106, protein_g: 18.8, amount_label: '200 g' })), 1.25)
    expect(p).toMatchObject({ grams: 250, kcal: 133, protein_g: 23.5, fat_g: null, label: '250 g' })
  })
  it('lists the usual foods first, at their latest amount', () => {
    const u = usualFoods([entry({ name: 'Rice', kcal: 1 }), entry({ name: 'Eggs', kcal: 210 }), entry({ name: 'eggs', kcal: 140 }), entry({ name: 'Cake', status: 'skipped' })])
    expect(u.map((p) => [p.name, p.kcal])).toEqual([['Eggs', 210], ['Rice', 1]])
  })
  it('matches words in any order', () => {
    expect(matches('Chobani nonfat plain Greek yogurt', 'yogurt chob')).toBe(true)
    expect(matches('Greek yogurt', 'yogurt milk')).toBe(false)
  })
  it('finds the last time the same meal was eaten', () => {
    const l = lastMeal([entry({ eaten_on: '2026-12-30', status: 'eaten' }), entry({ eaten_on: '2026-12-29', status: 'planned' }), entry({ eaten_on: '2026-12-28', name: 'A', status: 'eaten' }), entry({ eaten_on: '2026-12-27', status: 'eaten' })], 'meal_1', '2026-12-30')
    expect([l?.date, l?.entries.length]).toEqual(['2026-12-28', 1])
  })
})

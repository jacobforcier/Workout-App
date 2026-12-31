import { addDays, daysBetween, dayOfWeek, startOfWeek, type ISODate } from './dates'
import type { BodyMetric } from './types'

export interface BodyWeek {
  weekStart: ISODate
  /** Average of the week's weigh-ins, lb. */
  weight: number | null
  weighIns: number
  fat: number | null
  /** The week's last waist measurement, inches. */
  waist: number | null
}

const round1 = (n: number) => Math.round(n * 10) / 10
const mean = (ns: number[]) => (ns.length ? round1(ns.reduce((a, b) => a + b, 0) / ns.length) : null)
const nums = (rows: BodyMetric[], k: 'bodyweight_lb' | 'body_fat_pct' | 'waist_in') => rows.flatMap((r) => (r[k] === null ? [] : [Number(r[k])]))

/** Weeks (Mon–Sun) with at least one entry, oldest first. */
export function bodyWeeks(rows: BodyMetric[]): BodyWeek[] {
  const by = new Map<ISODate, BodyMetric[]>()
  for (const r of [...rows].sort((a, b) => a.measured_on.localeCompare(b.measured_on))) {
    const w = startOfWeek(r.measured_on)
    by.set(w, [...(by.get(w) ?? []), r])
  }
  return [...by].map(([weekStart, rs]) => ({
    weekStart,
    weight: mean(nums(rs, 'bodyweight_lb')),
    weighIns: nums(rs, 'bodyweight_lb').length,
    fat: mean(nums(rs, 'body_fat_pct')),
    waist: nums(rs, 'waist_in').at(-1) ?? null,
  }))
}

export interface BodySummary {
  main: string
  rest: string
  notes: string[]
}

/** Below this, a week-to-week change is just water and food. */
const FLAT_LB = 0.5

export function bodySummary(weeks: BodyWeek[], today: ISODate): BodySummary {
  const w = weeks.filter((x) => x.weight !== null)
  const last = w.at(-1)
  if (!last) return { main: 'No weigh-ins yet.', rest: 'Add one below, or connect Apple Health.', notes: [] }
  const thisWeek = startOfWeek(today)
  const current = last.weekStart === thisWeek
  const prev = w.find((x) => x.weekStart === addDays(last.weekStart, -7))
  const main = `${last.weight} lb ${current ? 'so far this week.' : 'on average.'}`
  let rest = `From ${last.weighIns} ${last.weighIns === 1 ? 'weigh-in' : 'weigh-ins'}.`
  if (prev) {
    const d = round1(last.weight! - prev.weight!)
    rest = d === 0 ? 'Same as the week before.' : `${d < 0 ? 'Down' : 'Up'} ${Math.abs(d)} from the week before.`
  }

  const notes: string[] = []
  const done = w.filter((x) => x.weekStart < thisWeek)
  const end = done.at(-1)
  const recent = !!end && daysBetween(end.weekStart, thisWeek) <= 7
  if (recent) {
    // Pace over about four finished weeks: one week's change is mostly noise.
    const start = done.find((x) => daysBetween(x.weekStart, end.weekStart) <= 28)!
    const span = daysBetween(start.weekStart, end.weekStart) / 7
    const three = [0, 7, 14].map((n) => done.find((x) => x.weekStart === addDays(end.weekStart, -n))?.weight)
    const flat = three.every((x) => x !== undefined && x !== null) && Math.max(...(three as number[])) - Math.min(...(three as number[])) <= FLAT_LB
    if (flat) notes.push('Your weekly average has been flat for 3 weeks. Look at your waist and your lifts before changing how you eat.')
    else if (span >= 2) {
      const pace = round1((end.weight! - start.weight!) / span)
      notes.push(pace === 0 ? `Steady over the last ${span + 1} full weeks.` : `${pace < 0 ? 'Losing' : 'Gaining'} about ${Math.abs(pace)} lb a week over the last ${span + 1} full weeks.`)
    }
  }
  const waists = weeks.filter((x) => x.waist !== null)
  if (waists.length >= 2) {
    const d = round1(waists.at(-1)!.waist! - waists[0].waist!)
    notes.push(d === 0 ? 'Waist is the same as when you started measuring.' : `Waist is ${d < 0 ? 'down' : 'up'} ${Math.abs(d)} in since you started measuring.`)
  }
  return { main, rest, notes }
}

/** Sunday's waist check, still offered on Monday if it was missed. */
export function waistDue(rows: BodyMetric[], today: ISODate): boolean {
  if (rows.length === 0 || dayOfWeek(today) > 1) return false
  return !rows.some((r) => r.waist_in !== null && daysBetween(r.measured_on, today) < 6)
}

const LIMITS = { weight: [50, 700], waist: [15, 80], fat: [2, 70] } as const

/** The number typed, null when blank, or undefined when it can't be right. */
export function bodyNumber(value: string, kind: keyof typeof LIMITS): number | null | undefined {
  if (value.trim() === '') return null
  const n = Number(value)
  const [lo, hi] = LIMITS[kind]
  return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined
}

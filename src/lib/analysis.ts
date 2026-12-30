/** Plain-language comparisons of logged sessions, for the Workout and Strength screens. */
import { getExercise, isWarmupOnly, type Muscle } from '../content'
import { addDays, formatDate, type ISODate } from './dates'
import type { SessionWithLogs } from './types'

type Logs = SessionWithLogs['set_logs']

export interface SetValue {
  weight: number
  /** Reps, or seconds for holds. Per-side sets use the lower side. */
  value: number
}

export interface ExerciseSets {
  sets: SetValue[]
  unit: 'reps' | 'sec'
}

export interface Headline {
  main: string
  rest: string
}

const nameOf = (id: string) => getExercise(id)?.name ?? id
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Main-work logs only: warm-ups save their targets, so they say nothing about progress. */
export function workingLogs(s: SessionWithLogs): Logs {
  return s.set_logs.filter((l) => !isWarmupOnly(s.workout_id, l.exercise_id))
}

export function exerciseSets(id: string, logs: Logs): ExerciseSets | null {
  const mine = logs.filter((l) => l.exercise_id === id && (l.reps !== null || l.seconds !== null))
  if (mine.length === 0) return null
  const unit = mine.every((l) => l.reps === null) ? 'sec' : 'reps'
  const bySet = new Map<number, Logs>()
  for (const l of mine) bySet.set(l.set_number, [...(bySet.get(l.set_number) ?? []), l])
  const sets = [...bySet.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, ls]) => ({
      weight: Math.max(...ls.map((l) => Number(l.weight_lb ?? 0))),
      value: Math.min(...ls.map((l) => (unit === 'sec' ? l.seconds : l.reps) ?? 0)),
    }))
  return { sets, unit }
}

const topWeight = (e: ExerciseSets) => Math.max(...e.sets.map((s) => s.weight))
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)

export type Change = 'up' | 'down' | 'same' | 'fewer' | 'new' | 'back'

function change(now: ExerciseSets, before: ExerciseSets): Change {
  const w = topWeight(now) - topWeight(before)
  if (w !== 0) return w > 0 ? 'up' : 'down'
  // Compare the sets both sessions have, so a shortened session doesn't read as getting weaker.
  const n = Math.min(now.sets.length, before.sets.length)
  const score = (e: ExerciseSets) => sum(e.sets.slice(0, n).map((s) => (s.weight || 1) * s.value))
  const d = score(now) - score(before)
  if (d !== 0) return d > 0 ? 'up' : 'down'
  if (now.sets.length === before.sets.length) return 'same'
  return now.sets.length > before.sets.length ? 'up' : 'fewer'
}

export interface ComparisonRow {
  id: string
  name: string
  change: Change
  now: ExerciseSets
  before: ExerciseSets | null
}

/** The session to compare with: the last full one of the same workout, else the last one of any length. */
export function previousSession(sessions: SessionWithLogs[], current: SessionWithLogs): SessionWithLogs | null {
  const earlier = sessions.slice(0, sessions.indexOf(current)).filter((s) => s.workout_id === current.workout_id && s.set_logs.length > 0)
  return earlier.filter((s) => s.completed).at(-1) ?? earlier.at(-1) ?? null
}

/** `sessions` oldest first. */
export function compareSession(sessions: SessionWithLogs[], current: SessionWithLogs, previous: SessionWithLogs | null): ComparisonRow[] {
  const logs = workingLogs(current)
  const prevLogs = previous ? workingLogs(previous) : []
  const earlier = sessions.slice(0, sessions.indexOf(current))
  return [...new Set(logs.map((l) => l.exercise_id))].flatMap((id) => {
    const now = exerciseSets(id, logs)
    if (!now) return []
    const before = exerciseSets(id, prevLogs)
    const seen = earlier.some((s) => s.set_logs.some((l) => l.exercise_id === id))
    return [{ id, name: nameOf(id), now, before, change: before ? change(now, before) : seen ? 'back' : 'new' }]
  })
}

export function workoutHeadline(current: SessionWithLogs, previous: SessionWithLogs | null, rows: ComparisonRow[]): Headline {
  if (current.workout_id === 'recovery' || rows.length === 0) return { main: 'Recovery done.', rest: 'Easy days count too.' }
  if (!previous) return { main: 'First one logged.', rest: 'This is the number to beat.' }
  const of = (...c: Change[]) => rows.filter((r) => c.includes(r.change))
  const up = of('up')
  const down = of('down')
  const back = of('back')
  const fresh = of('new')
  const held = of('same', 'fewer')

  const upText = up.length === 1 ? `${up[0].name} went up.` : up.length > 1 ? `${up.length} lifts went up.` : null
  const downText = down.length === 1 ? `${down[0].name} dropped.` : down.length > 1 ? `${down.length} lifts dropped.` : null
  const swapText = back.length === 1 ? `${back[0].name} is back.` : fresh.length === 1 ? `First time on ${fresh[0].name.toLowerCase()}.` : null
  const heldText = held.length === rows.length ? 'Same numbers as last time.' : held.length > 0 ? 'The rest held.' : null

  if (!current.completed && !upText && !downText) return { main: 'Short session logged.', rest: 'It still counts.' }

  const parts = [upText, downText, swapText, heldText].filter((p): p is string => p !== null)
  if (held.length === rows.length) return { main: 'Every lift held.', rest: heldText! }
  return { main: parts[0] ?? 'Workout logged.', rest: parts[1] ?? '' }
}

/** The app's own read, used when nobody has written one. States differences; doesn't guess at causes. */
export function autoRead(
  current: SessionWithLogs,
  previous: SessionWithLogs | null,
  rows: ComparisonRow[],
  hr?: { now: number | null; before: number | null },
): string[] {
  if (current.workout_id === 'recovery') return ['Easy movement day, so there’s nothing to compare.']
  const out: string[] = []
  if (previous && rows.length > 0) {
    const count = (...c: Change[]) => rows.filter((r) => c.includes(r.change)).length
    const bits = [
      count('up') && `${count('up')} up`,
      count('same') && `${count('same')} the same`,
      count('fewer') && `${count('fewer')} with fewer sets`,
      count('down') && `${count('down')} down`,
      count('new', 'back') && `${count('new', 'back')} not in that session`,
    ].filter(Boolean)
    out.push(`Compared with ${formatDate(previous.performed_on)}: ${bits.join(', ')}.`)
  }
  if (!current.completed) out.push('You finished this one early, so set totals are lower.')
  else if (previous?.duration_sec && current.duration_sec) {
    const min = Math.round((current.duration_sec - previous.duration_sec) / 60)
    if (Math.abs(min) >= 5) out.push(`It took ${plural(Math.abs(min), 'minute')} ${min > 0 ? 'longer' : 'less'}.`)
  }
  if (hr?.now && hr.before && Math.abs(hr.now - hr.before) >= 3) {
    out.push(`Average heart rate was ${Math.abs(hr.now - hr.before)} bpm ${hr.now < hr.before ? 'lower' : 'higher'}. Rest length changes this as much as fitness does.`)
  }
  if (current.rpe !== null && previous?.rpe != null && current.rpe !== previous.rpe) {
    out.push(`Effort felt ${current.rpe < previous.rpe ? 'easier' : 'harder'}: ${current.rpe} of 10, was ${previous.rpe}.`)
  }
  if (current.rpe !== null && current.rpe >= 9) out.push('That was close to your limit. Take the next one easier if you’re still sore.')
  return out
}

// --- Strength -------------------------------------------------------------

export interface LiftPoint {
  date: ISODate
  weight: number
  /** Average per set at the session's heaviest bell. */
  value: number
  sets: number
}

export interface Lift {
  id: string
  name: string
  unit: 'reps' | 'sec'
  points: LiftPoint[]
  /** Reps per set to reach before the next bell; null when there's no heavier bell to move to. */
  goal: number | null
  nextBell: number | null
}

const LIFT_CATEGORIES = ['press', 'push', 'pull', 'squat', 'hinge', 'lunge', 'core', 'carry', 'grip', 'calves', 'full body']

/** Every lift with main-work sets, most often trained first. `sessions` oldest first. */
export function lifts(sessions: SessionWithLogs[], bells: number[]): Lift[] {
  const byId = new Map<string, Lift>()
  for (const s of sessions) {
    const logs = workingLogs(s)
    for (const id of new Set(logs.map((l) => l.exercise_id))) {
      const ex = getExercise(id)
      if (!ex || !LIFT_CATEGORIES.includes(ex.category)) continue
      const e = exerciseSets(id, logs)
      if (!e) continue
      const weight = topWeight(e)
      const top = e.sets.filter((x) => x.weight === weight)
      const lift = byId.get(id) ?? { id, name: ex.name, unit: e.unit, points: [], goal: null, nextBell: null }
      if (lift.unit !== e.unit) continue
      lift.points.push({ date: s.performed_on, weight, value: Math.round((sum(top.map((x) => x.value)) / top.length) * 10) / 10, sets: top.length })
      byId.set(id, lift)
    }
  }
  return [...byId.values()]
    .map((l) => {
      const w = l.points.at(-1)!.weight
      const nextBell = w > 0 && l.unit === 'reps' ? ([...bells].sort((a, b) => a - b).find((b) => b > w) ?? null) : null
      return { ...l, nextBell, goal: nextBell ? (getExercise(l.id)?.bellUpReps ?? 8) : null }
    })
    .sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name))
}

export interface StrengthSummary extends Headline {
  /** The lift the headline is about. */
  liftId: string | null
}

const WINDOW_DAYS = 56

export function strengthSummary(all: Lift[], todayDate: ISODate): StrengthSummary {
  const since = addDays(todayDate, -WINDOW_DAYS)
  const recent = all.map((l) => ({ lift: l, pts: l.points.filter((p) => p.date >= since) })).filter((x) => x.pts.length >= 2)
  if (recent.length === 0) {
    if (all.length === 0) return { main: 'No lifts yet.', rest: 'Log a workout to start.', liftId: null }
    const trained = all.some((l) => l.points.at(-1)!.date >= since)
    return trained
      ? { main: 'You’re on the board.', rest: 'Repeat a workout to see a trend.', liftId: all[0].id }
      : { main: 'Ready when you are.', rest: 'Your last numbers are below.', liftId: all[0].id }
  }
  const scored = recent.map(({ lift, pts }) => {
    const last = pts.at(-1)!
    const first = pts.find((p) => p.weight === last.weight)!
    return { lift, last, first, ratio: first.value > 0 ? last.value / first.value : 1, bellUp: last.weight > pts[0].weight, from: pts[0].weight }
  })
  const byReps = [...scored].sort((a, b) => b.ratio - a.ratio)[0]
  const byBell = scored.find((s) => s.bellUp && s.from > 0)
  const lead = byReps.ratio >= 1.25 || !byBell ? byReps : byBell

  let main = 'Holding steady.'
  if (lead === byBell && lead.bellUp) main = `${lead.lift.name} moved up to ${lead.last.weight} lb.`
  else if (lead.ratio >= 2) main = `${lead.lift.name} doubled.`
  else if (lead.ratio > 1) main = `${lead.lift.name} is climbing.`

  const { goal } = lead.lift
  const left = goal ? Math.ceil(goal - lead.last.value) : null
  let rest = ''
  if (left !== null && left <= 0) rest = `You’ve hit the rep goal at ${lead.last.weight} lb.`
  else if (left !== null && left <= 4) rest = `${plural(left, 'rep')} per set from a heavier bell.`
  else if (byBell && byBell !== lead) rest = `${byBell.lift.name} moved up to ${byBell.last.weight} lb.`
  else if (lead.ratio > 1) rest = `${lead.first.value} to ${lead.last.value} ${lead.lift.unit} per set.`
  return { main, rest, liftId: lead.lift.id }
}

export const MUSCLES: { id: Muscle; label: string }[] = [
  { id: 'back', label: 'Back' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'chest', label: 'Chest' },
  { id: 'quads', label: 'Quads' },
  { id: 'glutes_hams', label: 'Glutes, hams' },
  { id: 'core', label: 'Core' },
]

/** Main-work sets per muscle over the last `days` days. Both sides of a set count as one. */
export function setsByMuscle(sessions: SessionWithLogs[], todayDate: ISODate, days = 28): Record<Muscle, number> {
  const out: Record<Muscle, number> = { back: 0, shoulders: 0, chest: 0, quads: 0, glutes_hams: 0, core: 0 }
  const since = addDays(todayDate, -days)
  for (const s of sessions) {
    if (s.performed_on <= since || s.performed_on > todayDate) continue
    for (const key of new Set(workingLogs(s).map((l) => `${l.exercise_id}|${l.set_number}`))) {
      const m = getExercise(key.split('|')[0])?.muscle
      if (m) out[m]++
    }
  }
  return out
}

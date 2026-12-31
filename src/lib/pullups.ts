import { addDays, startOfWeek, type ISODate } from './dates'
import type { Benchmark, SessionWithLogs } from './types'

/** Test id for "most pull-ups in one set", logged from the pull-up tracker. */
export const MAX_PULL_UPS = 'max_pull_ups'
export const MILESTONES = [1, 3, 5, 8, 10, 12, 15, 20, 25, 30]

export interface PullUps {
  best: { reps: number; date: ISODate } | null
  /** The next milestone; null past the last one. */
  next: number | null
  /** Best set per day, oldest first (tests included). */
  history: { date: ISODate; reps: number }[]
  /** Full pull-ups and chin-ups in workouts, this week. */
  repsThisWeek: number
  repsLastWeek: number
  chinUpBest: number | null
  /** Latest slow negatives and hangs, for the build-up. */
  negatives: { sets: number; reps: number; date: ISODate } | null
  hangSec: number | null
}

export function pullUps(sessions: SessionWithLogs[], tests: Benchmark[], today: ISODate): PullUps {
  const sorted = [...sessions].sort((a, b) => a.performed_on.localeCompare(b.performed_on))
  const logs = sorted.flatMap((s) => s.set_logs.map((l) => ({ ...l, date: s.performed_on })))
  const reps = (id: string) => logs.filter((l) => l.exercise_id === id && (l.reps ?? 0) > 0)

  const byDay = new Map<ISODate, number>()
  const add = (date: ISODate, n: number) => byDay.set(date, Math.max(byDay.get(date) ?? 0, n))
  for (const l of reps('pull_up')) add(l.date, l.reps!)
  for (const t of tests) if (t.test_id === MAX_PULL_UPS && Number(t.value) > 0) add(t.tested_on, Number(t.value))
  const history = [...byDay].map(([date, n]) => ({ date, reps: n })).sort((a, b) => a.date.localeCompare(b.date))
  // The first day a best was reached.
  const best = history.reduce<{ date: ISODate; reps: number } | null>((b, h) => (!b || h.reps > b.reps ? h : b), null)

  const full = [...reps('pull_up'), ...reps('chin_up')]
  const week = startOfWeek(today)
  const total = (from: ISODate, to: ISODate) => full.filter((l) => l.date >= from && l.date < to).reduce((n, l) => n + l.reps!, 0)
  const chin = reps('chin_up').map((l) => l.reps!)
  const negs = [...reps('pull_up_negative'), ...reps('chin_up_negative')].sort((a, b) => a.date.localeCompare(b.date))
  const lastNeg = negs.at(-1)
  const lastNegs = lastNeg ? negs.filter((l) => l.session_id === lastNeg.session_id) : []
  const hangs = [
    ...logs.filter((l) => l.exercise_id === 'dead_hang' && l.seconds !== null).map((l) => l.seconds!),
    ...tests.filter((t) => t.test_id === 'dead_hang').map((t) => Number(t.value)),
  ]
  return {
    best,
    next: MILESTONES.find((n) => n > (best?.reps ?? 0)) ?? null,
    history,
    repsThisWeek: total(week, addDays(week, 7)),
    repsLastWeek: total(addDays(week, -7), week),
    chinUpBest: chin.length ? Math.max(...chin) : null,
    negatives: lastNeg ? { sets: lastNegs.length, reps: Math.min(...lastNegs.map((l) => l.reps!)), date: lastNeg.date } : null,
    hangSec: hangs.length ? Math.max(...hangs) : null,
  }
}

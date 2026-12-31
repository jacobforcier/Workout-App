import { describe, expect, it } from 'vitest'
import { MAX_PULL_UPS, pullUps } from './pullups'
import type { Benchmark, SessionWithLogs } from './types'

const s = (performed_on: string, sets: [string, number | null, number?][]) =>
  ({ performed_on, set_logs: sets.map(([exercise_id, reps, seconds], i) => ({ session_id: performed_on, exercise_id, set_number: i + 1, reps, seconds: seconds ?? null })) }) as unknown as SessionWithLogs
const t = (tested_on: string, value: number): Benchmark => ({ id: tested_on, athlete_id: 'a', test_id: MAX_PULL_UPS, tested_on, value, notes: null })

describe('pull-up tracker', () => {
  it('starts from nothing', () => {
    expect(pullUps([], [], '2026-12-30')).toMatchObject({ best: null, next: 1, negatives: null, history: [] })
  })
  it('takes the best set from workouts or tests, and the day it was first reached', () => {
    const p = pullUps([s('2026-12-28', [['pull_up', 2], ['pull_up', 3]]), s('2026-12-30', [['pull_up', 3], ['chin_up', 4]])], [t('2026-12-20', 1)], '2026-12-30')
    expect(p.best).toEqual({ date: '2026-12-28', reps: 3 })
    expect(p.next).toBe(5)
    expect(p.history.map((h) => h.reps)).toEqual([1, 3, 3])
    expect([p.repsThisWeek, p.repsLastWeek, p.chinUpBest]).toEqual([12, 0, 4])
  })
  it('keeps negatives apart from full reps', () => {
    const p = pullUps([s('2026-12-30', [['pull_up_negative', 5], ['pull_up_negative', 4], ['dead_hang', null, 30]])], [], '2026-12-30')
    expect(p).toMatchObject({ best: null, repsThisWeek: 0, negatives: { sets: 2, reps: 4 }, hangSec: 30 })
  })
})

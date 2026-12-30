import { describe, expect, it } from 'vitest'
import { exercises } from '../content'
import { autoRead, compareSession, lifts, previousSession, setsByMuscle, strengthSummary, workoutHeadline } from './analysis'
import type { SessionWithLogs, SetLog } from './types'

let n = 0
type Ex = [id: string, weight: number | null, reps: number[], side?: 'left' | 'right']
function session(performed_on: string, ex: Ex[], over: Partial<SessionWithLogs> = {}): SessionWithLogs {
  const set_logs = ex.flatMap(([exercise_id, weight_lb, reps, side]) =>
    reps.map((r, i): SetLog => ({ id: `l${n++}`, session_id: '', exercise_id, set_number: i + 1, reps: r, weight_lb, seconds: null, side: side ?? 'both', rest_sec: null, edited: null })),
  )
  return { id: `s${n++}`, household_id: 'h', athlete_id: 'a', workout_id: 'strength_a', performed_on, started_at: null, duration_sec: 1800, bell_lb: 35, rpe: 6, feel: 4, trained_fasted: null, notes: null, completed: true, set_logs, ...over }
}
const headline = (all: SessionWithLogs[]) => {
  const cur = all.at(-1)!
  const prev = previousSession(all, cur)
  const rows = compareSession(all, cur, prev)
  return { ...workoutHeadline(cur, prev, rows), rows, read: autoRead(cur, prev, rows) }
}

describe('workout headline', () => {
  it('names the lift that went up', () => {
    const h = headline([session('2026-12-07', [['single_arm_press', 35, [8, 8, 8]], ['goblet_squat', 53, [15]]]), session('2026-12-14', [['single_arm_press', 35, [10, 10, 10]], ['goblet_squat', 53, [15]]])])
    expect([h.main, h.rest]).toEqual(['Single-arm press went up.', 'The rest held.'])
  })
  it('uses the weaker side', () => {
    const h = headline([session('2026-12-07', [['single_arm_press', 35, [8], 'left'], ['single_arm_press', 35, [8], 'right']]), session('2026-12-14', [['single_arm_press', 35, [8], 'left'], ['single_arm_press', 35, [12], 'right']])])
    expect(h.main).toBe('Every lift held.')
  })
  it('counts a heavier bell with fewer reps as up', () => {
    expect(headline([session('2026-12-07', [['goblet_squat', 35, [15]]]), session('2026-12-14', [['goblet_squat', 53, [8]]])]).main).toBe('Goblet squat went up.')
  })
  it("doesn't call a shortened session weaker", () => {
    const h = headline([session('2026-12-07', [['goblet_squat', 53, [15, 15, 15]]]), session('2026-12-14', [['goblet_squat', 53, [15]]], { completed: false })])
    expect(h.main).toBe('Short session logged.')
  })
  it('compares with the last full session, and notices a returning lift', () => {
    const old = session('2026-12-01', [['single_leg_deadlift', 53, [10]], ['goblet_squat', 53, [15]]])
    const full = session('2026-12-07', [['goblet_squat', 53, [15]]])
    const short = session('2026-12-10', [['goblet_squat', 53, [5]]], { completed: false })
    const now = session('2026-12-14', [['goblet_squat', 53, [15]], ['single_leg_deadlift', 53, [10]]])
    expect(previousSession([old, full, short, now], now)).toBe(full)
    expect(headline([old, full, short, now]).main).toBe('Single-leg deadlift is back.')
  })
  it('handles first and recovery sessions', () => {
    expect(headline([session('2026-12-07', [['goblet_squat', 53, [15]]])]).main).toBe('First one logged.')
    expect(headline([session('2026-12-07', [], { workout_id: 'recovery' })]).main).toBe('Recovery done.')
  })
})

describe('strength', () => {
  const s = [session('2026-11-03', [['single_arm_press', 35, [5, 5, 5]]]), session('2026-12-21', [['single_arm_press', 35, [10, 10, 10]]])]
  it('leads with the biggest gain and the distance to the next bell', () => {
    const all = lifts(s, [35, 53])
    expect(all[0]).toMatchObject({ goal: 12, nextBell: 53 })
    expect(strengthSummary(all, '2026-12-21')).toMatchObject({ main: 'Single-arm press doubled.', rest: '2 reps per set from a heavier bell.' })
  })
  it('has no goal at the heaviest bell', () => {
    expect(lifts(s, [35])[0].goal).toBeNull()
  })
  it('copes with no lifts and with old ones', () => {
    expect(strengthSummary([], '2026-12-21').main).toBe('No lifts yet.')
    expect(strengthSummary(lifts(s, [35]), '2027-06-01').main).toBe('Ready when you are.')
  })
  it('counts both sides of a set once', () => {
    const one = [session('2026-12-20', [['single_arm_press', 35, [8, 8], 'left'], ['single_arm_press', 35, [8, 8], 'right']])]
    expect(setsByMuscle(one, '2026-12-21').shoulders).toBe(2)
    expect(setsByMuscle(one, '2027-02-21').shoulders).toBe(0)
  })
  it('gives every strength exercise a muscle', () => {
    // The body map has no calves region, so calf work is left out like grip.
    const skip = ['mobility', 'grip', 'conditioning', 'calves']
    expect(exercises.filter((e) => !skip.includes(e.category) && !e.muscle).map((e) => e.id)).toEqual([])
  })
})

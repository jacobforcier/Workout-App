import { describe, expect, it } from 'vitest'
import {
  callouts,
  challengeForWeek,
  challenges,
  challengeStandings,
  monthlyBoard,
  POINTS,
  setStrength,
  streakRace,
  weeklyBoard,
  type BoardData,
  type BoardSession,
  type BoardSet,
} from './leaderboard'

// Both athletes use a custom plan: Mon/Wed/Fri strength, rest otherwise.
const PLAN = ['strength_a', null, 'strength_b', null, 'strength_c', null, null]
const athlete = (id: string, name: string) => ({
  id,
  name,
  household_id: 'h',
  kind: 'adult' as const,
  custom_rotation: PLAN,
  first_session: '2026-10-26',
})

let n = 0
function session(athleteId: string, date: string, workout: string, sets: Omit<BoardSet, 'session_id' | 'set_number' | 'side' | 'seconds'>[]) {
  const id = `s${++n}`
  return {
    s: { id, athlete_id: athleteId, workout_id: workout, performed_on: date, completed: true } as BoardSession,
    sets: sets.map((x, i) => ({ ...x, session_id: id, set_number: i + 1, side: 'both' as const, seconds: null })),
  }
}

function build(parts: ReturnType<typeof session>[], extra: Partial<BoardData> = {}): BoardData {
  return {
    league: { id: 'l', name: 'Test', join_code: 'ABC123' },
    athletes: [athlete('jake', 'Jake'), athlete('jeff', 'Jeff')],
    sessions: parts.map((p) => p.s),
    sets: parts.flatMap((p) => p.sets),
    challenges: [],
    body: [],
    ...extra,
  }
}

const press = (weight: number, reps: number) => ({ exercise_id: 'kb_press', weight_lb: weight, reps })

describe('setStrength', () => {
  it('caps reps so grinding past 12 earns nothing', () => {
    expect(setStrength({ weight_lb: 20, reps: 12 })).toBe(setStrength({ weight_lb: 20, reps: 25 }))
  })
  it('ignores unloaded sets', () => {
    expect(setStrength({ weight_lb: 0, reps: 10 })).toBeNull()
    expect(setStrength({ weight_lb: null, reps: 10 })).toBeNull()
  })
})

describe('weeklyBoard', () => {
  const TODAY = '2026-11-29' // Sunday; week is Nov 23–29
  it('scores against your own past, so a lighter bell can win', () => {
    const data = build([
      // Jake: heavy bell, no change.
      session('jake', '2026-11-16', 'strength_a', [press(53, 5)]),
      session('jake', '2026-11-23', 'strength_a', [press(53, 5)]),
      // Jeff: light bell, more reps than before.
      session('jeff', '2026-11-16', 'strength_a', [press(20, 5)]),
      session('jeff', '2026-11-23', 'strength_a', [press(20, 8)]),
    ])
    const board = weeklyBoard(data, TODAY)
    const jeff = board.find((r) => r.athlete.id === 'jeff')!.score
    const jake = board.find((r) => r.athlete.id === 'jake')!.score
    expect(jake.gain).toBeCloseTo(0)
    expect(jeff.gain).toBeGreaterThan(0.05)
    expect(jeff.prs.length).toBe(1)
    expect(board[0].athlete.id).toBe('jeff')
  })

  it('caps session points at planned slots and gives a perfect-week bonus', () => {
    const data = build([
      session('jake', '2026-11-23', 'strength_a', []),
      session('jake', '2026-11-24', 'strength_a', []), // extra on a rest day
      session('jake', '2026-11-25', 'strength_b', []),
      session('jake', '2026-11-27', 'strength_c', []),
      session('jake', '2026-11-28', 'strength_c', []), // another extra
    ])
    const s = weeklyBoard(data, TODAY).find((r) => r.athlete.id === 'jake')!.score
    expect(s.planned).toBe(3)
    expect(s.done).toBe(3)
    expect(s.consistency).toBe(1)
    expect(s.points).toBe(POINTS.consistency + POINTS.perfectWeek)
  })

  it('leaves out athletes who have not trained in 4 weeks', () => {
    const data = build([session('jake', '2026-11-23', 'strength_a', [])])
    expect(weeklyBoard(data, TODAY).map((r) => r.athlete.id)).toEqual(['jake'])
  })

  it("caps PR points so more exercises don't win by volume", () => {
    const lifts = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => ({ exercise_id: `lift_${x}`, weight_lb: 35, reps: 5 }))
    const heavier = lifts.map((l) => ({ ...l, weight_lb: 53 }))
    const data = build([session('jake', '2026-11-16', 'strength_a', lifts), session('jake', '2026-11-23', 'strength_a', heavier)])
    const s = weeklyBoard(data, TODAY).find((r) => r.athlete.id === 'jake')!.score
    expect(s.prs.length).toBe(6)
    expect(s.points).toBe(Math.round((1 / 3) * POINTS.consistency) + POINTS.prCap * POINTS.pr)
  })

  it('does not score or require recovery walks', () => {
    const plan = ['strength_a', 'recovery', 'strength_b', 'recovery', 'strength_c', 'recovery', null]
    const data = build([
      session('jeff', '2026-11-23', 'strength_a', []),
      session('jeff', '2026-11-25', 'strength_b', []),
      session('jeff', '2026-11-27', 'strength_c', []),
    ])
    data.athletes = data.athletes.map((a) => (a.id === 'jeff' ? { ...a, custom_rotation: plan } : a))
    const s = weeklyBoard(data, TODAY).find((r) => r.athlete.id === 'jeff')!.score
    expect(s.planned).toBe(3)
    expect(s.consistency).toBe(1)
    expect(s.streak).toBe(3)
  })
})

describe('weekly challenge', () => {
  it('rotates through every challenge, one per week', () => {
    const ids = Array.from({ length: challenges.length }, (_, i) => challengeForWeek(`2026-01-${String(5 + i * 7).padStart(2, '0')}`).id)
    expect(new Set(ids).size).toBe(challenges.length)
  })

  it('ranks by share of your own best, and caps timed holds', () => {
    const week = '2026-11-23'
    const c = challengeForWeek(week)
    const prevWeek = '2026-11-16'
    const big = c.cap ? c.cap * 10 : 1000
    const data = build([session('jake', week, 'strength_a', []), session('jeff', week, 'strength_a', [])], {
      challenges: [
        { athlete_id: 'jake', week_start: prevWeek, challenge_id: c.id, value: 100, created_at: '2026-11-17T12:00:00Z' },
        { athlete_id: 'jake', week_start: week, challenge_id: c.id, value: 90, created_at: '2026-11-24T12:00:00Z' },
        { athlete_id: 'jeff', week_start: prevWeek, challenge_id: c.id, value: 40, created_at: '2026-11-17T12:00:00Z' },
        { athlete_id: 'jeff', week_start: week, challenge_id: c.id, value: big, created_at: '2026-11-24T12:00:00Z' },
      ],
    })
    const { rows } = challengeStandings(data, week, '2026-11-29')
    expect(rows[0].athlete.id).toBe('jeff')
    if (c.cap) expect(rows[0].value).toBe(c.cap)
    expect(rows[1].ratio).toBeCloseTo(0.9)
  })
})

describe('monthlyBoard and streaks', () => {
  it('adds up weeks that end in the month', () => {
    const data = build([session('jake', '2026-11-23', 'strength_a', []), session('jake', '2026-11-25', 'strength_b', [])])
    const rows = monthlyBoard(data, '2026-11', '2026-11-29')
    expect(rows[0].points).toBe(Math.round((2 / 3) * POINTS.consistency))
  })

  it('a session moved to another day does not break the streak', () => {
    const data = build([
      session('jeff', '2026-11-16', 'strength_a', []),
      session('jeff', '2026-11-18', 'strength_b', []),
      session('jeff', '2026-11-21', 'strength_c', []), // Saturday instead of Friday
      session('jeff', '2026-11-23', 'strength_a', []),
    ])
    const jeff = streakRace(data, '2026-11-29').find((r) => r.athlete.id === 'jeff')!
    expect(jeff.streak).toBe(4)
  })

  it('a week short of the plan ends the streak', () => {
    const data = build([
      session('jeff', '2026-11-16', 'strength_a', []), // only 1 of 3
      session('jeff', '2026-11-23', 'strength_a', []),
      session('jeff', '2026-11-25', 'strength_b', []),
    ])
    expect(streakRace(data, '2026-11-29').find((r) => r.athlete.id === 'jeff')!.streak).toBe(2)
  })

  it('races current streaks, skipping planned rest days', () => {
    const data = build([
      session('jake', '2026-11-23', 'strength_a', []),
      session('jake', '2026-11-25', 'strength_b', []),
      session('jake', '2026-11-27', 'strength_c', []),
    ])
    expect(streakRace(data, '2026-11-29')[0].streak).toBe(3)
  })
})

describe('callouts', () => {
  it('announces PRs and streak milestones', () => {
    const data = build([
      session('jake', '2026-11-23', 'strength_a', [press(35, 8)]),
      session('jake', '2026-11-25', 'strength_b', [press(53, 3)]),
      session('jake', '2026-11-27', 'strength_c', []),
    ])
    const texts = callouts(data, '2026-11-29').map((c) => c.text)
    expect(texts.some((t) => t.includes('heaviest yet, 53 lb'))).toBe(true)
    expect(texts.some((t) => t.includes('3-session streak'))).toBe(true)
  })
})

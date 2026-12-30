import { describe, expect, it } from 'vitest'
import { getWorkout, workouts, type Workout } from '../content'
import { buildPlan, buildSetLogs, defaultEntryLog, prefillReps, stepEntries, weightOptions, type EntryLog, type PlanStep } from './plan'
import { hitAllTargets, progressionUnits } from './progression'

const w = (id: string) => getWorkout(id) as Workout

/** Mark every step done at its defaults, as tapping "Done" through the session would. */
function doAll(steps: PlanStep[], bell = 35) {
  const logs: Record<string, EntryLog> = {}
  const emomReached: Record<string, number> = {}
  for (const s of steps) {
    if (s.kind === 'emom') {
      logs[s.id] = { reps: null, weight: null, seconds: null, rest: null, done: true }
      emomReached[s.id] = s.minutes
      continue
    }
    const entries = stepEntries(s)
    entries.forEach((e, i) => {
      const rest = i === entries.length - 1 && (s.kind === 'work' || s.kind === 'round') ? s.restAfter : null
      logs[e.id] = { ...defaultEntryLog(e, e.item.exerciseId, bell), done: true, rest }
    })
  }
  return buildSetLogs(steps, { logs, exerciseFor: (key) => keyToExercise(steps, key), bell, emomReps: {}, emomReached })
}

function keyToExercise(steps: PlanStep[], itemKey: string): string {
  for (const s of steps) {
    if (s.kind === 'emom' && s.itemKey === itemKey) return s.item.exerciseId
    for (const e of stepEntries(s)) if (e.itemKey === itemKey) return e.item.exerciseId
  }
  throw new Error(itemKey)
}

describe('buildPlan: equipment blocks', () => {
  it('leaves out blocks that need equipment the athlete lacks', () => {
    const titles = (bar: boolean) => buildPlan(w('strength_a'), undefined, { has_pullup_bar: bar, has_dip_bars: false }).map((s) => s.blockTitle)
    expect(titles(true)).toContain('Chin-up work')
    expect(titles(false)).not.toContain('Chin-up work')
  })
})

describe('buildPlan: taps per session', () => {
  it('uses one step for the warm-up and one per circuit round', () => {
    const steps = buildPlan(w('foundation'))
    expect(steps.map((s) => s.kind)).toEqual(['checklist', 'round', 'round', 'round'])
  })

  it('logs both sides of a per-side set with one step', () => {
    const steps = buildPlan(w('joe_rogan_podcast'))
    // Warm-up + 4 exercises × 3 sets.
    expect(steps).toHaveLength(13)
    const first = steps[1]
    expect(first.kind === 'work' && first.entry.side).toBe('each')
  })

  it('keeps alternating sides and per-side timers', () => {
    const ss = buildPlan(w('simple_sinister')).filter((s) => s.kind === 'work')
    expect(ss.slice(0, 2).map((s) => s.kind === 'work' && s.entry.side)).toEqual(['left', 'right'])
    const recovery = buildPlan(w('recovery')).filter((s) => s.kind === 'work' && s.entry.item.exerciseId === 'worlds_greatest_stretch')
    expect(recovery).toHaveLength(2)
  })

  it('keeps every workout to a handful of taps', () => {
    for (const workout of workouts) expect(buildPlan(workout).length, workout.id).toBeLessThanOrEqual(22)
  })

  it('applies round and rest overrides', () => {
    const steps = buildPlan(w('joe_rogan'), { sets: { '0': 5 }, rest: { '0': 60 } })
    const rounds = steps.filter((s) => s.kind === 'round')
    expect(rounds).toHaveLength(5)
    expect(rounds[0].kind === 'round' && rounds[0].restAfter).toBe(60)
    expect(rounds[4].kind === 'round' && rounds[4].restAfter).toBeNull()
  })
})

describe('buildSetLogs', () => {
  it('turns a per-side entry into a left and a right row', () => {
    const logs = doAll(buildPlan(w('joe_rogan_podcast')))
    const swings = logs.filter((l) => l.exercise_id === 'one_arm_swing')
    expect(swings).toHaveLength(6)
    expect(swings.filter((l) => l.side === 'left')).toHaveLength(3)
    expect(swings.every((l) => l.reps === 10 && l.weight_lb === 35)).toBe(true)
  })

  it('logs the warm-up checklist at its targets', () => {
    const logs = doAll(buildPlan(w('joe_rogan')))
    expect(logs.filter((l) => l.exercise_id === 'two_hand_swing').map((l) => l.reps)).toEqual([20, 20])
  })

  it('records rest on the round that was followed by rest', () => {
    const logs = doAll(buildPlan(w('foundation')))
    expect(logs.filter((l) => l.rest_sec).map((l) => [l.exercise_id, l.set_number, l.rest_sec])).toEqual([
      ['single_arm_row', 1, 90],
      ['single_arm_row', 2, 90],
    ])
  })

  it('produces logs the progression logic accepts as "all targets hit"', () => {
    for (const workout of workouts) {
      const logs = doAll(buildPlan(workout))
      for (const unit of progressionUnits(workout)) expect(hitAllTargets(unit, logs), `${workout.id} ${unit.key}`).toBe(true)
    }
  })

  it('marks sets saved at their defaults as not edited, and changed ones as edited', () => {
    const steps = buildPlan(w('foundation'))
    const main = steps.find((s) => s.kind === 'round')!
    const [first, second] = stepEntries(main)
    const logs: Record<string, EntryLog> = {
      [first.id]: { ...defaultEntryLog(first, first.item.exerciseId, 35), done: true },
      [second.id]: { ...defaultEntryLog(second, second.item.exerciseId, 35), reps: 12, done: true, edited: true },
    }
    const rows = buildSetLogs(steps, { logs, exerciseFor: (key) => keyToExercise(steps, key), bell: 35, emomReps: {}, emomReached: {} })
    expect(rows.map((r) => [r.exercise_id, r.edited])).toEqual([
      [first.item.exerciseId, false],
      [second.item.exerciseId, true],
    ])
  })

  it('skips steps not marked done', () => {
    const steps = buildPlan(w('foundation'))
    expect(buildSetLogs(steps, { logs: {}, exerciseFor: () => 'x', bell: 35, emomReps: {}, emomReached: {} })).toEqual([])
  })
})

describe('30-minute plan', () => {
  const ids = ['strength_a_30', 'circuit_short', 'strength_b_30', 'strength_c_30', 'circuit_full']
  const mainIds = (id: string) => w(id).main.flatMap((b) => b.items.map((i) => i.exerciseId))

  it('has every workout, with pull-ups or chin-ups first on strength days', () => {
    for (const id of ids) expect(w(id), id).toBeDefined()
    expect(mainIds('strength_a_30')[0]).toBe('pull_up')
    expect(mainIds('strength_b_30')[0]).toBe('chin_up')
    expect(mainIds('strength_c_30')[0]).toBe('pull_up')
  })

  it('keeps overhead work out of Tuesday and Wednesday, and windmills out of strength days', () => {
    for (const id of ['circuit_short', 'strength_b_30']) {
      for (const press of ['single_arm_press', 'kb_clean_and_press', 'pike_push_up']) expect(mainIds(id), id).not.toContain(press)
    }
    for (const id of ['strength_a_30', 'strength_b_30', 'strength_c_30']) expect(mainIds(id), id).not.toContain('windmill')
  })

  it('caps pre-filled reps at the top of the range', () => {
    const windmill = w('circuit_full').main[0].items.find((i) => i.exerciseId === 'windmill')!
    expect(prefillReps(windmill, 12)).toBe(6)
    expect(prefillReps(windmill, 4)).toBe(4)
    const old = w('rogan_circuit').main[0].items.find((i) => i.exerciseId === 'windmill')!
    expect(prefillReps(old, 12)).toBe(12)
    for (const id of ids) for (const b of w(id).main) for (const i of b.items) if (i.maxReps) expect(i.maxReps, `${id} ${i.exerciseId}`).toBeGreaterThanOrEqual(i.reps!)
  })

  it('offers combined weights for two-bell lifts only', () => {
    expect(weightOptions('two_bell_front_squat', [35, 53])).toEqual([88])
    expect(weightOptions('two_bell_front_squat', [35, 44, 53])).toEqual([79, 88, 97])
    expect(weightOptions('two_bell_front_squat', [35])).toEqual([35])
    expect(weightOptions('goblet_squat', [35, 53])).toEqual([35, 53])
  })
})

import { describe, expect, it } from 'vitest'
import { bellForExercise } from './plan'

const last = (bell: number, logs: [string, number | null][]) => ({
  bell_lb: bell,
  set_logs: logs.map(([exercise_id, weight_lb]) => ({ exercise_id, weight_lb })),
})

describe('bellForExercise', () => {
  it('uses the session bell with no other information', () => {
    expect(bellForExercise('goblet_squat', 35, {}, null)).toBe(35)
  })
  it('a bell picked earlier this session sticks for that exercise only', () => {
    expect(bellForExercise('goblet_squat', 35, { goblet_squat: 53 }, null)).toBe(53)
    expect(bellForExercise('single_arm_press', 35, { goblet_squat: 53 }, null)).toBe(35)
  })
  it("remembers last session's deliberate per-exercise bell", () => {
    const prev = last(35, [['goblet_squat', 53], ['single_arm_press', 35]])
    expect(bellForExercise('goblet_squat', 35, {}, prev)).toBe(53)
    expect(bellForExercise('single_arm_press', 35, {}, prev)).toBe(35)
  })
  it('a heavier session bell does not move a lift that has history', () => {
    // Sue, Nov 30: session bell set to 35, press was 20 last time. The press stays at 20.
    expect(bellForExercise('single_arm_press', 35, {}, last(20, [['single_arm_press', 20]]))).toBe(20)
  })
  it('the session bell still sets lifts with no history', () => {
    expect(bellForExercise('goblet_squat', 26, {}, last(18, [['single_arm_press', 18]]))).toBe(26)
  })
  it('does not drop an exercise to a lighter session bell', () => {
    // Last time the session bell and the swing were both 53; today the session bell is 35.
    expect(bellForExercise('one_arm_swing', 35, {}, last(53, [['one_arm_swing', 53]]))).toBe(53)
  })
  it('a pick this session beats last time', () => {
    expect(bellForExercise('goblet_squat', 35, { goblet_squat: 35 }, last(35, [['goblet_squat', 53]]))).toBe(35)
  })
})

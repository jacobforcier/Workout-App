import { describe, expect, it } from 'vitest'
import { bodyNumber, bodySummary, bodyWeeks, waistDue } from './body'
import type { BodyMetric } from './types'

const m = (measured_on: string, bodyweight_lb: number | null, waist_in: number | null = null): BodyMetric => ({
  id: measured_on, athlete_id: 'a', measured_on, bodyweight_lb, waist_in, body_fat_pct: null, source: 'manual',
})
const TODAY = '2026-12-30' // Wednesday

describe('body tracking', () => {
  it('averages Monday to Sunday and keeps the last waist', () => {
    const w = bodyWeeks([m('2026-12-27', 180, 36), m('2026-12-21', 178, 36.5), m('2026-12-28', 177)])
    expect(w).toEqual([
      { weekStart: '2026-12-21', weight: 179, weighIns: 2, fat: null, waist: 36 },
      { weekStart: '2026-12-28', weight: 177, weighIns: 1, fat: null, waist: null },
    ])
  })
  it('compares with the week before and gives the pace from full weeks only', () => {
    const s = bodySummary(bodyWeeks([m('2026-11-30', 182), m('2026-12-07', 181), m('2026-12-14', 180), m('2026-12-21', 179), m('2026-12-28', 150)]), TODAY)
    expect(s.main).toBe('150 lb so far this week.')
    expect(s.rest).toBe('Down 29 from the week before.')
    expect(s.notes).toEqual(['Losing about 1 lb a week over the last 4 full weeks.'])
  })
  it('flags three flat weeks', () => {
    const s = bodySummary(bodyWeeks([m('2026-12-07', 180.2), m('2026-12-14', 180), m('2026-12-21', 180.4)]), TODAY)
    expect(s.notes[0]).toMatch(/flat for 3 weeks/)
  })
  it('gives no pace from old data', () => {
    expect(bodySummary(bodyWeeks([m('2026-10-05', 187), m('2026-10-19', 184), m('2026-11-02', 183)]), TODAY).notes).toEqual([])
  })
  it('asks for a waist on Sunday and Monday until it is done', () => {
    const rows = [m('2026-12-20', 180, 36)]
    expect(waistDue(rows, '2026-12-27')).toBe(true)
    expect(waistDue(rows, '2026-12-28')).toBe(true)
    expect(waistDue(rows, '2026-12-29')).toBe(false)
    expect(waistDue([...rows, m('2026-12-27', null, 36)], '2026-12-28')).toBe(false)
    expect(waistDue([], '2026-12-27')).toBe(false)
  })
  it('rejects slips', () => {
    expect([bodyNumber('', 'waist'), bodyNumber('36.5', 'waist'), bodyNumber('365', 'waist'), bodyNumber('1.2.3', 'weight')]).toEqual([null, 36.5, undefined, undefined])
  })
})

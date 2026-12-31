import { describe, expect, it } from 'vitest'
import { addSetRows, groupRows, removeRow, rowsValid, setLogChanges, toRows } from './editSession'
import type { SetLog } from './types'

const log = (id: string, set_number: number, side: SetLog['side'], reps: number | null = 8, extra: Partial<SetLog> = {}): SetLog => ({
  id, session_id: 's', exercise_id: 'press', set_number, reps, weight_lb: 35, seconds: null, side, rest_sec: 60, edited: false, ...extra,
})
const logs = [log('l1', 1, 'left'), log('r1', 1, 'right'), log('l2', 2, 'left'), log('r2', 2, 'right')]

describe('editing a saved session', () => {
  it('writes nothing when nothing changed', () => {
    expect(setLogChanges('s', logs, toRows(logs))).toEqual({ save: [], remove: [] })
  })
  it('writes only the changed set, marked as edited, and keeps its rest', () => {
    const rows = toRows(logs).map((r) => (r.id === 'l2' ? { ...r, reps: '6' } : r))
    expect(setLogChanges('s', logs, rows)).toEqual({ save: [log('l2', 2, 'left', 6, { edited: true })], remove: [] })
  })
  it('moves later sets up only when the whole set is gone', () => {
    const one = removeRow(toRows(logs), 'l1')
    expect(one.find((r) => r.id === 'l2')!.set_number).toBe(2)
    const both = removeRow(one, 'r1')
    expect(both.map((r) => [r.id, r.set_number])).toEqual([['l2', 1], ['r2', 1]])
    const c = setLogChanges('s', logs, both)
    expect(c.remove).toEqual(['l1', 'r1'])
    expect(c.save.map((l) => l.edited)).toEqual([false, false])
  })
  it('adds a set to both sides', () => {
    let n = 0
    const rows = addSetRows(toRows(logs), 'press', () => `new${++n}`)
    expect(groupRows(rows)[0].rows.slice(-2).map((r) => [r.set_number, r.side, r.reps])).toEqual([[3, 'left', '8'], [3, 'right', '8']])
    expect(setLogChanges('s', logs, rows).save.every((l) => l.edited)).toBe(true)
  })
  it('rejects blank, negative and part reps, and allows part pounds', () => {
    const [row] = toRows([logs[0]])
    for (const reps of ['', '-1', '7.5', 'x']) expect(rowsValid([{ ...row, reps }])).toBe(false)
    expect(rowsValid([{ ...row, weight: '17.5' }])).toBe(true)
  })
})

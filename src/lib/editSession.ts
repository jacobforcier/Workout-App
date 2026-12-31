import type { SetLog } from './types'

/** One saved set on the edit screen. Numbers are text while they're being typed. */
export interface EditRow {
  id: string
  exercise_id: string
  set_number: number
  side: SetLog['side']
  reps: string
  weight: string
  seconds: string
  /** Which numbers this set has. */
  has: { reps: boolean; weight: boolean; seconds: boolean }
}

const text = (n: number | null) => (n === null ? '' : String(Number(n)))

export function toRows(logs: SetLog[]): EditRow[] {
  return logs.map((l) => ({
    id: l.id,
    exercise_id: l.exercise_id,
    set_number: l.set_number,
    side: l.side,
    reps: text(l.reps),
    weight: text(l.weight_lb),
    seconds: text(l.seconds),
    has: { reps: l.reps !== null, weight: l.weight_lb !== null, seconds: l.seconds !== null },
  }))
}

const SIDES = { left: 0, right: 1, both: 2 }

/** Rows by exercise (in the order done), each in set order. */
export function groupRows(rows: EditRow[]): { exerciseId: string; rows: EditRow[] }[] {
  return [...new Set(rows.map((r) => r.exercise_id))].map((exerciseId) => ({
    exerciseId,
    rows: rows.filter((r) => r.exercise_id === exerciseId).sort((a, b) => a.set_number - b.set_number || SIDES[a.side] - SIDES[b.side]),
  }))
}

/** Removes a set. Later sets move up once nothing is left under that number. */
export function removeRow(rows: EditRow[], id: string): EditRow[] {
  const gone = rows.find((r) => r.id === id)
  if (!gone) return rows
  const left = rows.filter((r) => r.id !== id)
  const same = (r: EditRow) => r.exercise_id === gone.exercise_id
  if (left.some((r) => same(r) && r.set_number === gone.set_number)) return left
  return left.map((r) => (same(r) && r.set_number > gone.set_number ? { ...r, set_number: r.set_number - 1 } : r))
}

/** Adds a set after the exercise's last one, with the same numbers (both sides when it has two). */
export function addSetRows(rows: EditRow[], exerciseId: string, newId: () => string): EditRow[] {
  const mine = rows.filter((r) => r.exercise_id === exerciseId)
  if (mine.length === 0) return rows
  const last = Math.max(...mine.map((r) => r.set_number))
  return [...rows, ...mine.filter((r) => r.set_number === last).map((r) => ({ ...r, id: newId(), set_number: last + 1 }))]
}

const LIMITS = { reps: 999, weight: 999, seconds: 36_000 }

function parse(value: string, kind: keyof typeof LIMITS): number | null {
  const n = value.trim() === '' ? NaN : Number(value)
  if (!Number.isFinite(n) || n < 0 || n > LIMITS[kind] || (kind !== 'weight' && !Number.isInteger(n))) return null
  return n
}

export const isValid = (value: string, kind: keyof typeof LIMITS) => parse(value, kind) !== null

export const rowsValid = (rows: EditRow[]) =>
  rows.every((r) => (['reps', 'weight', 'seconds'] as const).every((k) => !r.has[k] || isValid(r[k], k)))

/** What to write: changed and added sets in full, and the ids of removed ones. Rows must be valid. */
export function setLogChanges(sessionId: string, before: SetLog[], rows: EditRow[]): { save: SetLog[]; remove: string[] } {
  const save: SetLog[] = []
  for (const r of rows) {
    const old = before.find((l) => l.id === r.id)
    const next = {
      reps: r.has.reps ? parse(r.reps, 'reps') : null,
      weight_lb: r.has.weight ? parse(r.weight, 'weight') : null,
      seconds: r.has.seconds ? parse(r.seconds, 'seconds') : null,
    }
    const same = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Number(a) === Number(b))
    const numbersSame = !!old && same(old.reps, next.reps) && same(old.weight_lb, next.weight_lb) && same(old.seconds, next.seconds)
    if (old && numbersSame && old.set_number === r.set_number) continue
    save.push({
      id: r.id,
      session_id: sessionId,
      exercise_id: r.exercise_id,
      set_number: r.set_number,
      side: r.side,
      rest_sec: old?.rest_sec ?? null,
      ...next,
      edited: numbersSame ? old!.edited : true,
    })
  }
  return { save, remove: before.filter((l) => !rows.some((r) => r.id === l.id)).map((l) => l.id) }
}

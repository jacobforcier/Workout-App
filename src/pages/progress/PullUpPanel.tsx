import { useMemo, useState, type FormEvent } from 'react'
import { TrendLine } from '../../components/Charts'
import { Button, ErrorBox, Field, inputClass } from '../../components/ui'
import { addBenchmark } from '../../lib/api'
import { formatDate, today } from '../../lib/dates'
import { MAX_PULL_UPS, pullUps } from '../../lib/pullups'
import type { Athlete, Benchmark, SessionWithLogs } from '../../lib/types'
import { muted, Panel } from './parts'

export default function PullUpPanel({ athlete, sessions, tests, onSaved }: { athlete: Athlete; sessions: SessionWithLogs[]; tests: Benchmark[]; onSaved: () => void }) {
  const todayDate = today()
  const p = useMemo(() => pullUps(sessions, tests, todayDate), [sessions, tests, todayDate])
  const [open, setOpen] = useState(false)
  const [reps, setReps] = useState('')
  const [date, setDate] = useState(todayDate)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const n = Number(reps)
  const valid = Number.isInteger(n) && n >= 1 && n <= 100 && date !== '' && date <= todayDate

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await addBenchmark({ athlete_id: athlete.id, test_id: MAX_PULL_UPS, tested_on: date, value: n, notes: null })
      setReps('')
      setOpen(false)
      onSaved()
    } catch (err) {
      setError(err as Error)
    } finally {
      setBusy(false)
    }
  }

  const best = p.best?.reps ?? 0
  const facts = [
    p.repsThisWeek + p.repsLastWeek > 0 ? { l: 'Full reps this week', v: `${p.repsThisWeek} (${p.repsLastWeek} last week)` } : null,
    p.chinUpBest !== null ? { l: 'Best set of chin-ups', v: String(p.chinUpBest) } : null,
    p.negatives ? { l: `Negatives, ${formatDate(p.negatives.date)}`, v: `${p.negatives.sets} × ${p.negatives.reps}` } : null,
    p.hangSec !== null ? { l: 'Longest hang', v: `${p.hangSec} s` } : null,
  ].filter((f) => f !== null)

  return (
    <Panel title="Pull-ups" side={p.next && <span className={`text-sm ${muted}`}>Next goal: {p.next} in a row</span>}>
      <div>
        <div className="flex items-end gap-3">
          <span className="font-display tabular text-5xl leading-none font-semibold">{best}</span>
          <span className={`text-sm ${muted}`}>{p.best ? `best set, ${formatDate(p.best.date)}` : 'No full pull-ups logged yet'}</span>
        </div>
        {p.next && (
          <div className="mt-3 flex gap-1.5" role="img" aria-label={`${best} of ${p.next}`}>
            {Array.from({ length: p.next }, (_, i) => (
              <span key={i} className={`h-2.5 flex-1 rounded-full ${i < best ? 'bg-brand-600' : 'bg-slate-200 dark:bg-slate-700'}`} />
            ))}
          </div>
        )}
      </div>
      {p.history.length >= 2 && <TrendLine data={p.history.map((h) => ({ label: formatDate(h.date), value: h.reps }))} unit="reps" />}
      {facts.length > 0 && (
        <dl className="divide-y divide-slate-200 dark:divide-slate-800">
          {facts.map((f) => (
            <div key={f.l} className="flex justify-between gap-3 py-2">
              <dt className={muted}>{f.l}</dt>
              <dd className="tabular font-semibold">{f.v}</dd>
            </div>
          ))}
        </dl>
      )}
      {open ? (
        <form className="flex flex-col gap-3" onSubmit={submit}>
          <p className={`text-sm ${muted}`}>Do this fresh, palms away. Count only reps from a dead hang to chin over the bar, with no swinging.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Clean reps">
              <input className={inputClass} inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value.replace(/\D/g, ''))} />
            </Field>
            <Field label="Date">
              <input className={inputClass} type="date" max={todayDate} value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
          {error && <ErrorBox error={error} title="Couldn't save" />}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !valid}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Log a max set
        </Button>
      )}
    </Panel>
  )
}

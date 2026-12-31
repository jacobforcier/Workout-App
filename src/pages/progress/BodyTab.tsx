import { useMemo, useState, type FormEvent } from 'react'
import { ChartCard, TrendLine } from '../../components/Charts'
import { Button, Card, ErrorBox, Field, inputClass, Spinner } from '../../components/ui'
import type { AsyncState } from '../../hooks/useAsync'
import { deleteBodyMetric, saveBodyMetric } from '../../lib/api'
import { bodyNumber, bodySummary, bodyWeeks, waistDue } from '../../lib/body'
import { formatDate, today } from '../../lib/dates'
import type { Athlete, BodyMetric } from '../../lib/types'
import { useApp } from '../../state/AppContext'
import HealthSync from './HealthSync'
import { Heading, muted, Panel, ReadCard } from './parts'

const WEEKS = 16
const SHOWN = 10

export default function BodyTab({ athlete, q }: { athlete: Athlete; q: AsyncState<BodyMetric[]> }) {
  const { session } = useApp()
  const todayDate = today()
  const rows = useMemo(() => q.data ?? [], [q.data])
  const weeks = useMemo(() => bodyWeeks(rows), [rows])
  const summary = bodySummary(weeks, todayDate)
  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} title="Couldn't load body metrics" />
  if (!q.data) return <Spinner />

  const points = (k: 'weight' | 'waist' | 'fat') =>
    weeks.flatMap((w) => (w[k] === null ? [] : [{ label: formatDate(w.weekStart), value: w[k] }])).slice(-WEEKS)
  const fat = points('fat')
  return (
    <>
      <Heading over={`${athlete.name}, weekly averages`} headline={summary} />
      {summary.notes.length > 0 && (
        <ReadCard title="The trend">
          {summary.notes.map((n) => (
            <p key={n} className="leading-relaxed">
              {n}
            </p>
          ))}
        </ReadCard>
      )}
      <LogForm athlete={athlete} rows={rows} waistDue={waistDue(rows, todayDate)} onSaved={q.reload} />
      {athlete.user_id !== null && athlete.user_id === session?.user.id && <HealthSync athlete={athlete} />}
      <ChartCard title="Weight" sub="Weekly average, lb">
        <TrendLine data={points('weight')} unit="lb" />
      </ChartCard>
      <ChartCard title="Waist" sub="Last measurement each week, inches">
        <TrendLine data={points('waist')} unit="in" />
      </ChartCard>
      {fat.length > 0 && (
        <ChartCard title="Body fat" sub="Weekly average, %. Home scales only estimate this, so trust your waist more.">
          <TrendLine data={fat} unit="%" />
        </ChartCard>
      )}
      {rows.length > 0 && <Entries rows={rows} onChanged={q.reload} />}
    </>
  )
}

function LogForm({ athlete, rows, waistDue, onSaved }: { athlete: Athlete; rows: BodyMetric[]; waistDue: boolean; onSaved: () => void }) {
  const [text, setText] = useState({ weight: '', waist: '', fat: '' })
  const [date, setDate] = useState(today())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [saved, setSaved] = useState(false)
  const n = { weight: bodyNumber(text.weight, 'weight'), waist: bodyNumber(text.waist, 'waist'), fat: bodyNumber(text.fat, 'fat') }
  const bad = Object.values(n).includes(undefined)
  const empty = Object.values(n).every((v) => v === null)
  const dateOk = date !== '' && date <= today()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await saveBodyMetric(athlete.id, date, { bodyweight_lb: n.weight ?? null, waist_in: n.waist ?? null, body_fat_pct: n.fat ?? null }, rows.find((r) => r.measured_on === date))
      setText({ weight: '', waist: '', fat: '' })
      setSaved(true)
      onSaved()
    } catch (err) {
      setError(err as Error)
    } finally {
      setBusy(false)
    }
  }
  const field = (k: keyof typeof text, label: string) => (
    <Field label={label}>
      <input
        className={`${inputClass} ${n[k] === undefined ? '!border-red-600 dark:!border-red-400' : ''}`}
        inputMode="decimal"
        aria-invalid={n[k] === undefined}
        value={text[k]}
        onChange={(e) => {
          setSaved(false)
          setText({ ...text, [k]: e.target.value.replace(',', '.').replace(/[^\d.]/g, '') })
        }}
      />
    </Field>
  )
  return (
    <Card className={waistDue ? '!border-brand-500' : ''}>
      <h2 className="text-lg font-bold">{waistDue ? 'Time to measure your waist' : 'Add a measurement'}</h2>
      <p className={`mb-3 text-sm ${muted}`}>Waist: tape level at your belly button, relaxed, after breathing out. Fill in only what you measured.</p>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <div className="grid grid-cols-2 gap-3">
          {field('waist', 'Waist (in)')}
          {field('weight', 'Weight (lb)')}
          {field('fat', 'Body fat (%)')}
          <Field label="Date">
            <input className={inputClass} type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {bad && <p className="font-semibold text-red-700 dark:text-red-300">Check the outlined number.</p>}
        {error && <ErrorBox error={error} title="Couldn't save" />}
        <Button type="submit" disabled={busy || bad || empty || !dateOk}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
        {saved && (
          <p role="status" className="text-center font-semibold text-green-800 dark:text-green-300">
            ✓ Saved
          </p>
        )}
      </form>
    </Card>
  )
}

function Entries({ rows, onChanged }: { rows: BodyMetric[]; onChanged: () => void }) {
  const [all, setAll] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const sorted = [...rows].reverse()
  const remove = async (r: BodyMetric) => {
    const from = r.source === 'health' ? ' If it is still in Apple Health, delete it there too, or it may come back.' : ''
    if (!window.confirm(`Delete the entry for ${formatDate(r.measured_on)}?${from}`)) return
    setError(null)
    try {
      await deleteBodyMetric(r.id)
      onChanged()
    } catch (e) {
      setError(e as Error)
    }
  }
  return (
    <Panel title="Entries">
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {(all ? sorted : sorted.slice(0, SHOWN)).map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-1">
            <span className="flex-1">
              {formatDate(r.measured_on, { weekday: 'short', month: 'short', day: 'numeric' })}
              {r.source === 'health' && <span className={`block text-sm ${muted}`}>Apple Health</span>}
            </span>
            <span className="tabular text-right font-semibold">
              {[r.bodyweight_lb !== null && `${Number(r.bodyweight_lb)} lb`, r.waist_in !== null && `${Number(r.waist_in)} in`, r.body_fat_pct !== null && `${Number(r.body_fat_pct)}%`]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <Button variant="ghost" className="!px-3" aria-label={`Delete ${formatDate(r.measured_on)}`} onClick={() => void remove(r)}>
              ✕
            </Button>
          </li>
        ))}
      </ul>
      {error && <ErrorBox error={error} title="Couldn't delete it" />}
      {sorted.length > SHOWN && (
        <Button variant="secondary" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${sorted.length}`}
        </Button>
      )}
    </Panel>
  )
}

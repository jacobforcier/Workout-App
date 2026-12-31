import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button, Card, ErrorBox, Field, inputClass, PageTitle, Spinner } from '../components/ui'
import { exerciseName, workoutName } from '../content'
import { useAsync } from '../hooks/useAsync'
import { deleteSession, editSession, getSessionWithLogs } from '../lib/api'
import { formatDate, today } from '../lib/dates'
import { addSetRows, groupRows, isValid, removeRow, rowsValid, setLogChanges, toRows, type EditRow } from '../lib/editSession'
import type { SessionWithLogs } from '../lib/types'

const FEELS = ['Awful', 'Meh', 'OK', 'Good', 'Great']

export default function EditSession() {
  const { id = '' } = useParams()
  const q = useAsync(() => getSessionWithLogs(id), [id])
  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} title="Couldn't load this workout" />
  if (q.loading) return <Spinner />
  if (!q.data) return <ErrorBox error="It may have been deleted." title="Workout not found" />
  return <Editor key={q.data.id} session={q.data} />
}

function Editor({ session }: { session: SessionWithLogs }) {
  const navigate = useNavigate()
  const startMinutes = session.duration_sec === null ? '' : String(Math.round(session.duration_sec / 60))
  const [rows, setRows] = useState(() => toRows(session.set_logs))
  const [date, setDate] = useState(session.performed_on)
  const [minutes, setMinutes] = useState(startMinutes)
  const [rpe, setRpe] = useState(session.rpe)
  const [feel, setFeel] = useState(session.feel)
  const [notes, setNotes] = useState(session.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const minutesOk = minutes === '' || (/^\d+$/.test(minutes) && Number(minutes) <= 600)
  const dateOk = date !== '' && date <= today()
  const valid = rowsValid(rows) && minutesOk && dateOk
  const change = (id: string, patch: Partial<EditRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const act = async (fn: () => Promise<void>, to: string) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      navigate(to, { replace: true })
    } catch (e) {
      setError(e as Error)
      setBusy(false)
    }
  }
  const save = () =>
    act(
      () =>
        editSession(
          session.id,
          {
            performed_on: date,
            // Untouched minutes keep the exact time.
            duration_sec: minutes === startMinutes ? session.duration_sec : minutes === '' ? null : Number(minutes) * 60,
            rpe,
            feel,
            notes: notes.trim() || null,
          },
          setLogChanges(session.id, session.set_logs, rows),
        ),
      `/progress?tab=workout&session=${session.id}`,
    )
  const remove = () => {
    if (window.confirm(`Delete this ${workoutName(session.workout_id)} and all its sets? This can't be undone.`)) {
      void act(() => deleteSession(session.id), '/progress?tab=workout')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub={formatDate(session.performed_on, { weekday: 'long', month: 'long', day: 'numeric' })}>Edit {workoutName(session.workout_id)}</PageTitle>

      {groupRows(rows).map((g) => (
        <Card key={g.exerciseId}>
          <h2 className="font-extrabold">{exerciseName(g.exerciseId)}</h2>
          <ul className="mt-1 divide-y divide-slate-200 dark:divide-slate-800">
            {g.rows.map((r) => {
              const label = `${exerciseName(g.exerciseId)} set ${r.set_number}${r.side === 'both' ? '' : ` ${r.side}`}`
              return (
                <li key={r.id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">Set {r.set_number}</span>
                    {r.side !== 'both' && <span className="block capitalize text-slate-600 dark:text-slate-300">{r.side}</span>}
                  </span>
                  {r.has.reps && <Num label={`${label} reps`} unit="reps" kind="reps" value={r.reps} onChange={(reps) => change(r.id, { reps })} />}
                  {r.has.seconds && <Num label={`${label} seconds`} unit="sec" kind="seconds" value={r.seconds} onChange={(seconds) => change(r.id, { seconds })} />}
                  {r.has.weight && <Num label={`${label} pounds`} unit="lb" kind="weight" value={r.weight} onChange={(weight) => change(r.id, { weight })} />}
                  <Button variant="ghost" className="!px-3" aria-label={`Remove ${label}`} onClick={() => setRows((rs) => removeRow(rs, r.id))}>
                    ✕
                  </Button>
                </li>
              )
            })}
          </ul>
          <Button variant="secondary" block className="mt-1" onClick={() => setRows((rs) => addSetRows(rs, g.exerciseId, () => crypto.randomUUID()))}>
            ＋ Add a set
          </Button>
        </Card>
      ))}

      <Card className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <input className={inputClass} type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Minutes">
            <input className={inputClass} inputMode="numeric" aria-invalid={!minutesOk} value={minutes} onChange={(e) => setMinutes(e.target.value.trim())} />
          </Field>
          <Field label="Effort (RPE)">
            <select className={inputClass} value={rpe ?? ''} onChange={(e) => setRpe(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Not set</option>
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </Field>
          <Field label="How you felt">
            <select className={inputClass} value={feel ?? ''} onChange={(e) => setFeel(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Not set</option>
              {FEELS.map((f, i) => (
                <option key={f} value={i + 1}>
                  {f}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Notes">
          <textarea className={`${inputClass} py-2`} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </Card>

      {error && <ErrorBox error={error} title="Couldn't save that" />}
      {!valid && (
        <p role="status" className="font-semibold text-red-700 dark:text-red-300">
          {rowsValid(rows) ? 'Check the date and minutes.' : 'Fill in the outlined numbers, or remove those sets.'}
        </p>
      )}
      <Button size="xl" block disabled={busy || !valid} onClick={() => void save()}>
        {busy ? 'Please wait…' : 'Save changes'}
      </Button>
      <Button variant="ghost" block disabled={busy} onClick={() => navigate(`/progress?tab=workout&session=${session.id}`, { replace: true })}>
        Cancel
      </Button>
      <Button variant="danger" block disabled={busy} onClick={remove}>
        Delete this workout
      </Button>
    </div>
  )
}

function Num({ label, unit, kind, value, onChange }: { label: string; unit: string; kind: 'reps' | 'weight' | 'seconds'; value: string; onChange: (v: string) => void }) {
  const ok = isValid(value, kind)
  return (
    <label className="flex items-center gap-1">
      <input
        aria-label={label}
        aria-invalid={!ok}
        inputMode={kind === 'weight' ? 'decimal' : 'numeric'}
        className={`tabular min-h-11 w-14 rounded-xl border-2 bg-white text-center text-lg font-bold outline-none focus:border-brand-500 dark:bg-slate-900 ${ok ? 'border-slate-300 dark:border-slate-700' : 'border-red-600 dark:border-red-400'}`}
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(e.target.value.trim())}
      />
      <span className="text-sm text-slate-600 dark:text-slate-300">{unit}</span>
    </label>
  )
}

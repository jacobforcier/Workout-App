import { useMemo } from 'react'
import { Link } from 'react-router'
import { Card, ErrorBox, inputClass } from '../../components/ui'
import { workoutName } from '../../content'
import { useAsync } from '../../hooks/useAsync'
import { autoRead, compareSession, previousSession, workoutHeadline, type ComparisonRow, type ExerciseSets } from '../../lib/analysis'
import { listSessionAnalysis } from '../../lib/api'
import { formatDate } from '../../lib/dates'
import type { Athlete, SessionWithLogs } from '../../lib/types'
import { useApp } from '../../state/AppContext'
import HeartRatePanel from './HeartRatePanel'
import { Heading, muted, Panel, ReadCard } from './parts'

interface Props {
  athlete: Athlete
  /** Oldest first. */
  sessions: SessionWithLogs[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export default function WorkoutTab({ athlete, sessions, selectedId, onSelect }: Props) {
  const current = sessions.find((s) => s.id === selectedId) ?? sessions.at(-1)
  if (!current) {
    return (
      <Card>
        <p>No workouts yet. Finish one and it will show up here.</p>
      </Card>
    )
  }
  return (
    <>
      <label>
        <span className="sr-only">Choose a workout</span>
        <select className={inputClass} value={current.id} onChange={(e) => onSelect(e.target.value)}>
          {[...sessions].reverse().map((s) => (
            <option key={s.id} value={s.id}>
              {formatDate(s.performed_on, { weekday: 'short', month: 'short', day: 'numeric' })} · {workoutName(s.workout_id)}
            </option>
          ))}
        </select>
      </label>
      <Analyzer key={current.id} athlete={athlete} sessions={sessions} current={current} />
    </>
  )
}

function Analyzer({ athlete, sessions, current }: { athlete: Athlete; sessions: SessionWithLogs[]; current: SessionWithLogs }) {
  const { session: login, kidMode } = useApp()
  // Heart rate is private: someone with their own login is the only one who sees it.
  const mine = athlete.user_id === null || athlete.user_id === login?.user.id
  const { previous, rows, headline } = useMemo(() => {
    const previous = previousSession(sessions, current)
    const rows = compareSession(sessions, current, previous)
    return { previous, rows, headline: workoutHeadline(current, previous, rows) }
  }, [sessions, current])

  const analysisQ = useAsync(
    () => (mine ? listSessionAnalysis([current.id, ...(previous ? [previous.id] : [])]) : Promise.resolve([])),
    [current.id, previous?.id, mine],
  )
  const now = analysisQ.data?.find((a) => a.session_id === current.id)
  const before = analysisQ.data?.find((a) => a.session_id === previous?.id)

  const stats = [
    current.duration_sec ? { v: Math.round(current.duration_sec / 60), l: 'minutes' } : null,
    now?.hr_avg ? { v: now.hr_avg, l: 'avg bpm' } : null,
    now?.hr_peak ? { v: now.hr_peak, l: 'peak bpm' } : null,
    current.rpe !== null ? { v: current.rpe, l: 'effort of 10' } : null,
  ].filter((s) => s !== null)
  const read = now?.coach_read ? now.coach_read.split(/\n+/) : autoRead(current, previous, rows, { now: now?.hr_avg ?? null, before: before?.hr_avg ?? null })

  return (
    <>
      <Heading
        over={`${workoutName(current.workout_id)}, ${formatDate(current.performed_on, { weekday: 'long', month: 'short', day: 'numeric' })}`}
        headline={headline}
      />
      {stats.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {stats.map((s) => (
            <div key={s.l}>
              <div className="font-display tabular text-3xl font-semibold">{s.v}</div>
              <div className={`text-sm ${muted}`}>{s.l}</div>
            </div>
          ))}
        </div>
      )}

      {read.length > 0 && !analysisQ.loading && (
        <ReadCard title={now?.coach_read ? 'Coach’s read' : 'The read'}>
          {read.map((p) => (
            <p key={p} className="leading-relaxed">
              {p}
            </p>
          ))}
        </ReadCard>
      )}

      {analysisQ.error && <ErrorBox error={analysisQ.error} onRetry={analysisQ.reload} title="Couldn't load heart rate" />}
      {mine && !kidMode && analysisQ.data && (
        <HeartRatePanel athlete={athlete} session={current} previous={previous} now={now} before={before} onSaved={analysisQ.reload} />
      )}

      {rows.length > 0 && current.workout_id !== 'recovery' && (
        <Panel title={previous ? `Sets vs. ${formatDate(previous.performed_on)}` : 'Sets'}>
          <SetsTable rows={rows} current={current} previous={previous} />
        </Panel>
      )}
      {!kidMode && (
        <Link
          to={`/progress/edit/${current.id}`}
          className="flex min-h-12 items-center justify-center rounded-2xl bg-slate-100 font-semibold text-slate-950 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-50 dark:hover:bg-slate-700"
        >
          Edit or delete this workout
        </Link>
      )}
    </>
  )
}

function SetsTable({ rows, current, previous }: { rows: ComparisonRow[]; current: SessionWithLogs; previous: SessionWithLogs | null }) {
  return (
    <table className="tabular w-full text-left">
      <thead className={`text-sm ${muted}`}>
        <tr>
          <th className="w-[46%] pb-1 font-normal">Lift</th>
          <th className="pb-1 font-normal">{formatDate(current.performed_on)}</th>
          {previous && <th className="pb-1 font-normal">{formatDate(previous.performed_on)}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="border-t border-slate-200 align-top dark:border-slate-800">
            <th scope="row" className="py-2.5 pr-2 font-medium">
              {r.name}
            </th>
            <td className={`py-2.5 pr-2 ${r.change === 'up' ? 'font-bold text-brand-700 dark:text-[#ff9a6b]' : ''}`}>
              <Sets e={r.now} />
              {r.change === 'up' && <span className="sr-only"> (up)</span>}
            </td>
            {previous && <td className={`py-2.5 ${muted}`}>{r.before ? <Sets e={r.before} /> : 'Not done'}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Sets({ e }: { e: ExerciseSets }) {
  const weights = [...new Set(e.sets.map((s) => s.weight))]
  const values = e.sets.map((s) => s.value).join(' ')
  return (
    <>
      {values}
      {e.unit === 'sec' && <span className={`block text-sm font-normal ${muted}`}>seconds</span>}
      {weights.some((w) => w > 0) && <span className={`block text-sm font-normal ${muted}`}>{weights.join(', ')} lb</span>}
    </>
  )
}

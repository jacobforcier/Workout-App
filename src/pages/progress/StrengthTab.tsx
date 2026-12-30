import { useMemo, useState } from 'react'
import { Card, inputClass } from '../../components/ui'
import type { Muscle } from '../../content'
import { lifts, MUSCLES, setsByMuscle, strengthSummary, type Lift } from '../../lib/analysis'
import { formatDate, today } from '../../lib/dates'
import type { Athlete, SessionWithLogs } from '../../lib/types'
import { Heading, muted, Panel, ReadCard } from './parts'

const MAX_BARS = 14

export default function StrengthTab({ athlete, sessions }: { athlete: Athlete; sessions: SessionWithLogs[] }) {
  const todayDate = today()
  const { all, summary, muscles } = useMemo(() => {
    const all = lifts(sessions, athlete.available_bells_lb)
    return { all, summary: strengthSummary(all, todayDate), muscles: setsByMuscle(sessions, todayDate) }
  }, [sessions, athlete.available_bells_lb, todayDate])
  const [picked, setPicked] = useState<string | null>(null)
  const lift = all.find((l) => l.id === (picked ?? summary.liftId)) ?? all[0]

  if (!lift) {
    return (
      <Card>
        <p>No lifts yet. Finish a workout and your strength trends will show up here.</p>
      </Card>
    )
  }
  const total = Object.values(muscles).reduce((a, b) => a + b, 0)
  const chin = athlete.has_pullup_bar ? chinUpNote(all) : null

  return (
    <>
      <Heading over={`${athlete.name}, last 8 weeks`} headline={summary} />

      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-transparent dark:bg-slate-900">
        <label>
          <span className="sr-only">Choose a lift</span>
          <select className={inputClass} value={lift.id} onChange={(e) => setPicked(e.target.value)}>
            {all.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <LiftChart lift={lift} />
      </section>

      {total > 0 && (
        <Panel title="Sets by muscle" side={<span className={`text-sm ${muted}`}>Last 28 days</span>}>
          <MuscleMap sets={muscles} />
          <p className={`text-sm ${muted}`}>
            Legs get {muscles.quads + muscles.glutes_hams} of {total} sets. Each lift counts once, for its main muscle. Warm-ups aren’t counted.
          </p>
        </Panel>
      )}

      {chin && (
        <ReadCard title="Pull-ups and chin-ups">
          <p className="leading-relaxed">{chin}</p>
        </ReadCard>
      )}

      <ThenNow all={all} />
    </>
  )
}

function LiftChart({ lift }: { lift: Lift }) {
  const pts = lift.points.slice(-MAX_BARS)
  const last = pts.at(-1)!
  const unit = lift.unit === 'sec' ? 's' : ''
  const max = Math.max(...pts.map((p) => p.value), lift.goal ?? 0, 1)
  const lighter = pts.some((p) => p.weight !== last.weight)
  const met = lift.goal !== null && last.value >= lift.goal
  const note =
    lift.goal !== null
      ? met
        ? `Rep goal met. Your next bell is ${lift.nextBell} lb; good form comes first.`
        : `Goal is ${lift.goal} per set, then ${lift.nextBell} lb.`
      : last.weight > 0
        ? 'This is your heaviest bell. Add reps or slow the lowering.'
        : null
  const H = 120
  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="font-display tabular text-5xl leading-none font-semibold">
            {last.sets} × {last.value}
            {unit && <span className="text-2xl"> {unit}</span>}
          </div>
          <div className={`mt-1.5 text-sm ${muted}`}>{last.weight > 0 ? `${last.weight} lb` : 'Bodyweight'}, {formatDate(last.date)}</div>
        </div>
        {note && <p className={`max-w-44 text-right text-sm ${muted}`}>{note}</p>}
      </div>
      <div className="relative flex items-end gap-1 pt-6" style={{ height: H + 24 }} role="img" aria-label={`${lift.name} per set by session: ${pts.map((p) => `${formatDate(p.date)} ${p.value}${unit}${p.weight ? ` at ${p.weight} lb` : ''}`).join(', ')}`}>
        {lift.goal !== null && (
          <div className="absolute inset-x-0 border-t-2 border-dashed border-slate-950 dark:border-chalk" style={{ bottom: (lift.goal / max) * H }}>
            {!met && <span className="absolute bottom-0.5 left-0 text-xs font-semibold">Goal {lift.goal}</span>}
          </div>
        )}
        {pts.map((p, i) => (
          <div
            key={i}
            className="tabular flex flex-1 items-end justify-center rounded-md pb-1 text-xs font-bold text-slate-950"
            style={{ height: Math.max(18, (p.value / max) * H), background: p.weight === last.weight ? 'var(--chart-bar)' : 'var(--chart-bar-other)' }}
          >
            {Math.round(p.value)}
          </div>
        ))}
      </div>
      <div className={`flex justify-between text-sm ${muted}`}>
        <span>{formatDate(pts[0].date)}</span>
        <span>{lift.unit === 'sec' ? 'Seconds' : 'Reps'} per set</span>
        <span>{formatDate(last.date)}</span>
      </div>
      {lighter && (
        <div className={`flex gap-5 text-sm ${muted}`}>
          <span className="flex items-center gap-2">
            <span className="size-3 rounded" style={{ background: 'var(--chart-bar)' }} />
            {last.weight} lb
          </span>
          <span className="flex items-center gap-2">
            <span className="size-3 rounded" style={{ background: 'var(--chart-bar-other)' }} />
            {[...new Set(pts.filter((p) => p.weight !== last.weight).map((p) => p.weight))].join(', ')} lb
          </span>
        </div>
      )}
    </>
  )
}

function MuscleMap({ sets }: { sets: Record<Muscle, number> }) {
  const top = Math.max(...Object.values(sets), 1)
  const fill = (m: Muscle) => (sets[m] === 0 ? 'var(--muscle-1)' : `var(--muscle-${2 + Math.min(3, Math.floor((sets[m] / top) * 3.999))})`)
  const R = (p: { x: number; y: number; w: number; h: number; r?: number }) => <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={p.r ?? 6} />
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 150 190" width={150} height={190} className="shrink-0" role="img" aria-label="Front and back body map, stronger color for more sets">
        <g fill="var(--muscle-1)">
          <circle cx={36} cy={13} r={9} />
          <circle cx={114} cy={13} r={9} />
          {[9, 54, 87, 132].map((x) => <R key={x} x={x} y={52} w={9} h={46} r={4.5} />)}
          {[23, 38, 101, 116].map((x) => <R key={x} x={x} y={142} w={11} h={40} r={5} />)}
        </g>
        <g fill={fill('shoulders')}>{[9, 50, 87, 128].map((x) => <R key={x} x={x} y={28} w={13} h={21} />)}</g>
        <g fill={fill('chest')}>{[24, 37].map((x) => <R key={x} x={x} y={28} w={11} h={22} r={4} />)}</g>
        <g fill={fill('core')}><R x={26} y={53} w={20} h={33} r={5} /></g>
        <g fill={fill('quads')}>{[22, 37].map((x) => <R key={x} x={x} y={90} w={13} h={48} />)}</g>
        <g fill={fill('glutes_hams')}>
          {[100, 115].map((x) => <R key={x} x={x} y={80} w={13} h={18} />)}
          {[100, 115].map((x) => <R key={x} x={x} y={101} w={13} h={37} />)}
        </g>
        <path d="M102 28h24v26l-5 23h-14l-5-23z" fill={fill('back')} />
      </svg>
      <ul className="flex flex-1 flex-col gap-2 text-sm">
        {MUSCLES.map((m) => (
          <li key={m.id} className="flex items-center gap-2">
            <span className="size-3 rounded" style={{ background: fill(m.id) }} />
            <span className="flex-1">{m.label}</span>
            <strong className="tabular">{sets[m.id]}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

function chinUpNote(all: Lift[]): string | null {
  const change = (id: string, label: string, unit: string) => {
    const p = all.find((l) => l.id === id)?.points
    if (!p?.length) return null
    const [a, b] = [Math.round(p[0].value), Math.round(p.at(-1)!.value)]
    return a === b ? `${label} are at ${b}${unit} per set.` : `${label} went from ${a}${unit} per set to ${b}${unit}.`
  }
  const pulls = [
    change('pull_up', 'Pull-ups', ''),
    change('chin_up', 'Chin-ups', ''),
    change('pull_up_negative', 'Pull-up negatives', ''),
    change('chin_up_negative', 'Chin-up negatives', ''),
  ].filter(Boolean)
  if (pulls.length === 0) return null
  return [...pulls, change('dead_hang', 'Hangs', ' seconds')].filter(Boolean).join(' ')
}

function ThenNow({ all }: { all: Lift[] }) {
  const rows = all.filter((l) => l.points.length >= 2).slice(0, 6)
  if (rows.length === 0) return null
  const cell = (l: Lift, i: number) => {
    const p = l.points.at(i)!
    const v = `${p.value}${l.unit === 'sec' ? ' s' : ''}`
    return p.weight > 0 ? `${p.weight} lb × ${v}` : v
  }
  return (
    <Panel title="Then and now">
      <table className="tabular w-full text-left">
        <thead className={`text-sm ${muted}`}>
          <tr>
            <th className="w-[40%] pb-1 font-normal">Per set</th>
            <th className="pb-1 font-normal">First logged</th>
            <th className="pb-1 font-normal">Latest</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id} className="border-t border-slate-200 dark:border-slate-800">
              <th scope="row" className="py-2.5 pr-2 font-medium">
                {l.name}
              </th>
              <td className={`py-2.5 pr-2 ${muted}`}>{cell(l, 0)}</td>
              <td className="py-2.5 font-semibold">{cell(l, -1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  )
}

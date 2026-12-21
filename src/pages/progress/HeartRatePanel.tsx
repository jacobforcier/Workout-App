import { useRef, useState, type FormEvent } from 'react'
import { Button, ErrorBox, inputClass } from '../../components/ui'
import { saveHeartRate, setHrZones } from '../../lib/api'
import { formatDate } from '../../lib/dates'
import { parseTcx, timeInZones, validZones } from '../../lib/heartRate'
import type { Athlete, SessionAnalysis, SessionWithLogs } from '../../lib/types'
import { muted, Panel } from './parts'

const W = 330
const H = 180
type Samples = [number, number][]

interface Props {
  athlete: Athlete
  session: SessionWithLogs
  previous: SessionWithLogs | null
  now: SessionAnalysis | undefined
  before: SessionAnalysis | undefined
  onSaved: () => void
}

export default function HeartRatePanel({ athlete, session, previous, now, before, onSaved }: Props) {
  const [compare, setCompare] = useState(true)
  // Saved zones show right away; the profile itself refreshes on the next load.
  const [zones, setZones] = useState(athlete.hr_zones)
  const samples = now?.hr_samples
  const old = before?.hr_samples

  if (!samples?.length) {
    return (
      <Panel title="Heart rate">
        <p className={muted}>Add the .tcx file from Fitbit, Google Health or Garmin to see your heart rate for this workout.</p>
        <Upload athlete={athlete} session={session} onSaved={onSaved} label="Add heart rate file" />
      </Panel>
    )
  }

  return (
    <>
      <Panel
        title="Heart rate"
        side={
          old?.length ? (
            <Button variant="secondary" className="text-sm" aria-pressed={compare} onClick={() => setCompare(!compare)}>
              {compare ? 'Hide last time' : 'Compare last time'}
            </Button>
          ) : undefined
        }
      >
        <Chart samples={samples} old={compare ? (old ?? null) : null} zones={zones} />
        <div className={`flex flex-wrap gap-x-5 gap-y-1 text-sm ${muted}`}>
          <span className="flex items-center gap-2">
            <span className="h-[3px] w-5 rounded" style={{ background: 'var(--chart-accent)' }} />
            {formatDate(session.performed_on)}, avg {now?.hr_avg}
          </span>
          {compare && old?.length && previous && (
            <span className="flex items-center gap-2">
              <span className="w-5 border-t-2 border-dashed" style={{ borderColor: 'var(--chart-compare)' }} />
              {formatDate(previous.performed_on)}, avg {before?.hr_avg}
            </span>
          )}
        </div>
        <Upload athlete={athlete} session={session} onSaved={onSaved} label="Replace file" quiet />
      </Panel>
      <Zones athlete={athlete} samples={samples} zones={zones} onSaved={setZones} />
    </>
  )
}

function Chart({ samples, old, zones }: { samples: Samples; old: Samples | null; zones: number[] | null }) {
  const all = [...samples, ...(old ?? [])]
  const maxT = Math.max(...all.map(([t]) => t), 60)
  const lo = Math.min(...all.map(([, b]) => b)) - 5
  const hi = Math.max(...all.map(([, b]) => b)) + 8
  const x = (t: number) => (t / maxT) * W
  const y = (b: number) => H - ((b - lo) / (hi - lo)) * H
  const line = (s: Samples) => s.map(([t, b]) => `${x(t).toFixed(1)},${y(b).toFixed(1)}`).join(' ')
  const minutes = maxT / 60
  const step = [5, 10, 15, 20, 30].find((s) => minutes / s <= 5) ?? 60
  const ticks = Array.from({ length: Math.floor(minutes / step) + 1 }, (_, i) => i * step)
  const peak = Math.max(...samples.map(([, b]) => b))

  return (
    <svg viewBox={`-2 -2 ${W + 4} ${H + 24}`} className="block w-full" role="img" aria-label={`Heart rate over ${Math.round(minutes)} minutes, up to about ${peak} bpm`}>
      {zones?.map((z, i) => {
        const top = Math.min(zones[i + 1] ?? hi, hi)
        if (z >= hi || top <= lo) return null
        return (
          <g key={z}>
            <rect x={0} width={W} y={y(top)} height={y(Math.max(z, lo)) - y(top)} fill="var(--chart-accent)" fillOpacity={0.06 + i * 0.06} />
            {y(Math.max(z, lo)) - y(top) > 12 && (
              <text x={W - 4} y={(y(top) + y(Math.max(z, lo))) / 2 + 4} textAnchor="end" fontSize={11} fill="var(--chart-text)">
                Z{i + 2}
              </text>
            )}
          </g>
        )
      })}
      {old && <polyline points={line(old)} fill="none" stroke="var(--chart-compare)" strokeWidth={1.5} strokeDasharray="3 3" strokeLinejoin="round" />}
      <polyline points={line(samples)} fill="none" stroke="var(--chart-accent)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      {ticks.map((m) => (
        <text key={m} x={x(m * 60)} y={H + 18} textAnchor={m === 0 ? 'start' : x(m * 60) > W - 20 ? 'end' : 'middle'} fontSize={12} fill="var(--chart-text)">
          {m === 0 ? '0 min' : m}
        </text>
      ))}
    </svg>
  )
}

function Upload({ athlete, session, onSaved, label, quiet }: { athlete: Athlete; session: SessionWithLogs; onSaved: () => void; label: string; quiet?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const pick = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const hr = parseTcx(await file.text())
      if (hr.date !== session.performed_on) {
        throw new Error(`That file is from ${formatDate(hr.date)}, but this workout is from ${formatDate(session.performed_on)}. Pick the matching workout above, then add it.`)
      }
      await saveHeartRate({ session_id: session.id, athlete_id: athlete.id, hr_samples: hr.samples, hr_avg: hr.avg, hr_peak: hr.peak, calories: hr.calories })
      onSaved()
    } catch (e) {
      setError(e as Error)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <>
      {/* No `accept`: iPhones grey out .tcx files when it is set. */}
      <input ref={input} type="file" className="hidden" aria-label={label} onChange={(e) => void pick(e.target.files?.[0])} />
      <Button variant={quiet ? 'ghost' : 'primary'} className={quiet ? 'self-start text-sm' : ''} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Reading…' : label}
      </Button>
      {error && <ErrorBox error={error} title="Couldn't add that file" />}
    </>
  )
}

const ZONE_FILL = ['var(--muscle-1)', 'var(--muscle-2)', 'var(--muscle-3)', 'var(--muscle-4)', 'var(--muscle-5)']

function Zones({ athlete, samples, zones, onSaved }: { athlete: Athlete; samples: Samples; zones: number[] | null; onSaved: (z: number[]) => void }) {
  const [editing, setEditing] = useState(false)
  if (!zones || editing) {
    return (
      <Panel title="Time in zones">
        <ZoneForm
          athlete={athlete}
          initial={zones}
          onSaved={(z) => {
            onSaved(z)
            setEditing(false)
          }}
        />
      </Panel>
    )
  }
  const secs = timeInZones(samples, zones)
  const rows = secs.map((s, i) => ({ s, i })).filter((r) => r.s >= 30)
  const range = (i: number) => (i === 0 ? `under ${zones[0]}` : i === 4 ? `${zones[3]} and up` : `${zones[i - 1]}–${zones[i] - 1}`)
  return (
    <Panel
      title="Time in zones"
      side={
        <Button variant="ghost" className="text-sm" onClick={() => setEditing(true)}>
          Edit zones
        </Button>
      }
    >
      <div className="flex h-4 gap-[3px]" aria-hidden>
        {rows.map((r) => (
          <div key={r.i} className="rounded" style={{ flexGrow: r.s, minWidth: 4, background: ZONE_FILL[r.i] }} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-x-2 gap-y-3 text-sm">
        {rows.map((r) => (
          <div key={r.i}>
            <strong className="tabular block text-lg font-semibold">{Math.max(1, Math.round(r.s / 60))} min</strong>
            <span className={muted}>
              Z{r.i + 1}, {range(r.i)}
            </span>
          </div>
        ))}
      </div>
    </Panel>
  )
}

function ZoneForm({ athlete, initial, onSaved }: { athlete: Athlete; initial: number[] | null; onSaved: (z: number[]) => void }) {
  const [vals, setVals] = useState<string[]>(initial?.map(String) ?? ['', '', '', ''])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const zones = vals.map(Number)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await setHrZones(athlete.id, zones)
      onSaved(zones)
    } catch (err) {
      setError(err as Error)
      setBusy(false)
    }
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)}>
      <p className={muted}>Enter where each of your zones starts, in bpm. Your watch app lists them.</p>
      <div className="grid grid-cols-4 gap-2">
        {vals.map((v, i) => (
          <label key={i} className="text-sm font-semibold">
            Zone {i + 2}
            <input
              className={`${inputClass} tabular`}
              inputMode="numeric"
              maxLength={3}
              value={v}
              onChange={(e) => setVals(vals.map((x, j) => (j === i ? e.target.value.replace(/\D/g, '') : x)))}
            />
          </label>
        ))}
      </div>
      {vals.every((v) => v.length >= 2) && !validZones(zones) && <p className={`text-sm ${muted}`}>Each zone should start higher than the one before it.</p>}
      {error && <ErrorBox error={error} title="Couldn't save" />}
      <Button type="submit" disabled={busy || !validZones(zones)}>
        {busy ? 'Saving…' : 'Save zones'}
      </Button>
    </form>
  )
}

/** Heart-rate files (.tcx from Fitbit, Google Health, Garmin) and time in zones. */
import { toISODate, type ISODate } from './dates'

export interface HeartRate {
  /** Local calendar day the workout started. */
  date: ISODate
  startedAt: number
  /** [seconds from start, bpm], averaged into short buckets. */
  samples: [number, number][]
  avg: number
  peak: number
  calories: number | null
}

const BUCKET_SEC = 15
/** Gaps longer than this are pauses, not training. */
const MAX_GAP_SEC = 60

/** Reads the trackpoints and ignores the file's own totals, which are sometimes wrong. Throws with a message fit to show. */
export function parseTcx(xml: string): HeartRate {
  const points: { t: number; bpm: number }[] = []
  for (const [, block] of xml.matchAll(/<(?:\w+:)?Trackpoint\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Trackpoint>/g)) {
    const t = Date.parse(/<(?:\w+:)?Time>\s*([^<]+?)\s*</.exec(block)?.[1] ?? '')
    const bpm = Number(/<(?:\w+:)?HeartRateBpm\b[^>]*>\s*<(?:\w+:)?Value>\s*([\d.]+)/.exec(block)?.[1])
    if (Number.isFinite(t) && bpm >= 30 && bpm <= 250) points.push({ t, bpm })
  }
  if (points.length < 2) throw new Error("That file has no heart rate in it. Export the workout as a .tcx file and try again.")
  points.sort((a, b) => a.t - b.t)

  const start = points[0].t
  const buckets = new Map<number, number[]>()
  let weighted = 0
  let total = 0
  points.forEach((p, i) => {
    const k = Math.floor((p.t - start) / 1000 / BUCKET_SEC)
    buckets.set(k, [...(buckets.get(k) ?? []), p.bpm])
    const next = points[i + 1]
    if (next) {
      const dt = Math.min((next.t - p.t) / 1000, MAX_GAP_SEC)
      weighted += p.bpm * dt
      total += dt
    }
  })
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
  const calories = [...xml.matchAll(/<(?:\w+:)?Calories>\s*(\d+)/g)].reduce((n, m) => n + Number(m[1]), 0)
  return {
    date: toISODate(new Date(start)),
    startedAt: start,
    samples: [...buckets].map(([k, v]) => [k * BUCKET_SEC, Math.round(mean(v))]),
    avg: Math.round(total > 0 ? weighted / total : mean(points.map((p) => p.bpm))),
    peak: Math.round(Math.max(...points.map((p) => p.bpm))),
    calories: calories || null,
  }
}

/** Seconds in zones 1–5, given the lowest bpm of zones 2–5. */
export function timeInZones(samples: [number, number][], zones: number[]): number[] {
  const out = [0, 0, 0, 0, 0]
  samples.forEach(([t, bpm], i) => {
    const next = samples[i + 1]?.[0]
    const prev = samples[i - 1]?.[0]
    const dt = Math.min(next !== undefined ? next - t : prev !== undefined ? t - prev : 0, MAX_GAP_SEC)
    out[zones.filter((z) => bpm >= z).length] += dt
  })
  return out
}

export function validZones(z: number[]): boolean {
  return z.length === 4 && z.every((v, i) => Number.isInteger(v) && v >= 60 && v <= 230 && (i === 0 || v > z[i - 1]))
}

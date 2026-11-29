/**
 * Family leaderboard scoring. Everyone is scored against their own past, so a
 * 20 lb bell and a 53 lb bell compete fairly. Points are capped at planned
 * work: extra sets, extra sessions, and grinding out reps past 12 earn nothing.
 */
import challengesJson from '../content/challenges.json'
import { exerciseName, isWarmupOnly } from '../content'
import { addDays, daysBetween, startOfWeek, type ISODate } from './dates'
import { personalRecords, type LogLike } from './records'
import { weekStatus } from './schedule'
import { STREAK_MILESTONES } from './streak'
import type { RotationProfile } from './rotation'
import { RECOVERY_ID } from './schedule'

// --- Data shapes (as returned by public.league_board()) ---------------------

export interface BoardAthlete extends RotationProfile {
  id: string
  name: string
  household_id: string
  household_name?: string
  first_session: ISODate | null
  share_body_trend?: boolean
}

export interface BoardSession {
  id: string
  athlete_id: string
  workout_id: string
  performed_on: ISODate
  completed: boolean
}

export interface BoardSet extends LogLike {
  session_id: string
}

export interface ChallengeEntry {
  athlete_id: string
  week_start: ISODate
  challenge_id: string
  value: number
  created_at: string
}

export interface BodyTrend {
  weight_lb: number | null
  waist_in: number | null
  body_fat_pct: number | null
  days: number | null
  readings: number
}

export interface BoardData {
  league: { id: string; name: string; join_code: string }
  athletes: BoardAthlete[]
  sessions: BoardSession[]
  sets: BoardSet[]
  challenges: ChallengeEntry[]
  body: { athlete_id: string; trend: BodyTrend | null }[]
}

export interface Challenge {
  id: string
  name: string
  unit: 'reps' | 'seconds'
  goal: string
  how: string
  safety: string
  cap?: number
}

export const challenges = challengesJson as Challenge[]

// --- Points -----------------------------------------------------------------

export const POINTS = {
  /** For doing every planned session; scaled by the share done, so 3-day and 6-day plans score alike. */
  consistency: 50,
  /** Every planned session in a Mon–Sun week done. */
  perfectWeek: 20,
  /** Each personal record (one per exercise per session at most). */
  pr: 5,
  /** PRs that score per week, so a plan with more exercises doesn't win by volume. */
  prCap: 3,
  /** Logging the weekly challenge. */
  challenge: 10,
  /** Beating your own previous best on that challenge. */
  challengeBest: 5,
}

/** Reps above this don't raise the strength score, so there's no reason to grind. */
export const REP_CAP = 12

// --- Helpers ----------------------------------------------------------------

/** Estimated strength for one set (Epley), reps capped. Null for unloaded or empty sets. */
export function setStrength(l: Pick<LogLike, 'reps' | 'weight_lb'>): number | null {
  const w = Number(l.weight_lb ?? 0)
  const r = Math.min(l.reps ?? 0, REP_CAP)
  if (w <= 0 || r <= 0) return null
  return w * (1 + r / 30)
}

/** The challenge for the week starting on `weekStart` (a Monday). Same for everyone. */
export function challengeForWeek(weekStart: ISODate): Challenge {
  const n = Math.floor(daysBetween('2026-01-05', weekStart) / 7) // 2026-01-05 is a Monday
  const i = ((n % challenges.length) + challenges.length) % challenges.length
  return challenges[i]
}

function capValue(c: Challenge | undefined, v: number): number {
  return c?.cap ? Math.min(v, c.cap) : v
}

export interface Index {
  sessionsBy: Map<string, BoardSession[]>
  setsBy: Map<string, BoardSet[]>
}

export function indexBoard(data: Pick<BoardData, 'sessions' | 'sets'>): Index {
  const sessionsBy = new Map<string, BoardSession[]>()
  for (const s of [...data.sessions].sort((a, b) => a.performed_on.localeCompare(b.performed_on))) {
    sessionsBy.set(s.athlete_id, [...(sessionsBy.get(s.athlete_id) ?? []), s])
  }
  const setsBy = new Map<string, BoardSet[]>()
  for (const l of data.sets) setsBy.set(l.session_id, [...(setsBy.get(l.session_id) ?? []), l])
  return { sessionsBy, setsBy }
}

/** Working sets only: exercises that are warm-up-only in that workout are dropped. */
function workingSets(s: BoardSession, idx: Index): BoardSet[] {
  return (idx.setsBy.get(s.id) ?? []).filter((l) => !isWarmupOnly(s.workout_id, l.exercise_id))
}

// --- Streaks ------------------------------------------------------------------

/** Harder (non-recovery) sessions planned and done in one Mon–Sun week. A session counts once per day. */
function hardWeek(a: BoardAthlete, sessions: BoardSession[], weekStart: ISODate): { planned: number; done: number } {
  const first = a.first_session ?? sessions[0]?.performed_on ?? null
  const status = weekStatus(weekStart, a, sessions, first)
  const end = addDays(weekStart, 6)
  const days = new Set(sessions.filter((s) => s.workout_id !== RECOVERY_ID && s.performed_on >= weekStart && s.performed_on <= end).map((s) => s.performed_on))
  return { planned: status.goal, done: Math.min(status.goal, days.size) }
}

/**
 * Board streak: planned harder sessions in a row. Every full week that hit its
 * plan adds its sessions; the first week that fell short ends the streak. The
 * week in progress adds what's done so far and can't break it. Moving a
 * session to another day, rest days, and unlogged recovery walks never break it.
 */
export function boardStreak(a: BoardAthlete, sessions: BoardSession[], day: ISODate): { current: number; best: number } {
  const mine = sessions.filter((s) => s.performed_on <= day)
  const first = a.first_session ?? mine[0]?.performed_on ?? null
  if (!first || mine.length === 0) return { current: 0, best: 0 }
  const thisWeek = startOfWeek(day)
  // Oldest to newest, so runs can be measured.
  const weeks: { planned: number; done: number; partial: boolean }[] = []
  for (let w = startOfWeek(first); w <= thisWeek; w = addDays(w, 7)) weeks.push({ ...hardWeek(a, mine, w), partial: w === thisWeek })
  let run = 0
  let best = 0
  for (const wk of weeks) {
    if (wk.partial || wk.done >= wk.planned) run += wk.done
    else run = 0
    best = Math.max(best, run)
  }
  return { current: run, best }
}

// --- Weekly scores ----------------------------------------------------------

export interface WeekScore {
  athleteId: string
  /** Planned harder sessions this week (recovery walks aren't scored). */
  planned: number
  /** Planned harder sessions done. Extras don't count. */
  done: number
  /** done / planned, 0–1. */
  consistency: number
  /** Average change in best-set strength vs the 4 weeks before, e.g. 0.05 = +5%. Null with nothing to compare. */
  gain: number | null
  gainExercises: number
  prs: string[]
  streak: number
  challengeValue: number | null
  /** Challenge result as a share of the previous best (1 = matched). Null = first attempt or not done. */
  challengeRatio: number | null
  challengeFirst: boolean
  points: number
}

/** PR messages for one session, against everything that athlete did before it. */
function sessionPRs(s: BoardSession, earlier: BoardSession[], idx: Index): string[] {
  const now = workingSets(s, idx)
  if (now.length === 0) return []
  const history = earlier.map((e) => ({ performed_on: e.performed_on, rpe: null, set_logs: workingSets(e, idx) }))
  return personalRecords(now, history, exerciseName).map((p) => p.message)
}

function bestStrengthByExercise(sessions: BoardSession[], idx: Index): Map<string, number> {
  const out = new Map<string, number>()
  for (const s of sessions) {
    for (const l of workingSets(s, idx)) {
      const v = setStrength(l)
      if (v !== null && v > (out.get(l.exercise_id) ?? 0)) out.set(l.exercise_id, v)
    }
  }
  return out
}

/** Best challenge value per (athlete, week, challenge). */
function bestEntry(entries: ChallengeEntry[], athleteId: string, weekStart: ISODate, challengeId: string): number | null {
  const c = challenges.find((x) => x.id === challengeId)
  const vals = entries
    .filter((e) => e.athlete_id === athleteId && e.week_start === weekStart && e.challenge_id === challengeId)
    .map((e) => capValue(c, Number(e.value)))
  return vals.length ? Math.max(...vals) : null
}

function previousBest(entries: ChallengeEntry[], athleteId: string, beforeWeek: ISODate, challengeId: string): number | null {
  const c = challenges.find((x) => x.id === challengeId)
  const vals = entries
    .filter((e) => e.athlete_id === athleteId && e.challenge_id === challengeId && e.week_start < beforeWeek)
    .map((e) => capValue(c, Number(e.value)))
  return vals.length ? Math.max(...vals) : null
}

export function weekScore(a: BoardAthlete, weekStart: ISODate, data: BoardData, idx: Index, today: ISODate): WeekScore {
  const sessions = idx.sessionsBy.get(a.id) ?? []
  const weekEnd = addDays(weekStart, 6)
  const { planned, done } = hardWeek(a, sessions, weekStart)

  const inWeek = sessions.filter((s) => s.performed_on >= weekStart && s.performed_on <= weekEnd)
  const prior = sessions.filter((s) => s.performed_on < weekStart && s.performed_on >= addDays(weekStart, -28))

  // Strength gain: per exercise, this week's best set vs the best in the 4 weeks before.
  const nowBest = bestStrengthByExercise(inWeek, idx)
  const thenBest = bestStrengthByExercise(prior, idx)
  const ratios: number[] = []
  for (const [ex, v] of nowBest) {
    const before = thenBest.get(ex)
    if (before) ratios.push(v / before - 1)
  }
  const gain = ratios.length ? ratios.reduce((x, y) => x + y, 0) / ratios.length : null

  const prs = inWeek.flatMap((s) => sessionPRs(s, sessions.filter((e) => e.performed_on < s.performed_on), idx))

  const challenge = challengeForWeek(weekStart)
  const challengeValue = bestEntry(data.challenges, a.id, weekStart, challenge.id)
  const prevBest = previousBest(data.challenges, a.id, weekStart, challenge.id)
  const challengeFirst = challengeValue !== null && prevBest === null
  const challengeRatio = challengeValue !== null && prevBest ? challengeValue / prevBest : null

  const refDay = weekEnd < today ? weekEnd : today
  const streak = boardStreak(a, sessions, refDay).current
  const consistency = planned ? done / planned : 0

  const points =
    Math.round(consistency * POINTS.consistency) +
    (planned > 0 && done === planned ? POINTS.perfectWeek : 0) +
    Math.min(prs.length, POINTS.prCap) * POINTS.pr +
    (challengeValue !== null ? POINTS.challenge : 0) +
    (challengeRatio !== null && challengeRatio > 1 ? POINTS.challengeBest : 0)

  return {
    athleteId: a.id,
    planned,
    done,
    consistency,
    gain,
    gainExercises: ratios.length,
    prs,
    streak,
    challengeValue,
    challengeRatio,
    challengeFirst,
    points,
  }
}

/** Adults who trained in the last 28 days (others are listed but not ranked). */
export function activeAthletes(data: BoardData, today: ISODate): BoardAthlete[] {
  const since = addDays(today, -28)
  const active = new Set(data.sessions.filter((s) => s.performed_on >= since).map((s) => s.athlete_id))
  return data.athletes.filter((a) => active.has(a.id))
}

export function weeklyBoard(data: BoardData, today: ISODate, weekStart: ISODate = startOfWeek(today)): { athlete: BoardAthlete; score: WeekScore }[] {
  const idx = indexBoard(data)
  return activeAthletes(data, today)
    .map((a) => ({ athlete: a, score: weekScore(a, weekStart, data, idx, today) }))
    .sort((x, y) => y.score.points - x.score.points || y.score.consistency - x.score.consistency || x.athlete.name.localeCompare(y.athlete.name))
}

// --- Monthly crown ----------------------------------------------------------

export interface MonthRow {
  athlete: BoardAthlete
  points: number
  weeks: number
}

/** Points from every Mon–Sun week that ends in the given month ("2026-11"). */
export function monthlyBoard(data: BoardData, month: string, today: ISODate): MonthRow[] {
  const idx = indexBoard(data)
  const [y, m] = month.split('-').map(Number)
  const firstDay = `${month}-01`
  const lastDay = addDays(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`, -1)
  const weeks: ISODate[] = []
  for (let w = startOfWeek(firstDay); w <= lastDay; w = addDays(w, 7)) {
    const end = addDays(w, 6)
    if (end >= firstDay && end <= lastDay && w <= today) weeks.push(w)
    // The week in progress counts toward the month it will end in.
  }
  return activeAthletes(data, today)
    .map((a) => ({
      athlete: a,
      points: weeks.reduce((sum, w) => sum + weekScore(a, w, data, idx, today).points, 0),
      weeks: weeks.length,
    }))
    .sort((x, y) => y.points - x.points || x.athlete.name.localeCompare(y.athlete.name))
}

// --- Streak race ------------------------------------------------------------

export function streakRace(data: BoardData, today: ISODate): { athlete: BoardAthlete; streak: number; best: number }[] {
  const idx = indexBoard(data)
  return data.athletes
    .map((a) => {
      const st = boardStreak(a, idx.sessionsBy.get(a.id) ?? [], today)
      return { athlete: a, streak: st.current, best: st.best }
    })
    .filter((r) => r.best > 0)
    .sort((x, y) => y.streak - x.streak || y.best - x.best)
}

// --- Weekly challenge standings ---------------------------------------------

export interface ChallengeRow {
  athlete: BoardAthlete
  value: number | null
  previousBest: number | null
  /** value / previous best; null on a first attempt. */
  ratio: number | null
}

export function challengeStandings(data: BoardData, weekStart: ISODate, today: ISODate): { challenge: Challenge; rows: ChallengeRow[] } {
  const challenge = challengeForWeek(weekStart)
  const rows = activeAthletes(data, today).map((a) => {
    const value = bestEntry(data.challenges, a.id, weekStart, challenge.id)
    const prev = previousBest(data.challenges, a.id, weekStart, challenge.id)
    return { athlete: a, value, previousBest: prev, ratio: value !== null && prev ? value / prev : null }
  })
  // Highest % of own best first; first attempts next; not done last.
  rows.sort((x, y) => {
    const rank = (r: ChallengeRow) => (r.ratio !== null ? 2 : r.value !== null ? 1 : 0)
    return rank(y) - rank(x) || (y.ratio ?? 0) - (x.ratio ?? 0) || x.athlete.name.localeCompare(y.athlete.name)
  })
  return { challenge, rows }
}

// --- Callouts ---------------------------------------------------------------

export interface Callout {
  date: ISODate
  athleteId: string
  icon: string
  text: string
}

export function callouts(data: BoardData, today: ISODate, days = 14): Callout[] {
  const idx = indexBoard(data)
  const since = addDays(today, -days)
  const out: Callout[] = []
  for (const a of data.athletes) {
    const sessions = idx.sessionsBy.get(a.id) ?? []
    for (const s of sessions) {
      if (s.performed_on < since) continue
      const earlier = sessions.filter((e) => e.performed_on < s.performed_on)
      for (const msg of sessionPRs(s, earlier, idx)) {
        out.push({ date: s.performed_on, athleteId: a.id, icon: msg.includes('heaviest') ? '🔔' : '💪', text: `${a.name} set a PR: ${msg}` })
      }
    }
    // Streak milestones: the day the running streak first hit each milestone.
    const dates = sessions.map((s) => s.performed_on)
    for (let d = since; d <= today; d = addDays(d, 1)) {
      if (!dates.includes(d)) continue
      const st = boardStreak(a, sessions, d).current
      if (STREAK_MILESTONES.includes(st)) {
        out.push({ date: d, athleteId: a.id, icon: '🔥', text: `${a.name} hit a ${st}-session streak` })
      }
    }
    // Perfect weeks that ended in the window.
    for (let w = startOfWeek(since); addDays(w, 6) < today; w = addDays(w, 7)) {
      const end = addDays(w, 6)
      if (end < since) continue
      const sc = weekScore(a, w, data, idx, today)
      if (sc.planned > 0 && sc.done === sc.planned) out.push({ date: end, athleteId: a.id, icon: '✅', text: `${a.name} finished every planned session that week` })
    }
  }
  // Challenge results.
  for (const e of data.challenges) {
    const date = e.created_at.slice(0, 10)
    if (date < since) continue
    const a = data.athletes.find((x) => x.id === e.athlete_id)
    const c = challenges.find((x) => x.id === e.challenge_id)
    if (!a || !c) continue
    const prev = previousBest(data.challenges, a.id, e.week_start, c.id)
    const v = capValue(c, Number(e.value))
    const unit = c.unit === 'seconds' ? 's' : ' reps'
    out.push({
      date,
      athleteId: a.id,
      icon: '🎯',
      text: prev && v > prev ? `${a.name} beat their ${c.name.toLowerCase()} best: ${v}${unit} (was ${prev})` : `${a.name} logged ${v}${unit} on the ${c.name.toLowerCase()}`,
    })
  }
  return out.sort((x, y) => y.date.localeCompare(x.date))
}

// --- Formatting -------------------------------------------------------------

export function formatPct(x: number | null, digits = 0): string {
  if (x === null) return '–'
  const v = x * 100
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`
}

export function formatDelta(v: number | null, unit: string, digits = 1): string | null {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return null
  const n = Number(v)
  return `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n).toFixed(digits)}${unit}`
}

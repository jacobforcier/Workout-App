import { supabase } from './supabase'
import type { SessionDraft } from './draft'
import type { BoardData } from './leaderboard'
import type {
  Athlete,
  AthleteInput,
  Benchmark,
  BodyMetric,
  Food,
  Household,
  HouseholdInvite,
  HouseholdMember,
  MealEntry,
  MealStatus,
  NutritionTargets,
  Recipe,
  SessionAnalysis,
  SessionRow,
  SessionWithLogs,
  SetLog,
  SetLogInput,
} from './types'

/**
 * Thin data layer over Supabase. Every call either returns data or throws an
 * Error with a message fit to show the user. Nothing is cached or queued
 * locally: if the network is down, the call fails and the UI says so.
 */

export class ApiError extends Error {
  offline: boolean
  constructor(message: string, offline = false) {
    super(message)
    this.offline = offline
  }
}

export const OFFLINE_MESSAGE = "Can't reach the server. Check your connection and try again. Nothing is saved on this phone."

function toApiError(err: unknown): ApiError {
  const message = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : String(err)
  const offline = (typeof navigator !== 'undefined' && !navigator.onLine) || /failed to fetch|network|load failed|fetch/i.test(message)
  return new ApiError(offline ? OFFLINE_MESSAGE : message || 'Something went wrong.', offline)
}

async function run<T>(fn: () => PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  let result: { data: T | null; error: unknown }
  try {
    result = await fn()
  } catch (err) {
    throw toApiError(err)
  }
  if (result.error) throw toApiError(result.error)
  return result.data as T
}

// --- Household ------------------------------------------------------------

export interface Membership extends HouseholdMember {
  household: Household
}

export async function getMembership(userId: string): Promise<Membership | null> {
  const rows = await run<(HouseholdMember & { households: Household })[]>(() =>
    supabase.from('household_members').select('*, households(*)').eq('user_id', userId).order('created_at').limit(1),
  )
  const row = rows[0]
  if (!row) return null
  const { households, ...member } = row
  return { ...member, household: households }
}

export async function ensureHousehold(name: string | null): Promise<string> {
  return run<string>(() => supabase.rpc('ensure_household', { p_name: name }))
}

export async function listMembers(householdId: string): Promise<HouseholdMember[]> {
  return run(() => supabase.from('household_members').select('*').eq('household_id', householdId).order('created_at'))
}

export async function listInvites(householdId: string): Promise<HouseholdInvite[]> {
  return run(() => supabase.from('household_invites').select('*').eq('household_id', householdId).order('created_at'))
}

export async function createInvite(householdId: string, email: string, invitedBy: string): Promise<void> {
  await run(() =>
    supabase.from('household_invites').insert({ household_id: householdId, email: email.trim().toLowerCase(), invited_by: invitedBy }),
  )
}

export async function deleteInvite(id: string): Promise<void> {
  await run(() => supabase.from('household_invites').delete().eq('id', id))
}

// --- Athletes -------------------------------------------------------------

export async function listAthletes(householdId: string): Promise<Athlete[]> {
  return run(() => supabase.from('athletes').select('*').eq('household_id', householdId).order('kind').order('created_at'))
}

/** Leave `custom_rotation` out of the payload when it's unset, so a database without that column still works. */
function athletePayload<T extends Partial<AthleteInput>>(input: T): T {
  if (input.custom_rotation !== undefined && input.custom_rotation !== null) return input
  const { custom_rotation: _omit, ...rest } = input
  return rest as T
}

export async function createAthlete(householdId: string, input: AthleteInput): Promise<Athlete> {
  return run(() => supabase.from('athletes').insert({ ...athletePayload(input), household_id: householdId }).select().single())
}

/** Pass `clearCustomRotation` to switch an athlete back to the default rotation. */
export async function updateAthlete(id: string, input: Partial<AthleteInput>, clearCustomRotation = false): Promise<Athlete> {
  const payload = clearCustomRotation ? { ...input, custom_rotation: null } : athletePayload(input)
  return run(() => supabase.from('athletes').update(payload).eq('id', id).select().single())
}

/** Make this profile the signed-in person's own (and unlink any other profile of theirs in the household). */
export async function linkAthleteToUser(athlete: Athlete, userId: string): Promise<void> {
  await run(() => supabase.from('athletes').update({ user_id: null }).eq('household_id', athlete.household_id).eq('user_id', userId).select())
  await run(() => supabase.from('athletes').update({ user_id: userId }).eq('id', athlete.id).select().single())
}

export async function deleteAthlete(id: string): Promise<void> {
  await run(() => supabase.from('athletes').delete().eq('id', id))
}

// --- Sessions -------------------------------------------------------------

/**
 * Every saved session for an athlete, oldest first (no set logs). Partial
 * sessions (finished early) count too: they were real training.
 */
export async function listSessions(athleteId: string): Promise<SessionRow[]> {
  return run(() =>
    supabase.from('sessions').select('*').eq('athlete_id', athleteId).order('performed_on').order('started_at'),
  )
}

/** Every saved session with its set logs, oldest first. */
export async function listSessionsWithLogs(athleteId: string, sinceDate?: string): Promise<SessionWithLogs[]> {
  return run(() => {
    let q = supabase.from('sessions').select('*, set_logs(*)').eq('athlete_id', athleteId)
    if (sinceDate) q = q.gte('performed_on', sinceDate)
    return q.order('performed_on').order('started_at')
  })
}

/** The most recent sessions of one workout (partial ones included), with set logs, newest first. */
export async function recentWorkoutSessions(athleteId: string, workoutId: string, limit = 2): Promise<SessionWithLogs[]> {
  return run(() =>
    supabase
      .from('sessions')
      .select('*, set_logs(*)')
      .eq('athlete_id', athleteId)
      .eq('workout_id', workoutId)
      .order('performed_on', { ascending: false })
      .order('started_at', { ascending: false })
      .limit(limit),
  )
}

/** The athlete's most recent sessions of any workout (partial ones included), with set logs, newest first. */
export async function recentSessionsWithLogs(athleteId: string, limit = 40): Promise<SessionWithLogs[]> {
  return run(() =>
    supabase
      .from('sessions')
      .select('*, set_logs(*)')
      .eq('athlete_id', athleteId)
      .order('performed_on', { ascending: false })
      .order('started_at', { ascending: false })
      .limit(limit),
  )
}

/**
 * Saves a finished session and its set logs. If the logs fail, the session row
 * is removed again. The caller picks the id, so trying again after a dropped
 * connection replaces the first attempt instead of adding a second session.
 */
export async function saveSession(session: SessionRow, logs: SetLogInput[]): Promise<SessionRow> {
  const saved = await run<SessionRow>(() => supabase.from('sessions').upsert(session).select().single())
  if (logs.length) {
    try {
      await run(() => supabase.from('set_logs').delete().eq('session_id', saved.id))
      await run(() => supabase.from('set_logs').insert(logs.map((l) => ({ ...l, session_id: saved.id }))))
    } catch (err) {
      await supabase.from('sessions').delete().eq('id', saved.id)
      throw err
    }
  }
  return saved
}

export async function deleteSession(id: string): Promise<void> {
  await run(() => supabase.from('sessions').delete().eq('id', id))
}

export async function getSessionWithLogs(id: string): Promise<SessionWithLogs | null> {
  return run(() => supabase.from('sessions').select('*, set_logs(*)').eq('id', id).maybeSingle())
}

export type SessionEdit = Pick<SessionRow, 'performed_on' | 'duration_sec' | 'rpe' | 'feel' | 'notes'>

/** Corrects a saved session. Safe to repeat if part of it fails. */
export async function editSession(id: string, patch: SessionEdit, sets: { save: SetLog[]; remove: string[] }): Promise<void> {
  if (sets.save.length) await run(() => supabase.from('set_logs').upsert(sets.save))
  if (sets.remove.length) await run(() => supabase.from('set_logs').delete().in('id', sets.remove))
  await run(() => supabase.from('sessions').update(patch).eq('id', id).select().single())
}

// --- Workout in progress ---------------------------------------------------

/** The athlete's unfinished workout, if there is one. */
export async function getDraft(athleteId: string): Promise<SessionDraft | null> {
  const draft = await run<SessionDraft | null>(() => supabase.from('session_drafts').select('*').eq('athlete_id', athleteId).maybeSingle())
  if (!draft) return null
  // Already saved, but the draft wasn't cleared (say, the connection dropped right after).
  const saved = await run<{ set_logs: { id: string }[] } | null>(() =>
    supabase.from('sessions').select('id, set_logs(id)').eq('id', draft.session_id).maybeSingle(),
  )
  if (!saved?.set_logs.length) return draft
  await deleteDraft(draft).catch(() => {})
  return null
}

export async function saveDraft(draft: SessionDraft): Promise<void> {
  await run(() => supabase.from('session_drafts').upsert({ ...draft, updated_at: new Date().toISOString() }))
}

/** Only removes this workout's draft, never a newer one. */
export async function deleteDraft(draft: Pick<SessionDraft, 'athlete_id' | 'session_id'>): Promise<void> {
  await run(() => supabase.from('session_drafts').delete().eq('athlete_id', draft.athlete_id).eq('session_id', draft.session_id))
}

// --- Workout analysis (heart rate) -----------------------------------------

export async function listSessionAnalysis(sessionIds: string[]): Promise<SessionAnalysis[]> {
  if (sessionIds.length === 0) return []
  return run(() => supabase.from('session_analysis').select('*').in('session_id', sessionIds))
}

/** Adds or replaces a session's heart rate. Any written read is left alone. */
export async function saveHeartRate(input: Omit<SessionAnalysis, 'coach_read'>): Promise<void> {
  await run(() => supabase.from('session_analysis').upsert({ ...input, updated_at: new Date().toISOString() }, { onConflict: 'session_id' }))
}

export async function setHrZones(athleteId: string, zones: number[]): Promise<void> {
  await run(() => supabase.from('athletes').update({ hr_zones: zones }).eq('id', athleteId).select().single())
}

// --- Benchmarks & body metrics -------------------------------------------

export async function listBenchmarks(athleteId: string): Promise<Benchmark[]> {
  return run(() => supabase.from('benchmarks').select('*').eq('athlete_id', athleteId).order('tested_on'))
}

export async function addBenchmark(input: Omit<Benchmark, 'id'>): Promise<void> {
  await run(() => supabase.from('benchmarks').insert(input))
}

export async function listBodyMetrics(athleteId: string): Promise<BodyMetric[]> {
  return run(() => supabase.from('body_metrics').select('*').eq('athlete_id', athleteId).order('measured_on'))
}

/** Saves the numbers given. A day has one entry: with `existing`, they're added to it and blanks are left alone. */
export async function saveBodyMetric(
  athleteId: string,
  day: string,
  values: Pick<BodyMetric, 'bodyweight_lb' | 'waist_in' | 'body_fat_pct'>,
  existing?: BodyMetric,
): Promise<void> {
  if (!existing) {
    await run(() => supabase.from('body_metrics').insert({ athlete_id: athleteId, measured_on: day, ...values }))
    return
  }
  const patch: Partial<BodyMetric> = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null))
  // A typed weight or body fat wins over later syncs; a waist alone doesn't change where the weight came from.
  if (values.bodyweight_lb !== null || values.body_fat_pct !== null) patch.source = 'manual'
  await run(() => supabase.from('body_metrics').update(patch).eq('id', existing.id).select().single())
}

export async function deleteBodyMetric(id: string): Promise<void> {
  await run(() => supabase.from('body_metrics').delete().eq('id', id))
}

/** The Apple Health connection for a profile. null = not set up. */
export async function getBodySync(athleteId: string): Promise<{ created_at: string; last_used_at: string | null } | null> {
  return run(() => supabase.from('body_sync_keys').select('created_at, last_used_at').eq('athlete_id', athleteId).maybeSingle())
}

/** Makes a new key for the Shortcut; any earlier one stops working. It can't be read again later. */
export async function createBodySyncKey(athleteId: string): Promise<string> {
  return run<string>(() => supabase.rpc('create_body_sync_key', { p_athlete: athleteId }))
}

export async function deleteBodySyncKey(athleteId: string): Promise<void> {
  await run(() => supabase.from('body_sync_keys').delete().eq('athlete_id', athleteId))
}

export async function getNutritionTargets(athleteId: string): Promise<NutritionTargets | null> {
  return run(() => supabase.from('nutrition_targets').select('*').eq('athlete_id', athleteId).maybeSingle())
}

export async function listMealEntries(athleteId: string, day: string): Promise<MealEntry[]> {
  return run(() =>
    supabase.from('meal_entries').select('*').eq('athlete_id', athleteId).eq('eaten_on', day).order('meal').order('position').order('created_at'),
  )
}

/** Entries from `from` to `to` (both included), newest day first. */
export async function listMealEntriesBetween(athleteId: string, from: string, to: string): Promise<MealEntry[]> {
  return run(() =>
    supabase
      .from('meal_entries')
      .select('*')
      .eq('athlete_id', athleteId)
      .gte('eaten_on', from)
      .lte('eaten_on', to)
      .order('eaten_on', { ascending: false })
      .order('position'),
  )
}

export async function getMealEntry(id: string): Promise<MealEntry | null> {
  return run(() => supabase.from('meal_entries').select('*').eq('id', id).maybeSingle())
}

export async function setMealEntryStatus(ids: string[], status: MealStatus): Promise<void> {
  await run(() => supabase.from('meal_entries').update({ status }).in('id', ids))
}

export async function addMealEntries(entries: Omit<MealEntry, 'id'>[]): Promise<void> {
  await run(() => supabase.from('meal_entries').insert(entries))
}

export async function updateMealEntry(id: string, patch: Partial<Omit<MealEntry, 'id' | 'athlete_id'>>): Promise<void> {
  await run(() => supabase.from('meal_entries').update(patch).eq('id', id).select().single())
}

export async function deleteMealEntry(id: string): Promise<void> {
  await run(() => supabase.from('meal_entries').delete().eq('id', id))
}

export async function listFoods(householdId: string): Promise<Food[]> {
  return run(() => supabase.from('foods').select('*').eq('household_id', householdId).order('name'))
}

export async function listRecipes(householdId: string): Promise<Recipe[]> {
  return run(() => supabase.from('recipes').select('*').eq('household_id', householdId).order('name'))
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  return run(() => supabase.from('recipes').select('*').eq('id', id).maybeSingle())
}

// --- Leaderboard ----------------------------------------------------------

/** Everything the family leaderboard needs, across linked households. null = not in a league yet. */
export async function getLeagueBoard(): Promise<BoardData | null> {
  return run<BoardData | null>(() => supabase.rpc('league_board'))
}

/** Start a league for this household (owner only). Returns the join code to give the other household. */
export async function createLeague(name: string): Promise<string> {
  return run<string>(() => supabase.rpc('create_league', { p_name: name }))
}

export async function joinLeague(code: string): Promise<void> {
  await run(() => supabase.rpc('join_league', { p_code: code }))
}

export async function leaveLeague(leagueId: string, householdId: string): Promise<void> {
  await run(() => supabase.from('league_members').delete().eq('league_id', leagueId).eq('household_id', householdId))
}

export async function addChallengeEntry(input: { athlete_id: string; week_start: string; challenge_id: string; value: number }): Promise<void> {
  await run(() => supabase.from('challenge_entries').insert(input))
}

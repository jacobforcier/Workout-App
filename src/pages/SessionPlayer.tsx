import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import Badges from '../components/Badges'
import Suggestions from '../components/Suggestions'
import UnfinishedWorkout from '../components/UnfinishedWorkout'
import VideoLink from '../components/VideoLink'
import { Button, Card, ErrorBox, PageTitle, Pill, Spinner, Stepper, SuperviseBanner } from '../components/ui'
import { exerciseName, getWorkout, isLoaded, isWarmupOnly, usesTwoBells, workoutName, type Workout } from '../content'
import { useAsync } from '../hooks/useAsync'
import { useNow } from '../hooks/useNow'
import { useWakeLock } from '../hooks/useWakeLock'
import {
  deleteDraft,
  getDraft,
  listSessions,
  listSessionsWithLogs,
  recentSessionsWithLogs,
  recentWorkoutSessions,
  saveDraft,
  saveSession,
  updateAthlete,
} from '../lib/api'
import { unlockAudio } from '../lib/beep'
import { formatDate, formatDuration, today, toISODate } from '../lib/dates'
import { DraftWriter, elapsedMs, pausedAfterResume, type DraftState, type DraftStatus, type SessionDraft } from '../lib/draft'
import {
  bellForExercise,
  buildPlan,
  buildSetLogs,
  defaultEntryLog,
  defaultExerciseFor,
  emptyOverrides,
  exerciseOptions,
  prefillReps,
  stepEntries,
  targetText,
  weightOptions,
  type ChecklistStep,
  type EmomStep,
  type Entry,
  type EntryLog,
  type PlanOverrides,
  type PlanStep,
  type WorkStep,
} from '../lib/plan'
import { bellUpSuggestions, previousBell, progressionUnits, restUsed, suggestProgressions, type Suggestion } from '../lib/progression'
import { lastSessionWithExercise, lastSetValues, lastTimeForExercise, personalRecords, summarizeExercise } from '../lib/records'
import { weeklyStreak, weekStatus } from '../lib/schedule'
import { athleteStats } from '../lib/stats'
import type { Athlete, SetLogInput } from '../lib/types'
import { useApp } from '../state/AppContext'
import BellPicker from './player/BellPicker'
import EmomPanel from './player/EmomPanel'
import EntryRow from './player/EntryRow'
import ExerciseCard, { HowTo } from './player/ExerciseCard'
import FinishPanel, { type FinishMeta } from './player/FinishPanel'
import Celebration from '../components/Celebration'
import LeaveDialog from './player/LeaveDialog'
import HoldTimer from './player/HoldTimer'
import RestOverlay, { type RestState } from './player/RestOverlay'

type Phase = 'ready' | 'running' | 'finish' | 'saved'

export default function SessionPlayer() {
  const { workoutId } = useParams()
  const { activeAthlete, athletes, setActiveAthleteId, kidMode } = useApp()
  // ?resume=<athlete> marks a workout in progress, so reopening the page picks the right person and carries on.
  const [params] = useSearchParams()
  const resumeFor = params.get('resume')
  const switchTo = resumeFor && resumeFor !== activeAthlete?.id && athletes.some((a) => a.id === resumeFor) ? resumeFor : null
  useEffect(() => {
    if (switchTo) setActiveAthleteId(switchTo)
  }, [switchTo, setActiveAthleteId])
  const workout = workoutId ? getWorkout(workoutId) : undefined

  if (switchTo) return <Spinner />
  if (!workout || !activeAthlete) {
    return <NotAvailable message="That workout doesn't exist." />
  }
  if (kidMode && !workout.kidSafe) {
    return <NotAvailable message={`${workout.name} isn't a kids' workout. Pick one from Today.`} />
  }
  return <Player key={workout.id} workout={workout} athlete={activeAthlete} kidMode={kidMode} />
}

function NotAvailable({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-xl p-4">
      <ErrorBox error={message} title="Can't start this workout" />
      <Link to="/" className="mt-4 block">
        <Button block>Back to Today</Button>
      </Link>
    </main>
  )
}

function applyLabel(s: Suggestion): string | null {
  switch (s.kind) {
    case 'add_set':
      return `${s.to} ${s.unitKey.includes(':') ? 'sets' : 'rounds'}`
    case 'shorten_rest':
      return `${s.to} s rest`
    case 'next_bell':
    case 'step_back':
      return s.to ? `${s.to} lb bell` : null
    default:
      return null
  }
}

function Player({ workout, athlete, kidMode }: { workout: Workout; athlete: Athlete; kidMode: boolean }) {
  const navigate = useNavigate()
  const { membership, reloadAthletes } = useApp()

  const history = useAsync(() => recentWorkoutSessions(athlete.id, workout.id, 2), [athlete.id, workout.id])
  const lastSession = history.data?.[0] ?? null
  const recentAny = useAsync(() => recentSessionsWithLogs(athlete.id), [athlete.id])
  const suggestions = useMemo(
    () => [
      ...(history.data
        ? suggestProgressions({ workout, sessions: history.data, currentBellLb: athlete.current_bell_lb, availableBellsLb: athlete.available_bells_lb })
        : []),
      ...(recentAny.data ? bellUpSuggestions({ workout, sessions: recentAny.data, availableBellsLb: athlete.available_bells_lb, isWarmupOnly }) : []),
    ],
    [history.data, recentAny.data, workout, athlete.current_bell_lb, athlete.available_bells_lb],
  )

  const [phase, setPhase] = useState<Phase>('ready')
  /** 'pending' until the first complete finish, then the overlay shows once per session. */
  const [celebration, setCelebration] = useState<'pending' | 'showing' | 'done'>('pending')
  const [overrides, setOverrides] = useState<PlanOverrides>(emptyOverrides)
  const [applied, setApplied] = useState<Set<string>>(new Set())
  const [sessionBell, setSessionBell] = useState(athlete.current_bell_lb)
  const [subs, setSubs] = useState<Record<string, string>>({})
  const [logs, setLogs] = useState<Record<string, EntryLog>>({})
  const [emomReps, setEmomReps] = useState<Record<string, number[]>>({})
  const [emomReached, setEmomReached] = useState<Record<string, number>>({})
  const [index, setIndex] = useState(0)
  const [rest, setRest] = useState<(RestState & { entryId: string; unitKey: string | null; nextIndex: number }) | null>(null)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [endedAt, setEndedAt] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<Error | null>(null)

  // The workout in progress is saved to the cloud as it goes (see lib/draft.ts).
  const [params, setParams] = useSearchParams()
  const inProgressUrl = params.get('resume') === athlete.id
  const draftQ = useAsync(() => getDraft(athlete.id), [athlete.id])
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID() as string)
  const [pausedMs, setPausedMs] = useState(0)
  const [backup, setBackup] = useState<DraftStatus>('saved')
  const [leaving, setLeaving] = useState(false)
  const writerRef = useRef<DraftWriter | null>(null)
  const writer = (writerRef.current ??= new DraftWriter(saveDraft, setBackup))

  useWakeLock(phase === 'running')
  const now = useNow(phase === 'running', 1000)

  // Default rest to what the athlete used last time, so a "shorten rest" change sticks.
  const restSeeded = useRef(false)
  useEffect(() => {
    if (!lastSession || restSeeded.current) return
    restSeeded.current = true
    const rests: Record<string, number> = {}
    for (const unit of progressionUnits(workout)) {
      const used = restUsed(unit, lastSession.set_logs)
      if (used !== null) rests[unit.key] = used
    }
    setOverrides((o) => ({ ...o, rest: { ...rests, ...o.rest } }))
  }, [lastSession, workout])

  const steps = useMemo(() => buildPlan(workout, overrides, athlete), [workout, overrides, athlete])
  const safeIndex = Math.min(index, steps.length - 1)
  const step = steps[safeIndex]

  const exerciseFor = useCallback(
    (itemKey: string, prescribed: string) => subs[itemKey] ?? defaultExerciseFor(prescribed, athlete, kidMode),
    [subs, athlete, kidMode],
  )
  const exerciseForKey = useCallback(
    (itemKey: string) => {
      for (const s of steps) {
        if (s.kind === 'emom' && s.itemKey === itemKey) return exerciseFor(itemKey, s.item.exerciseId)
        const e = stepEntries(s).find((x) => x.itemKey === itemKey)
        if (e) return exerciseFor(itemKey, e.item.exerciseId)
      }
      return itemKey
    },
    [steps, exerciseFor],
  )

  // Bell picked per exercise this session, so a heavier bell on set 1 carries to the later sets.
  const [bellByExercise, setBellByExercise] = useState<Record<string, number>>({})
  // Reps set per exercise on the start screen; they replace the pre-filled reps for every main-work set of that lift.
  const [repsByExercise, setRepsByExercise] = useState<Record<string, number>>({})
  // Warm-up reps set on the start screen, per warm-up item (every round of it).
  const [warmupReps, setWarmupReps] = useState<Record<string, number>>({})
  // Warm-up bells, per warm-up item (0 = no bell). Kept apart from the main lifts, so a light warm-up never changes those.
  const [warmupBells, setWarmupBells] = useState<Record<string, number>>({})
  // The bell follows the exercise: the newest session of any workout that used it in the same part (warm-up or main).
  const refFor = useCallback(
    (exId: string, section: 'warmup' | 'main') => (recentAny.data && lastSessionWithExercise(exId, recentAny.data, section, isWarmupOnly)) || lastSession,
    [recentAny.data, lastSession],
  )
  const defaultBellFor = useCallback(
    (exId: string, section: 'warmup' | 'main' = 'main') => {
      // A two-bell lift with no history starts with the two heaviest bells.
      const start = usesTwoBells(exId) ? weightOptions(exId, athlete.available_bells_lb).at(-1) ?? sessionBell : sessionBell
      return bellForExercise(exId, start, bellByExercise, refFor(exId, section))
    },
    [sessionBell, bellByExercise, refFor, athlete.available_bells_lb],
  )
  const logFor = useCallback(
    (e: Entry): EntryLog => {
      if (logs[e.id]) return logs[e.id]
      const exId = exerciseFor(e.itemKey, e.item.exerciseId)
      const section = e.id.startsWith('warmup') ? 'warmup' : 'main'
      const ref = refFor(exId, section)
      const base = defaultEntryLog(e, exId, defaultBellFor(exId, section))
      // Main work starts from what was actually done last time (any workout), not the fixed target.
      // Warm-ups keep their targets: they can't be edited in the player.
      const last = section === 'main' && ref ? lastSetValues(exId, e.setNumber, ref.set_logs) : null
      const filled = !last
        ? base
        : {
            ...base,
            reps: e.item.reps !== undefined && last.reps !== null ? prefillReps(e.item, last.reps) : base.reps,
            seconds: e.item.seconds !== undefined && last.seconds !== null ? last.seconds : base.seconds,
          }
      // Reps picked on the start screen win, and count as edited (they're the athlete's own numbers).
      const picked = e.item.reps === undefined ? undefined : section === 'main' ? repsByExercise[exId] : warmupReps[e.itemKey]
      const out = picked !== undefined && picked !== filled.reps ? { ...filled, reps: picked, edited: true } : filled
      const bell = section === 'warmup' && isLoaded(exId) ? warmupBells[e.itemKey] : undefined
      return bell !== undefined && (bell || null) !== out.weight ? { ...out, weight: bell || null, edited: true } : out
    },
    [logs, exerciseFor, refFor, defaultBellFor, repsByExercise, warmupReps, warmupBells],
  )
  /** One bell for every round of a warm-up move, including rounds whose reps were already changed. */
  const setWarmupBell = (itemKey: string, bell: number) => {
    setWarmupBells((m) => ({ ...m, [itemKey]: bell }))
    const ids = steps.flatMap((st) => (st.kind === 'checklist' ? st.entries.filter((e) => e.itemKey === itemKey).map((e) => e.id) : []))
    setLogs((l) => ({ ...l, ...Object.fromEntries(ids.filter((id) => l[id]).map((id) => [id, { ...l[id], weight: bell || null, edited: true }])) }))
  }
  const updateEntry = (e: Entry, patch: Partial<EntryLog>) => {
    if (patch.weight !== undefined && patch.weight !== null) {
      const exId = exerciseFor(e.itemKey, e.item.exerciseId)
      const w = patch.weight
      setBellByExercise((b) => ({ ...b, [exId]: w }))
    }
    const touched = patch.reps !== undefined || patch.weight !== undefined || patch.seconds !== undefined
    setLogs((l) => ({ ...l, [e.id]: { ...logFor(e), ...patch, ...(touched ? { edited: true } : {}) } }))
  }

  // "Last time" follows the exercise, not the workout: the most recent working sets from any workout.
  const lastTimeFor = (exerciseId: string): string | null => {
    const found = recentAny.data ? lastTimeForExercise(exerciseId, recentAny.data, isWarmupOnly) : null
    if (!found) return lastSession ? summarizeExercise(exerciseId, lastSession.set_logs) : null
    const source = found.workoutId === workout.id ? '' : `, ${workoutName(found.workoutId)}`
    return `${found.text} · ${formatDate(found.performedOn, { weekday: 'short', month: 'short', day: 'numeric' })}${source}`
  }

  const repsForEmom = (s: EmomStep) => {
    if (emomReps[s.id]) return emomReps[s.id]
    const picked = s.section === 'main' ? repsByExercise[exerciseFor(s.itemKey, s.item.exerciseId)] : undefined
    return Array.from({ length: s.minutes }, () => picked ?? s.item.reps ?? 0)
  }

  /** Main-work lifts counted in reps (after swaps), in order, with the reps they'll start at. */
  const repLifts = (): { id: string; reps: number; perSide: boolean; unit: string }[] => {
    const out: { id: string; reps: number; perSide: boolean; unit: string }[] = []
    for (const st of steps) {
      if (st.section !== 'main') continue
      if (st.kind === 'emom') {
        const id = exerciseFor(st.itemKey, st.item.exerciseId)
        if (st.item.reps !== undefined && !out.some((x) => x.id === id)) {
          out.push({ id, reps: repsForEmom(st)[0] ?? st.item.reps, perSide: false, unit: st.item.unit === 'steps' ? 'steps' : 'reps' })
        }
        continue
      }
      for (const e of stepEntries(st)) {
        const id = exerciseFor(e.itemKey, e.item.exerciseId)
        if (e.item.reps === undefined || out.some((x) => x.id === id)) continue
        out.push({ id, reps: logFor(e).reps ?? e.item.reps, perSide: e.side === 'each', unit: e.item.unit === 'steps' ? 'steps' : 'reps' })
      }
    }
    return out
  }

  const stepDone = (s: PlanStep) => (s.kind === 'emom' ? !!logs[s.id]?.done : stepEntries(s).every((e) => logs[e.id]?.done))

  const finish = () => {
    setEndedAt(Date.now())
    setPhase('finish')
    window.scrollTo({ top: 0 })
  }

  const goTo = (i: number) => {
    if (i < steps.length) {
      setIndex(i)
      window.scrollTo({ top: 0 })
    } else {
      finish()
    }
  }

  /** Mark steps done (at their current values); rest after the last one if it has rest. */
  const completeSteps = (range: PlanStep[], values?: EntryLog) => {
    const patch: Record<string, EntryLog> = {}
    let lastRest: { entryId: string; restAfter: number | null; unitKey: string | null } | null = null
    for (const s of range) {
      if (s.kind === 'emom') {
        patch[s.id] = { reps: null, weight: null, seconds: null, rest: null, done: true }
        continue
      }
      const entries = stepEntries(s)
      const restAfter = s.kind === 'work' || s.kind === 'round' ? s.restAfter : null
      entries.forEach((e, i) => {
        // "All remaining sets done" copies this set's numbers; they count as edited if this set was.
        const base = values ? { ...logFor(e), reps: values.reps, weight: values.weight, seconds: values.seconds, edited: values.edited ?? false } : logFor(e)
        const isLast = i === entries.length - 1
        patch[e.id] = { ...base, done: true, rest: isLast ? restAfter : base.rest }
        if (isLast) lastRest = { entryId: e.id, restAfter, unitKey: s.unitKey }
      })
    }
    setLogs((l) => ({ ...l, ...patch }))
    const nextIndex = steps.indexOf(range[range.length - 1]) + 1
    const r = lastRest as { entryId: string; restAfter: number | null; unitKey: string | null } | null
    if (range.length === 1 && r && r.restAfter && r.restAfter > 0) {
      setRest({ startedAt: Date.now(), totalSec: r.restAfter, entryId: r.entryId, unitKey: r.unitKey, nextIndex })
    } else {
      goTo(nextIndex)
    }
  }

  const endRest = () => {
    if (!rest) return
    setLogs((l) => ({ ...l, [rest.entryId]: { ...l[rest.entryId], rest: rest.totalSec } }))
    setRest(null)
    goTo(rest.nextIndex)
  }

  const adjustRest = (delta: number) => {
    if (!rest) return
    const totalSec = Math.max(0, rest.totalSec + delta)
    setRest({ ...rest, totalSec })
    if (rest.unitKey) {
      const key = rest.unitKey
      setOverrides((o) => ({ ...o, rest: { ...o.rest, [key]: totalSec } }))
    }
  }

  // ---- Workout in progress: save as it goes, resume, and guard against leaving by accident

  const active = phase === 'running' || phase === 'finish'
  const draft = useMemo((): SessionDraft | null => {
    if (!active || startedAt === null || !membership) return null
    return {
      athlete_id: athlete.id,
      household_id: membership.household_id,
      session_id: sessionId,
      workout_id: workout.id,
      started_at: new Date(startedAt).toISOString(),
      state: {
        v: 1,
        phase: phase === 'finish' ? 'finish' : 'running',
        lastActiveAt: 0,
        pausedMs,
        endedAt,
        overrides,
        applied: [...applied],
        sessionBell,
        subs,
        logs,
        emomReps,
        emomReached,
        index,
        rest,
        bellByExercise,
        repsByExercise,
        warmupReps,
        warmupBells,
      },
    }
  }, [active, phase, startedAt, membership, athlete.id, sessionId, workout.id, pausedMs, endedAt, overrides, applied, sessionBell, subs, logs, emomReps, emomReached, index, rest, bellByExercise, repsByExercise, warmupReps, warmupBells])

  useEffect(() => {
    if (!draft) return
    const queue = () => writer.queue({ ...draft, state: { ...draft.state, lastActiveAt: Date.now() } })
    queue()
    // Long steps (a walk) change nothing for a while; keep the time current.
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') queue()
    }, 60_000)
    return () => window.clearInterval(id)
  }, [draft, writer])

  useEffect(() => {
    const now = () => void writer.flush()
    document.addEventListener('visibilitychange', now)
    window.addEventListener('pagehide', now)
    window.addEventListener('online', now)
    return () => {
      document.removeEventListener('visibilitychange', now)
      window.removeEventListener('pagehide', now)
      window.removeEventListener('online', now)
      writer.close()
    }
  }, [writer])

  const restore = (d: SessionDraft) => {
    const s: DraftState = d.state
    restSeeded.current = true
    setSessionId(d.session_id)
    setStartedAt(Date.parse(d.started_at))
    setPausedMs(pausedAfterResume(s, Date.now()))
    setEndedAt(s.endedAt)
    setOverrides(s.overrides)
    setApplied(new Set(s.applied))
    setSessionBell(s.sessionBell)
    setSubs(s.subs)
    setLogs(s.logs)
    setEmomReps(s.emomReps)
    setEmomReached(s.emomReached)
    setIndex(s.index)
    setRest(s.rest)
    setBellByExercise(s.bellByExercise)
    setRepsByExercise(s.repsByExercise)
    setWarmupReps(s.warmupReps)
    setWarmupBells(s.warmupBells ?? {})
    if (s.phase === 'finish') setCelebration('done')
    setPhase(s.phase)
    // Sound needs a tap first after a reload.
    window.addEventListener('pointerdown', () => unlockAudio(), { once: true })
  }

  const unfinished = phase === 'ready' ? (draftQ.data ?? null) : null
  const resumable = unfinished?.workout_id === workout.id ? unfinished : null
  useEffect(() => {
    if (phase !== 'ready' || !inProgressUrl || draftQ.loading || draftQ.error) return
    if (resumable) restore(resumable)
    else setParams({}, { replace: true })
  })

  // Starting adds a history step. Going back removes it: put it back and ask first.
  const guarded = useRef(false)
  useEffect(() => {
    if (!active) guarded.current = false
    else if (inProgressUrl) guarded.current = true
    else if (guarded.current) {
      guarded.current = false
      setParams({ resume: athlete.id })
      setLeaving(true)
    }
  }, [active, inProgressUrl, athlete.id, setParams])

  const start = () => {
    if (unfinished && !window.confirm(`You have an unfinished ${workoutName(unfinished.workout_id)}. Starting a new workout replaces it.`)) return
    unlockAudio()
    setStartedAt(Date.now())
    setPhase('running')
    setParams({ resume: athlete.id })
  }

  const leave = async () => {
    // Give the last change a moment to be saved, but don't trap anyone offline.
    await Promise.race([writer.flush(), new Promise((r) => setTimeout(r, 3000))])
    navigate('/')
  }

  const discard = async () => {
    if (!window.confirm("Discard this workout? Its sets can't be recovered.")) return
    await writer.stop()
    await deleteDraft({ athlete_id: athlete.id, session_id: sessionId }).catch(() => {})
    navigate('/')
  }

  const addSet = (unitKey: string, current: number) => setOverrides((o) => ({ ...o, sets: { ...o.sets, [unitKey]: current + 1 } }))

  /** Loaded main-work exercises (after swaps), in order; for a unit key, only that unit's ('workout' = all). */
  const loadedMainExercises = (unitKey = 'workout'): string[] => {
    const ids: string[] = []
    for (const st of steps) {
      if (st.section !== 'main' || (unitKey !== 'workout' && st.unitKey !== unitKey)) continue
      const exIds = st.kind === 'emom' ? [exerciseFor(st.itemKey, st.item.exerciseId)] : stepEntries(st).map((e) => exerciseFor(e.itemKey, e.item.exerciseId))
      for (const id of exIds) if (isLoaded(id) && !ids.includes(id)) ids.push(id)
    }
    return ids
  }
  const setBells = (pairs: [string, number][]) => setBellByExercise((b) => ({ ...b, ...Object.fromEntries(pairs) }))

  const applySuggestion = (sg: Suggestion) => {
    if (sg.kind === 'add_set' && sg.to) setOverrides((o) => ({ ...o, sets: { ...o.sets, [sg.unitKey]: sg.to! } }))
    if (sg.kind === 'shorten_rest' && sg.to) setOverrides((o) => ({ ...o, rest: { ...o.rest, [sg.unitKey]: sg.to! } }))
    if (sg.kind === 'next_bell' && sg.to && sg.unitKey.startsWith('exercise:')) {
      setBells([[sg.unitKey.slice('exercise:'.length), sg.to]])
    } else if (sg.kind === 'next_bell' && sg.to) {
      // Workout-level bell-up (EMOMs): that unit's lifts only.
      const to = sg.to
      setBells(loadedMainExercises(sg.unitKey).map((id) => [id, to]))
    } else if (sg.kind === 'step_back' && sg.to) {
      // Each lift in scope drops one bell from its own default.
      setBells(loadedMainExercises(sg.unitKey).filter((id) => !usesTwoBells(id)).map((id) => {
        const cur = defaultBellFor(id)
        return [id, previousBell(cur, athlete.available_bells_lb) ?? cur]
      }))
    }
    setApplied((a) => new Set(a).add(sg.unitKey + sg.kind))
  }

  const setLogRows = useMemo(
    (): SetLogInput[] => buildSetLogs(steps, { logs, exerciseFor: exerciseForKey, bell: sessionBell, bellFor: (id) => defaultBellFor(id), emomReps, emomReached }),
    [steps, logs, exerciseForKey, sessionBell, defaultBellFor, emomReps, emomReached],
  )

  const mainSteps = steps.filter((s) => s.section === 'main')
  const completed = mainSteps.length > 0 && mainSteps.every(stepDone)

  // Celebrate once, the first time a fully completed workout reaches the finish screen.
  useEffect(() => {
    if (phase === 'finish' && completed && celebration === 'pending') setCelebration('showing')
  }, [phase, completed, celebration])

  const save = async (meta: FinishMeta) => {
    if (!membership || startedAt === null) return
    setSaving(true)
    setSaveError(null)
    try {
      await saveSession(
        {
          id: sessionId,
          household_id: membership.household_id,
          athlete_id: athlete.id,
          workout_id: workout.id,
          performed_on: toISODate(new Date(startedAt)),
          started_at: new Date(startedAt).toISOString(),
          duration_sec: Math.round(elapsedMs(startedAt, pausedMs, endedAt ?? Date.now()) / 1000),
          bell_lb: sessionBell,
          rpe: meta.rpe,
          feel: meta.feel,
          trained_fasted: meta.trainedFasted,
          notes: meta.notes || null,
          completed,
        },
        setLogRows,
      )
      if (meta.updateBell) {
        await updateAthlete(athlete.id, { current_bell_lb: sessionBell })
        await reloadAthletes()
      }
      await writer.stop()
      await deleteDraft({ athlete_id: athlete.id, session_id: sessionId }).catch(() => {})
      setPhase('saved')
      window.scrollTo({ top: 0 })
    } catch (e) {
      setSaveError(e as Error)
    } finally {
      setSaving(false)
    }
  }

  const exit = () => {
    if (active) setLeaving(true)
    else navigate('/')
  }

  const bells = [...new Set([...athlete.available_bells_lb, athlete.current_bell_lb, sessionBell])].sort((a, b) => a - b)

  const leaveDialog = leaving && (
    <LeaveDialog backedUp={backup === 'saved'} kidMode={kidMode} onStay={() => setLeaving(false)} onLeave={() => void leave()} onDiscard={() => void discard()} />
  )

  // ---------------------------------------------------------------- Ready
  if (phase === 'ready' && inProgressUrl) {
    return (
      <main className="mx-auto max-w-xl p-4">
        {draftQ.error ? <ErrorBox error={draftQ.error} onRetry={draftQ.reload} title="Couldn't load your workout" /> : <Spinner label="Picking up your workout…" />}
      </main>
    )
  }
  if (phase === 'ready') {
    const items = new Map<string, string>()
    for (const s of steps) {
      if (s.kind === 'emom') items.set(s.itemKey, s.item.exerciseId)
      else for (const e of stepEntries(s)) items.set(e.itemKey, e.item.exerciseId)
    }
    const swapped = [...items].filter(([key, id]) => exerciseFor(key, id) !== id)
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-4 p-4 pb-10">
        <div className="flex items-center justify-between">
          <Button variant="ghost" onClick={exit}>
            ✕ Close
          </Button>
          <Pill>{athlete.name}</Pill>
        </div>
        {kidMode && <SuperviseBanner />}
        <PageTitle sub={workout.summary}>{workout.name}</PageTitle>

        {unfinished && <UnfinishedWorkout draft={unfinished} onGone={draftQ.reload} />}

        {lastSession && (
          <p className="-mt-2 text-slate-600 dark:text-slate-300">
            ↺ Last time: {formatDate(lastSession.performed_on, { weekday: 'short', month: 'short', day: 'numeric' })}
            {lastSession.bell_lb ? ` · ${lastSession.bell_lb} lb` : ''}
            {lastSession.rpe ? ` · RPE ${lastSession.rpe}` : ''}
          </p>
        )}

        {workout.notes.length > 0 && !kidMode && (
          <Card>
            <ul className="list-disc space-y-1 pl-5">
              {workout.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </Card>
        )}

        <BellsCard
          kidMode={kidMode}
          bells={bells}
          lifts={(() => {
            const loaded = loadedMainExercises()
            const reps = repLifts()
            const order = [...loaded, ...reps.map((r) => r.id).filter((id) => !loaded.includes(id))]
            return order.map((id) => {
              const r = reps.find((x) => x.id === id)
              return {
                id,
                bell: loaded.includes(id) ? defaultBellFor(id) : null,
                isNew: loaded.includes(id) && !refFor(id, 'main')?.set_logs.some((l) => l.exercise_id === id && (l.weight_lb ?? 0) > 0),
                reps: r ? { value: r.reps, perSide: r.perSide, unit: r.unit } : null,
              }
            })
          })()}
          onReps={(id, reps) => setRepsByExercise((m) => ({ ...m, [id]: reps }))}
          warmup={(() => {
            const wu = steps.find((x) => x.kind === 'checklist')
            if (!wu || wu.kind !== 'checklist') return []
            const out: { key: string; id: string; reps: number; label: string; bell: number | null }[] = []
            for (const e of wu.entries) {
              if (e.item.reps === undefined || out.some((x) => x.key === e.itemKey)) continue
              const rounds = wu.entries.filter((x) => x.itemKey === e.itemKey).length
              const side = e.item.perSide ? (e.item.sideNames ? ' each way' : '/side') : ''
              out.push({
                key: e.itemKey,
                id: exerciseFor(e.itemKey, e.item.exerciseId),
                reps: logFor(e).reps ?? e.item.reps,
                bell: isLoaded(exerciseFor(e.itemKey, e.item.exerciseId)) ? (logFor(e).weight ?? 0) : null,
                label: `${e.item.unit === 'steps' ? 'steps' : 'reps'}${side}${rounds > 1 && !e.item.alternateSides ? ` ×${rounds}` : ''}`,
              })
            }
            return out
          })()}
          onWarmupReps={(key, reps) => setWarmupReps((m) => ({ ...m, [key]: reps }))}
          onWarmupBell={setWarmupBell}
          onChange={(id, bell) => setBells([[id, bell]])}
          onAll={(bell) => {
            setSessionBell(bell)
            setBells(loadedMainExercises().filter((id) => !usesTwoBells(id)).map((id) => [id, bell]))
          }}
        />

        {swapped.length > 0 && (
          <Card>
            <h2 className="mb-1 font-extrabold">Swapped for your equipment</h2>
            <ul className="list-disc pl-5">
              {swapped.map(([key, id]) => (
                <li key={key}>
                  {exerciseName(id)} → <strong>{exerciseName(exerciseFor(key, id))}</strong>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {history.error && <ErrorBox error={history.error} onRetry={history.reload} title="Couldn't load your last sessions" />}
        {history.loading && <Spinner label="Checking your last sessions…" />}
        {suggestions.length > 0 && (
          <div className="flex flex-col gap-2">
            <Suggestions suggestions={suggestions} kidMode={kidMode} />
            {suggestions.map((s) => {
              const label = applyLabel(s)
              if (!label) return null
              const done = applied.has(s.unitKey + s.kind)
              return (
                <Button key={s.unitKey + s.kind} variant="secondary" disabled={done} onClick={() => applySuggestion(s)}>
                  {done ? '✓ Applied: ' : 'Apply: '}
                  {label} · {s.label}
                </Button>
              )
            })}
          </div>
        )}

        <p className="text-sm text-slate-600 dark:text-slate-400">
          {steps.length} steps. Your last numbers are filled in (targets for anything new), so tap <strong>Done</strong> unless something was different.
        </p>

        <Button
          size="xl"
          block
          disabled={draftQ.loading}
          onClick={start}
        >
          {kidMode ? "▶ Let's go!" : '▶ Start workout'}
        </Button>
      </main>
    )
  }

  // ---------------------------------------------------------------- Finish / saved
  if (phase === 'finish') {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-4 p-4 pb-10">
        {leaveDialog}
        {celebration === 'showing' && <Celebration name={athlete.name} kidMode={kidMode} onClose={() => setCelebration('done')} />}
        <RecordsCard athleteId={athlete.id} logs={setLogRows} kidMode={kidMode} />
        <FinishPanel
          workout={workout}
          athlete={athlete}
          kidMode={kidMode}
          logs={setLogRows}
          durationSec={elapsedMs(startedAt ?? Date.now(), pausedMs, endedAt ?? Date.now()) / 1000}
          sessionBell={sessionBell}
          completed={completed}
          previous={lastSession}
          saving={saving}
          error={saveError}
          onSave={(m) => void save(m)}
          onBack={() => setPhase('running')}
        />
      </main>
    )
  }

  if (phase === 'saved') {
    return <SavedScreen athlete={athlete} kidMode={kidMode} onDone={() => navigate('/')} />
  }

  // ---------------------------------------------------------------- Running
  const next = steps[rest ? rest.nextIndex : safeIndex + 1]
  const nextLabel = !next
    ? 'Finish'
    : next.kind === 'round'
      ? `${next.blockTitle}, round ${next.round}`
      : next.kind === 'checklist'
        ? 'Warm-up'
        : exerciseName(next.kind === 'emom' ? exerciseFor(next.itemKey, next.item.exerciseId) : exerciseFor(next.entry.itemKey, next.entry.item.exerciseId))

  // "All sets done": the remaining sets of this exercise in a sets block.
  const remainingSets =
    step.kind === 'work' && step.format === 'sets'
      ? steps.slice(safeIndex).filter((s): s is WorkStep => s.kind === 'work' && s.entry.itemKey === step.entry.itemKey)
      : []

  const doneLabel =
    step.kind === 'checklist' ? 'Warm-up done ✓' : step.kind === 'round' ? 'Round done ✓' : safeIndex === steps.length - 1 ? 'Done · Finish' : kidMode ? 'Done! ✓' : 'Done ✓'

  return (
    <div className="flex min-h-dvh flex-col">
      {leaveDialog}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <Button variant="ghost" onClick={exit} aria-label="Leave workout">
            ✕
          </Button>
          <span className="tabular text-lg font-bold">⏱ {formatDuration(startedAt ? elapsedMs(startedAt, pausedMs, now) / 1000 : 0)}</span>
          <Button variant="ghost" onClick={finish}>
            Finish
          </Button>
        </div>
        <div className="h-1.5 bg-slate-200 dark:bg-slate-800">
          <div className="h-full bg-brand-600" style={{ width: `${((safeIndex + 1) / steps.length) * 100}%` }} />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 pb-40">
        {kidMode && <SuperviseBanner />}
        <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
          Step {safeIndex + 1} of {steps.length}
          {stepDone(step) && ' · ✓ logged'}
        </p>
        {backup === 'failed' && (
          <p role="status" className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-3 font-semibold text-amber-950 dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-100">
            Not backed up right now. Keep this page open; it will catch up when you're back online.
          </p>
        )}

        {step.kind === 'checklist' && (
          <ChecklistView step={step} exerciseFor={exerciseFor} setSubs={setSubs} kidMode={kidMode} logFor={logFor} onReps={(e, reps) => updateEntry(e, { reps })} bells={bells} onBell={setWarmupBell} />
        )}

        {step.kind === 'round' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Pill tone="brand">{step.blockTitle}</Pill>
              <Pill>
                Round {step.round} of {step.totalRounds}
              </Pill>
            </div>
            <h2 className="text-3xl font-black kid:text-4xl">Round {step.round}</h2>
            <p className="-mt-2 text-slate-600 dark:text-slate-300">Do each exercise in order. Tap one to change the numbers or see how.</p>
            <ul className="flex flex-col gap-2">
              {step.entries.map((e) => {
                const exId = exerciseFor(e.itemKey, e.item.exerciseId)
                return (
                  <EntryRow
                    key={e.id}
                    entry={e}
                    log={logFor(e)}
                    exerciseId={exId}
                    options={exerciseOptions(e.item.exerciseId, kidMode)}
                    bells={weightOptions(exId, bells)}
                    lastTime={lastTimeFor(exId)}
                    kidMode={kidMode}
                    onChange={(p) => updateEntry(e, p)}
                    onSwap={(id) => setSubs((s) => ({ ...s, [e.itemKey]: id }))}
                  />
                )
              })}
            </ul>
            {step.round === step.totalRounds && step.unitKey && (
              <Button variant="secondary" onClick={() => addSet(step.unitKey!, step.totalRounds)}>
                ＋ Add a round
              </Button>
            )}
          </div>
        )}

        {step.kind === 'work' &&
          (() => {
            const e = step.entry
            const exId = exerciseFor(e.itemKey, e.item.exerciseId)
            const log = logFor(e)
            const pills = [step.blockTitle, ...(step.totalSets > 1 ? [`Set ${e.setNumber} of ${step.totalSets}`] : [])]
            return (
              <>
                <ExerciseCard
                  pills={pills}
                  item={e.item}
                  sideLabel={e.sideLabel}
                  exerciseId={exId}
                  options={exerciseOptions(e.item.exerciseId, kidMode)}
                  onSwap={(id) => setSubs((s) => ({ ...s, [e.itemKey]: id }))}
                  lastTime={lastTimeFor(exId)}
                  kidMode={kidMode}
                  weight={isLoaded(exId) ? log.weight : null}
                />
                <Card className="flex flex-col gap-4">
                  {e.item.seconds !== undefined && (
                    <>
                      <HoldTimer key={step.id} targetSec={e.item.seconds} onElapsed={(sec) => updateEntry(e, { seconds: sec })} />
                      <Stepper label="Seconds done" value={log.seconds} step={5} onChange={(v) => updateEntry(e, { seconds: v })} />
                    </>
                  )}
                  {e.item.reps !== undefined && (
                    <Stepper
                      label={`${e.item.unit === 'steps' ? 'Steps' : 'Reps'} done${e.side === 'each' ? ' (each side)' : ''}`}
                      value={log.reps}
                      onChange={(v) => updateEntry(e, { reps: v })}
                    />
                  )}
                  {isLoaded(exId) && (
                    <div>
                      <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">Weight</span>
                      <BellPicker bells={weightOptions(exId, bells)} value={log.weight ?? 0} onChange={(v) => updateEntry(e, { weight: v === 0 ? null : v })} allowNone />
                    </div>
                  )}
                  {remainingSets.length >= 2 && (
                    <Button variant="secondary" onClick={() => completeSteps(remainingSets, log)}>
                      ✓ All {remainingSets.length} remaining sets done
                    </Button>
                  )}
                  {step.format === 'sets' && step.unitKey && e.setNumber === step.totalSets && (
                    <Button variant="secondary" onClick={() => addSet(step.unitKey!, step.totalSets)}>
                      ＋ Add a set
                    </Button>
                  )}
                </Card>
              </>
            )
          })()}

        {step.kind === 'emom' &&
          (() => {
            const exId = exerciseFor(step.itemKey, step.item.exerciseId)
            return (
              <>
                <ExerciseCard
                  pills={[step.blockTitle, `${step.minutes} min`]}
                  item={step.item}
                  sideLabel={null}
                  exerciseId={exId}
                  options={exerciseOptions(step.item.exerciseId, kidMode)}
                  onSwap={(id) => setSubs((s) => ({ ...s, [step.itemKey]: id }))}
                  lastTime={lastTimeFor(exId)}
                  kidMode={kidMode}
                  suffix="every minute"
                  weight={isLoaded(exId) ? defaultBellFor(exId) : null}
                />
                <EmomPanel
                  minutes={step.minutes}
                  targetReps={step.item.reps ?? 0}
                  reps={repsForEmom(step)}
                  onRepsChange={(i, v) => setEmomReps((r) => ({ ...r, [step.id]: repsForEmom(step).map((x, j) => (j === i ? v : x)) }))}
                  onMinutesReached={(n) => setEmomReached((r) => ({ ...r, [step.id]: Math.max(r[step.id] ?? 0, n) }))}
                  kidMode={kidMode}
                />
              </>
            )
          })()}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto grid max-w-xl grid-cols-[auto_auto_1fr] gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button variant="secondary" size="xl" disabled={safeIndex === 0} onClick={() => goTo(safeIndex - 1)} aria-label="Previous step">
            ◀
          </Button>
          <Button variant="secondary" size="xl" onClick={() => goTo(safeIndex + 1)}>
            Skip
          </Button>
          <Button size="xl" onClick={() => completeSteps([step])} disabled={step.kind === 'emom' && !((emomReached[step.id] ?? 0) > 0)}>
            {doneLabel}
          </Button>
        </div>
      </footer>

      {rest && (
        <RestOverlay
          rest={rest}
          guidance={step.kind === 'work' || step.kind === 'round' ? step.restGuidance : null}
          nextLabel={nextLabel}
          onAdjust={adjustRest}
          onDone={endRest}
          kidMode={kidMode}
        />
      )}
    </div>
  )
}

function ChecklistView({
  step,
  exerciseFor,
  setSubs,
  kidMode,
  logFor,
  onReps,
  bells,
  onBell,
}: {
  step: ChecklistStep
  exerciseFor: (itemKey: string, prescribed: string) => string
  setSubs: Dispatch<SetStateAction<Record<string, string>>>
  kidMode: boolean
  logFor: (e: Entry) => EntryLog
  onReps: (e: Entry, reps: number) => void
  bells: number[]
  onBell: (itemKey: string, bell: number) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Pill tone="blue">Warm-up</Pill>
      </div>
      <h2 className="text-3xl font-black kid:text-4xl">Warm-up</h2>
      <p className="-mt-2 text-slate-600 dark:text-slate-300">Easy pace. Tap one to see how, or to change the reps or weight. One tap when you're done with all of it.</p>
      {step.groups.map((g, gi) => (
        <Card key={gi} className="flex flex-col gap-2">
          {g.rounds > 1 && <p className="font-extrabold">{g.rounds} rounds of:</p>}
          <ul className="flex flex-col divide-y divide-slate-200 dark:divide-slate-800">
            {g.items.map((item, ii) => {
              const itemKey = `warmup-${gi}-${ii}`
              const exId = exerciseFor(itemKey, item.exerciseId)
              const options = exerciseOptions(item.exerciseId, kidMode)
              const entries = step.entries.filter((e) => e.itemKey === itemKey)
              const reps = item.reps !== undefined ? entries.map((e) => logFor(e).reps ?? item.reps!) : []
              const weight = isLoaded(exId) && entries.length ? (logFor(entries[0]).weight ?? 0) : null
              const changed = reps.some((r) => r !== item.reps)
              const shown = reps.length && reps.every((r) => r === reps[0]) ? { ...item, reps: reps[0] } : item
              return (
                <li key={itemKey} className="py-2">
                  <details>
                    <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2">
                      <span className="text-lg font-bold">{exerciseName(exId)}</span>
                      <span className="tabular text-right font-bold text-brand-700 dark:text-brand-500">
                        {item.sets && item.sets > 1 ? `${item.sets} × ` : ''}
                        {shown === item && changed ? reps.join(', ') + ' ' + (item.unit ?? 'reps') : targetText(shown)}
                        {item.perSide ? (item.sideNames ? ' each way' : ' / side') : ''}
                        {weight !== null && ` · ${weight === 0 ? 'no bell' : `${weight} lb`}`}
                        {changed && <span className="block text-xs font-normal text-slate-500">target {targetText(item)}</span>}
                      </span>
                    </summary>
                    <div className="mt-2 flex flex-col gap-2">
                      {item.reps !== undefined &&
                        entries.map((e, i) => (
                          <div key={e.id} className="flex items-center justify-between gap-3">
                            <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                              {entries.length > 1 ? `${e.sideLabel && e.side !== 'each' ? e.sideLabel : `Round ${i + 1}`}` : 'Did'}
                              {e.side === 'each' ? ` (${e.sideLabel})` : ''}
                            </span>
                            <RepsControl
                              name={exerciseName(exId)}
                              value={reps[i]}
                              label={item.unit === 'steps' ? 'steps' : 'reps'}
                              onChange={(v) => onReps(e, v)}
                            />
                          </div>
                        ))}
                      {weight !== null && (
                        <div>
                          <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">Weight</span>
                          <BellPicker bells={weightOptions(exId, bells)} value={weight} onChange={(v) => onBell(itemKey, v)} allowNone />
                        </div>
                      )}
                      {options.length > 1 && (
                        <select
                          className="min-h-11 rounded-xl border-2 border-slate-300 bg-white px-2 dark:border-slate-700 dark:bg-slate-900"
                          value={exId}
                          onChange={(e) => setSubs((s) => ({ ...s, [itemKey]: e.target.value }))}
                          aria-label="Swap exercise"
                        >
                          {options.map((id) => (
                            <option key={id} value={id}>
                              {exerciseName(id)}
                            </option>
                          ))}
                        </select>
                      )}
                      <VideoLink exerciseId={exId} compact />
                      <HowTo exerciseId={exId} kidMode={kidMode} />
                    </div>
                  </details>
                </li>
              )
            })}
          </ul>
        </Card>
      ))}
    </div>
  )
}

/** New personal records in this session, compared with every earlier session. */
function RecordsCard({ athleteId, logs, kidMode }: { athleteId: string; logs: SetLogInput[]; kidMode: boolean }) {
  const all = useAsync(() => listSessionsWithLogs(athleteId), [athleteId])
  const records = useMemo(() => (all.data ? personalRecords(logs, all.data, exerciseName) : []), [all.data, logs])
  if (all.error) return <ErrorBox error={all.error} onRetry={all.reload} title="Couldn't check for new records" />
  if (records.length === 0) return null
  return (
    <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950 dark:border-amber-500 dark:bg-amber-950/50 dark:text-amber-50">
      <p className="text-lg font-extrabold">{kidMode ? '🏆 You beat your record!' : `🏆 New record${records.length > 1 ? 's' : ''}`}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {records.map((r) => (
          <li key={r.exerciseId}>{r.message}</li>
        ))}
      </ul>
    </div>
  )
}

function SavedScreen({ athlete, kidMode, onDone }: { athlete: Athlete; kidMode: boolean; onDone: () => void }) {
  const sessionsQ = useAsync(() => listSessions(athlete.id), [athlete.id])
  const todayDate = today()
  const stats = sessionsQ.data ? athleteStats(sessionsQ.data, athlete) : null
  const week = sessionsQ.data && stats ? weekStatus(todayDate, athlete, sessionsQ.data, stats.firstSessionDate) : null
  const weeks = sessionsQ.data && stats ? weeklyStreak(todayDate, athlete, sessionsQ.data, stats.firstSessionDate) : 0
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-4 pb-10">
      <div className="text-center">
        <div className="text-6xl" aria-hidden>
          {kidMode ? '⭐' : '✅'}
        </div>
        <h1 className="mt-2 text-3xl font-black">{kidMode ? `Great job, ${athlete.name}!` : 'Session saved'}</h1>
        {kidMode && <p className="mt-1 text-lg">You earned a new star badge!</p>}
      </div>
      {sessionsQ.loading && <Spinner />}
      {sessionsQ.error && <ErrorBox error={sessionsQ.error} onRetry={sessionsQ.reload} title="Saved, but couldn't load your week" />}
      {week && (
        <Card className="text-center">
          <div className="text-4xl font-black tabular">
            {Math.min(week.done, week.goal)} of {week.goal}
          </div>
          <div className="font-semibold text-slate-600 dark:text-slate-300">workouts this week{weeks > 0 ? ` · 🔥 ${weeks}-week streak` : ''}</div>
        </Card>
      )}
      {kidMode && stats && <Badges sessionCount={stats.sessionDates.length} bestStreak={stats.bestStreak} />}
      <Button size="xl" block onClick={onDone}>
        Back to Today
      </Button>
    </main>
  )
}


/** Start screen: the reps and bell each lift will start at, changeable before starting. */
function BellsCard({
  kidMode,
  bells,
  lifts,
  onChange,
  onAll,
  onReps,
  warmup,
  onWarmupReps,
  onWarmupBell,
}: {
  kidMode: boolean
  bells: number[]
  lifts: { id: string; bell: number | null; isNew: boolean; reps: { value: number; perSide: boolean; unit: string } | null }[]
  onChange: (exerciseId: string, bell: number) => void
  onAll: (bell: number) => void
  onReps: (exerciseId: string, reps: number) => void
  warmup: { key: string; id: string; reps: number; label: string; bell: number | null }[]
  onWarmupReps: (itemKey: string, reps: number) => void
  onWarmupBell: (itemKey: string, bell: number) => void
}) {
  const [showAll, setShowAll] = useState(false)
  if (lifts.length === 0 && warmup.length === 0) return null
  const loadedCount = lifts.filter((l) => l.bell !== null).length
  return (
    <Card>
      <h2 className="font-extrabold">{kidMode ? 'Your reps and bells' : 'Reps and bells for this workout'}</h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Warm-ups start at their targets; main lifts at your numbers from last time. Change them here or during the workout. New reps apply to every set or round.
      </p>
      {warmup.length > 0 && (
        <>
          <h3 className="mt-3 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Warm-up</h3>
          <ul className="mt-1 flex flex-col divide-y divide-slate-200 dark:divide-slate-800">
            {warmup.map((w) => (
              <li key={w.key} className="flex flex-col gap-2 py-3">
                <span className="font-semibold">{exerciseName(w.id)}</span>
                <div className="flex items-center justify-between gap-3">
                  <RepsControl name={exerciseName(w.id)} value={w.reps} label={w.label} onChange={(v) => onWarmupReps(w.key, v)} />
                  {w.bell !== null && <BellSelect id={w.id} bells={bells} value={w.bell} onChange={(b) => onWarmupBell(w.key, b)} allowNone />}
                </div>
              </li>
            ))}
          </ul>
          {lifts.length > 0 && <h3 className="mt-4 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Main work</h3>}
        </>
      )}
      <ul className="mt-3 flex flex-col divide-y divide-slate-200 dark:divide-slate-800">
        {lifts.map((l) => (
          <li key={l.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
            <span className="font-semibold">
              {exerciseName(l.id)}
              {l.isNew && <span className="ml-1 text-xs font-normal text-slate-500">new</span>}
            </span>
            <div className="flex items-center justify-between gap-3">
              {l.reps ? (
                <RepsControl
                  name={exerciseName(l.id)}
                  value={l.reps.value}
                  label={`${l.reps.unit}${l.reps.perSide ? '/side' : ''}`}
                  onChange={(v) => onReps(l.id, v)}
                />
              ) : (
                <span />
              )}
              {l.bell !== null && (
                <BellSelect id={l.id} bells={bells} value={l.bell} onChange={(b) => onChange(l.id, b)} />
              )}
            </div>
          </li>
        ))}
      </ul>
      {loadedCount > 1 && (
        <div className="mt-3">
          {showAll ? (
            <>
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Put every lift on:</p>
              <BellPicker
                bells={bells}
                value={-1}
                onChange={(b) => {
                  onAll(b)
                  setShowAll(false)
                }}
              />
            </>
          ) : (
            <button type="button" className="text-sm font-semibold text-brand-700 underline dark:text-brand-500" onClick={() => setShowAll(true)}>
              Same bell for everything…
            </button>
          )}
        </div>
      )}
    </Card>
  )
}

function BellSelect({ id, bells, value, onChange, allowNone }: { id: string; bells: number[]; value: number; onChange: (bell: number) => void; allowNone?: boolean }) {
  return (
    <select
      aria-label={`Bell for ${exerciseName(id)}`}
      className="tabular min-h-11 rounded-xl border-2 border-slate-300 bg-white px-2 font-bold dark:border-slate-700 dark:bg-slate-900"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {[...new Set([...(allowNone ? [0] : []), ...weightOptions(id, bells), value])]
        .sort((a, b) => a - b)
        .map((b) => (
          <option key={b} value={b}>
            {b === 0 ? 'No bell' : `${b} lb${usesTwoBells(id) ? ' total' : ''}`}
          </option>
        ))}
    </select>
  )
}

/** Compact − n + control for the start screen. */
function RepsControl({ name, value, label, onChange }: { name: string; value: number; label: string; onChange: (v: number) => void }) {
  const btn =
    'flex size-11 items-center justify-center rounded-xl border-2 border-slate-300 text-2xl font-bold active:bg-slate-100 dark:border-slate-700 dark:active:bg-slate-800'
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={btn} aria-label={`Fewer reps for ${name}`} onClick={() => onChange(Math.max(1, value - 1))}>
        −
      </button>
      <span className="tabular min-w-[4.5rem] text-center" aria-live="polite">
        <span className="text-xl font-extrabold">{value}</span> <span className="text-sm text-slate-500">{label}</span>
      </span>
      <button type="button" className={btn} aria-label={`More reps for ${name}`} onClick={() => onChange(Math.min(200, value + 1))}>
        +
      </button>
    </div>
  )
}

import { workoutName } from '../content'
import type { RestState } from '../pages/player/RestOverlay'
import type { EntryLog, PlanOverrides } from './plan'

/** Everything the player needs to pick a workout up where it stopped. Kept in the cloud, never on the phone. */
export interface DraftState {
  v: 1
  phase: 'running' | 'finish'
  /** Last time this workout was open on screen (ms). */
  lastActiveAt: number
  /** Time away that doesn't count as training (ms). */
  pausedMs: number
  endedAt: number | null
  overrides: PlanOverrides
  applied: string[]
  sessionBell: number
  subs: Record<string, string>
  logs: Record<string, EntryLog>
  emomReps: Record<string, number[]>
  emomReached: Record<string, number>
  index: number
  rest: (RestState & { entryId: string; unitKey: string | null; nextIndex: number }) | null
  bellByExercise: Record<string, number>
  repsByExercise: Record<string, number>
  warmupReps: Record<string, number>
  /** Bell per warm-up item (0 = none). Missing in drafts from before it could be picked. */
  warmupBells?: Record<string, number>
}

export interface SessionDraft {
  athlete_id: string
  household_id: string
  /** The id the finished session will get, so saving twice can't make two sessions. */
  session_id: string
  workout_id: string
  started_at: string
  state: DraftState
}

/** A short gap (a reload, a quick message) still counts as workout time; a longer one doesn't. */
export const AWAY_LIMIT_MS = 10 * 60_000

export function pausedAfterResume(state: Pick<DraftState, 'phase' | 'lastActiveAt' | 'pausedMs'>, now: number): number {
  const away = now - state.lastActiveAt
  return state.phase === 'running' && away > AWAY_LIMIT_MS ? state.pausedMs + away : state.pausedMs
}

export function elapsedMs(startedAt: number, pausedMs: number, now: number): number {
  return Math.max(0, now - startedAt - pausedMs)
}

export function draftSummary(d: SessionDraft): { name: string; done: number } {
  return { name: workoutName(d.workout_id), done: Object.values(d.state.logs).filter((l) => l.done).length }
}

export type DraftStatus = 'saved' | 'failed'

/**
 * Sends drafts one at a time, newest wins. A failed save is kept and retried,
 * so a dropout mid-workout catches up by itself.
 */
export class DraftWriter {
  private pending: SessionDraft | null = null
  private inflight: Promise<void> | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private stopped = false
  private retry = true
  private readonly save: (d: SessionDraft) => Promise<void>
  private readonly onStatus: (s: DraftStatus) => void
  private readonly delayMs: number
  private readonly retryMs: number

  constructor(save: (d: SessionDraft) => Promise<void>, onStatus: (s: DraftStatus) => void, delayMs = 400, retryMs = 10_000) {
    this.save = save
    this.onStatus = onStatus
    this.delayMs = delayMs
    this.retryMs = retryMs
  }

  queue(d: SessionDraft): void {
    if (this.stopped) return
    this.pending = d
    if (!this.inflight) this.schedule(this.delayMs)
  }

  /** Send whatever is waiting now. Never throws. */
  flush(): Promise<void> {
    this.clearTimer()
    this.inflight ??= this.drain().finally(() => {
      this.inflight = null
    })
    return this.inflight
  }

  /** The screen is closing: one last try, no retries after it. */
  close(): void {
    this.retry = false
    void this.flush()
  }

  /** The workout was saved or discarded: send nothing more, and wait out a save already on its way. */
  async stop(): Promise<void> {
    this.stopped = true
    this.pending = null
    this.clearTimer()
    await this.inflight
  }

  private async drain(): Promise<void> {
    while (this.pending && !this.stopped) {
      const d = this.pending
      this.pending = null
      try {
        await this.save(d)
        if (!this.stopped) this.onStatus('saved')
      } catch {
        if (this.stopped) return
        this.pending ??= d
        this.onStatus('failed')
        if (this.retry) this.schedule(this.retryMs)
        return
      }
    }
  }

  private schedule(ms: number): void {
    this.clearTimer()
    this.timer = setTimeout(() => void this.flush(), ms)
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }
}

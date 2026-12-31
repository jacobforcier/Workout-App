import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AWAY_LIMIT_MS, DraftWriter, elapsedMs, pausedAfterResume, type SessionDraft } from './draft'

const draft = (index: number) => ({ session_id: 's', state: { index } }) as unknown as SessionDraft

describe('time away', () => {
  const state = { phase: 'running' as const, lastActiveAt: 1_000_000, pausedMs: 5_000 }
  it('counts a short gap as workout time', () => {
    expect(pausedAfterResume(state, state.lastActiveAt + AWAY_LIMIT_MS)).toBe(5_000)
  })
  it('leaves a long gap out', () => {
    const now = state.lastActiveAt + 3 * 3_600_000
    expect(elapsedMs(state.lastActiveAt - 600_000, pausedAfterResume(state, now), now)).toBe(595_000)
  })
  it('ignores time on the finish screen', () => {
    expect(pausedAfterResume({ ...state, phase: 'finish' }, state.lastActiveAt + 9e7)).toBe(5_000)
  })
})

describe('DraftWriter', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('sends only the newest of several quick changes', async () => {
    const save = vi.fn(async (_d: SessionDraft) => {})
    const w = new DraftWriter(save, () => {})
    w.queue(draft(1))
    w.queue(draft(2))
    await vi.advanceTimersByTimeAsync(500)
    expect(save.mock.calls.map(([d]) => d.state.index)).toEqual([2])
  })

  it('keeps a failed save and retries it', async () => {
    const save = vi.fn(async (_d: SessionDraft) => {}).mockRejectedValueOnce(new Error('offline'))
    const status: string[] = []
    const w = new DraftWriter(save, (s) => status.push(s))
    w.queue(draft(1))
    await vi.advanceTimersByTimeAsync(500)
    expect(status).toEqual(['failed'])
    await vi.advanceTimersByTimeAsync(10_000)
    expect(status).toEqual(['failed', 'saved'])
  })

  it('sends a change made while another save is on its way', async () => {
    let release = () => {}
    const sent: number[] = []
    const w = new DraftWriter(async (d) => {
      sent.push(d.state.index)
      if (sent.length === 1) await new Promise<void>((r) => (release = r))
    }, () => {})
    w.queue(draft(1))
    await vi.advanceTimersByTimeAsync(500)
    w.queue(draft(2))
    release()
    await vi.advanceTimersByTimeAsync(500)
    expect(sent).toEqual([1, 2])
  })

  it('sends nothing after stop, and waits for the save already on its way', async () => {
    let release = () => {}
    const save = vi.fn((_d: SessionDraft) => new Promise<void>((r) => (release = r)))
    const w = new DraftWriter(save, () => {})
    w.queue(draft(1))
    await vi.advanceTimersByTimeAsync(500)
    w.queue(draft(2))
    let stopped = false
    const done = w.stop().then(() => (stopped = true))
    await Promise.resolve()
    expect(stopped).toBe(false)
    release()
    await done
    w.queue(draft(3))
    await vi.advanceTimersByTimeAsync(20_000)
    expect(save).toHaveBeenCalledTimes(1)
  })
})

import { useEffect, useRef } from 'react'
import { Button } from '../../components/ui'

export default function LeaveDialog({
  backedUp,
  kidMode,
  onStay,
  onLeave,
  onDiscard,
}: {
  backedUp: boolean
  kidMode: boolean
  onStay: () => void
  onLeave: () => void
  onDiscard: () => void
}) {
  const stayRef = useRef<HTMLDivElement>(null)
  useEffect(() => stayRef.current?.focus(), [])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        ref={stayRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Leave this workout?"
        onKeyDown={(e) => e.key === 'Escape' && onStay()}
        className="flex w-full max-w-xl flex-col gap-3 rounded-2xl bg-white p-4 outline-none dark:bg-slate-900"
      >
        <h2 className="text-xl font-extrabold">Leave this workout?</h2>
        <p className="text-slate-700 dark:text-slate-300">
          {backedUp
            ? 'Your sets are saved. You can pick up where you left off from Today.'
            : "Your latest sets aren't backed up because there's no connection. If you leave now, you could lose them."}
        </p>
        <Button size="lg" block onClick={onStay}>
          Keep going
        </Button>
        <Button size="lg" variant="secondary" block onClick={onLeave}>
          {backedUp ? 'Leave and finish later' : 'Leave anyway'}
        </Button>
        {!kidMode && (
          <Button variant="ghost" block className="!text-red-700 dark:!text-red-300" onClick={onDiscard}>
            Discard workout
          </Button>
        )}
      </div>
    </div>
  )
}

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { exerciseName } from '../content'
import { demoUrl } from '../content/demos'

/** Full-screen 3D demo on top of the current page, so a workout and its timers keep running behind it. */
export default function DemoOverlay({ exerciseId, onClose }: { exerciseId: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const before = document.activeElement
    const overflow = document.body.style.overflow
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKey)
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${exerciseName(exerciseId)}: 3D demo`}
      className="fixed inset-0 z-50 flex flex-col bg-white pt-[env(safe-area-inset-top)] dark:bg-slate-950"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <span className="pl-1 font-bold">3D demo</span>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-xl bg-slate-950 px-5 font-bold text-white dark:bg-chalk dark:text-slate-950"
        >
          Close
        </button>
      </div>
      <iframe src={demoUrl(exerciseId)} title={`${exerciseName(exerciseId)} in 3D`} className="min-h-0 w-full flex-1 border-0" />
    </div>,
    document.body,
  )
}

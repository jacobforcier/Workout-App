import { useId } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { getExercise } from '../content'
import { hasDemo } from '../content/demos'
import DemoOverlay from './DemoOverlay'

/**
 * How to see an exercise done: the 3D demo first, with the YouTube tutorial as
 * a backup. Neither one leaves an in-progress workout: the demo opens on top of
 * it, and the video opens in YouTube (a new tab/app). The open demo is a step in
 * the browser history, so swiping back closes the demo and not the workout.
 */
export default function VideoLink({ exerciseId, compact = false }: { exerciseId: string; compact?: boolean }) {
  const id = useId()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as { demo?: string } | null
  const open = state?.demo === id
  const exercise = getExercise(exerciseId)
  if (!exercise) return null
  const demo = hasDemo(exercise.id)
  if (!demo && !exercise.videoUrl) return null
  const size = compact ? 'min-h-12 p-2' : 'min-h-14 p-3'

  if (!demo) {
    return (
      <a
        href={exercise.videoUrl!}
        target="_blank"
        rel="noopener noreferrer"
        className={`flex items-center gap-3 rounded-2xl border-2 border-red-200 bg-red-50 text-red-950 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-50 ${size}`}
      >
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-lg text-white">
          ▶
        </span>
        <span className="min-w-0">
          <span className="block font-bold">Watch how (YouTube)</span>
          {!compact && exercise.videoTitle && <span className="block truncate text-sm opacity-80">{exercise.videoTitle}</span>}
        </span>
      </a>
    )
  }

  return (
    <div className="flex items-stretch gap-2">
      <button
        type="button"
        onClick={() => navigate(location, { state: { ...state, demo: id } })}
        className={`flex min-w-0 flex-1 items-center gap-3 rounded-2xl border-2 border-brand-500/40 bg-brand-50 text-left text-slate-950 hover:bg-brand-100 dark:border-brand-500/50 dark:bg-brand-500/10 dark:text-slate-50 dark:hover:bg-brand-500/20 ${size}`}
      >
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-sm font-black text-white">
          3D
        </span>
        <span className="min-w-0">
          <span className="block font-bold">See it in 3D</span>
          {!compact && <span className="block text-sm opacity-80">Turn it, slow it down, compare mistakes</span>}
        </span>
      </button>
      {exercise.videoUrl && (
        <a
          href={exercise.videoUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${exercise.name} video on YouTube`}
          className={`flex shrink-0 items-center rounded-2xl border-2 border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ${compact ? 'min-h-12' : 'min-h-14'}`}
        >
          <span aria-hidden>▶&nbsp;</span>YouTube
        </a>
      )}
      {open && <DemoOverlay exerciseId={exercise.id} onClose={() => navigate(-1)} />}
    </div>
  )
}

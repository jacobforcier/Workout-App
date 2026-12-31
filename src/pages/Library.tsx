import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Card, inputClass, PageTitle, Pill, Toggle } from '../components/ui'
import { exerciseName, exercises, workouts, type Workout } from '../content'
import { MUSCLES } from '../lib/analysis'
import { matches } from '../lib/search'
import { useApp } from '../state/AppContext'

/** What a workout can be found by: its name, summary, and the moves in it. */
const searchText = new Map(
  workouts.map((w) => [w.id, [w.name, w.summary, ...[...w.warmup, ...w.main].flatMap((b) => b.items.map((i) => exerciseName(i.exerciseId)))].join(' ')]),
)
const muscleLabel = (id: string | undefined) => MUSCLES.find((m) => m.id === id)?.label

export default function Library() {
  const { kidMode, activeAthlete } = useApp()
  // Kept in the address, so coming back from a workout or exercise shows the same list.
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'exercises' ? 'exercises' : 'workouts'
  const search = params.get('q') ?? ''
  const muscle = params.get('muscle') ?? ''
  const kidSafeOnly = params.get('kids') === '1'
  const set = (patch: Record<string, string>) => {
    const next = { tab, q: search, muscle, kids: kidSafeOnly ? '1' : '', ...patch }
    setParams(Object.fromEntries(Object.entries(next).filter(([k, v]) => v && !(k === 'tab' && v === 'workouts'))), { replace: true })
  }
  const kids = kidMode || kidSafeOnly
  const term = search.trim()

  const plan = useMemo(() => new Set(activeAthlete?.custom_rotation ?? []), [activeAthlete])
  const found = workouts.filter((w) => (!kids || w.kidSafe) && matches(searchText.get(w.id) ?? '', term))
  const current = found.filter((w) => !w.archived).sort((a, b) => Number(plan.has(b.id)) - Number(plan.has(a.id)))
  const older = found.filter((w) => w.archived)
  const es = exercises
    .filter((e) => (!kids || e.kidSafe) && (!muscle || (muscle === 'none' ? !e.muscle : e.muscle === muscle)) && matches(`${e.name} ${e.category} ${muscleLabel(e.muscle) ?? ''}`, term))
    .sort((a, b) => a.name.localeCompare(b.name))

  const workoutCard = (w: Workout) => (
    <li key={w.id}>
      <Link to={`/library/workout/${w.id}`} className="block">
        <Card className="hover:border-brand-500">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-lg font-extrabold">{w.name}</h2>
            {plan.has(w.id) ? <Pill tone="brand">In your plan</Pill> : w.kidSafe && <Pill tone="green">Kid-safe</Pill>}
          </div>
          <p className="mt-1 text-slate-700 dark:text-slate-300">{w.summary}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Pill>~{w.estimatedMinutes} min</Pill>
            <Pill>{w.level}</Pill>
          </div>
        </Card>
      </Link>
    </li>
  )
  const count = tab === 'workouts' ? found.length : es.length

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub={kidMode ? 'Workouts and moves for you.' : 'Every workout and exercise, with full instructions.'}>Library</PageTitle>

      <input
        className={inputClass}
        type="search"
        placeholder={tab === 'workouts' ? 'Search workouts or moves in them' : 'Search exercises'}
        aria-label="Search the library"
        value={search}
        onChange={(e) => set({ q: e.target.value })}
      />

      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist">
        {(['workouts', 'exercises'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => set({ tab: t })}
            className={`min-h-11 rounded-xl font-bold capitalize ${tab === t ? 'bg-white shadow dark:bg-slate-950' : 'text-slate-600 dark:text-slate-300'}`}
          >
            {t}
            {term && ` (${t === 'workouts' ? found.length : es.length})`}
          </button>
        ))}
      </div>

      {tab === 'exercises' && (
        <select className={inputClass} aria-label="Muscle" value={muscle} onChange={(e) => set({ muscle: e.target.value })}>
          <option value="">All muscles</option>
          {MUSCLES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
          <option value="none">Warm-up and mobility</option>
        </select>
      )}

      {!kidMode && <Toggle label="Kid-safe only" checked={kidSafeOnly} onChange={(v) => set({ kids: v ? '1' : '' })} />}

      {count === 0 && <p className="text-center text-slate-600 dark:text-slate-400">Nothing matches{term ? ` “${term}”` : ''}.</p>}

      {tab === 'workouts' ? (
        <>
          <ul className="flex flex-col gap-3">{current.map(workoutCard)}</ul>
          {older.length > 0 && (
            <details open={term !== '' && current.length === 0 ? true : undefined}>
              <summary className="cursor-pointer py-3 font-bold text-slate-700 dark:text-slate-300">Older workouts ({older.length})</summary>
              <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">Replaced by newer versions, or not used anymore. Your history with them is safe.</p>
              <ul className="flex flex-col gap-3">{older.map(workoutCard)}</ul>
            </details>
          )}
        </>
      ) : (
        es.length > 0 && (
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {es.map((e) => (
              <li key={e.id}>
                <Link to={`/library/exercise/${e.id}`} className="flex min-h-14 items-center justify-between gap-2 px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-900">
                  <span>
                    <span className="block font-bold">{e.name}</span>
                    <span className="text-sm text-slate-600 dark:text-slate-400">{muscleLabel(e.muscle) ?? <span className="capitalize">{e.category}</span>}</span>
                  </span>
                  {e.kidSafe && <Pill tone="green">Kid-safe</Pill>}
                </Link>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  )
}

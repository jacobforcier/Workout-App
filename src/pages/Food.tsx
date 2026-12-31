import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button, Card, ErrorBox, PageTitle, Spinner } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { getNutritionTargets, listMealEntries, setMealEntryStatus } from '../lib/api'
import { addDays, formatDate, today } from '../lib/dates'
import { groupBySlot, sumMacros, summarizeDay } from '../lib/nutrition'
import type { Athlete, MealEntry, MealSlot, MealStatus } from '../lib/types'
import { useApp } from '../state/AppContext'
import Bar from './food/Bar'
import { useOwnAthlete } from './food/useOwnAthlete'
import WeekView from './food/WeekView'

export default function Food() {
  const { athletesReady } = useApp()
  const own = useOwnAthlete()
  if (!own) {
    return !athletesReady ? (
      <Spinner />
    ) : (
      <Card>
        <p>
          Your food log is tied to your own profile, and this account isn't linked to one yet. Link it on the{' '}
          <Link className="underline" to="/family">
            Family
          </Link>{' '}
          screen.
        </p>
      </Card>
    )
  }
  return <FoodFor key={own.id} athlete={own} />
}

const round = (n: number) => Math.round(n)

function FoodFor({ athlete }: { athlete: Athlete }) {
  const todayDate = today()
  // The day lives in the address, so coming back from adding or editing lands on the same day.
  const [params, setParams] = useSearchParams()
  const asked = params.get('day') ?? ''
  const day = /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : todayDate
  const week = params.get('view') === 'week'
  const show = (d: string, view: 'day' | 'week' = 'day') => setParams({ ...(d === todayDate ? {} : { day: d }), ...(view === 'week' ? { view } : {}) }, { replace: true })
  const setDay = (d: string) => show(d)
  const targetsQ = useAsync(() => getNutritionTargets(athlete.id), [athlete.id])
  const entriesQ = useAsync(() => listMealEntries(athlete.id, day), [athlete.id, day])
  const [saving, setSaving] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<Error | null>(null)

  const targets = targetsQ.data ?? null
  const entries = entriesQ.data ?? []
  const summary = summarizeDay(entries, targets)
  const isToday = day === todayDate

  const addLink = (meal?: MealSlot) => `/food/add?day=${day}${meal ? `&meal=${meal}` : ''}`
  const unticked = entries.filter((e) => e.status === 'planned')

  async function mark(list: MealEntry[], status: MealStatus) {
    setSaving(list.length === 1 ? list[0].id : 'all')
    setSaveError(null)
    try {
      await setMealEntryStatus(
        list.map((e) => e.id),
        status,
      )
      entriesQ.reload()
    } catch (err) {
      setSaveError(err as Error)
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <PageTitle sub={`${athlete.name}\u2019s meals. Only you can see these.`}>Food</PageTitle>
        <Link to="/food/recipes" className="mt-1 shrink-0 rounded-2xl bg-slate-100 px-4 py-2 font-semibold dark:bg-slate-800">
          📖 Recipes
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-900" role="group" aria-label="View">
        {(['day', 'week'] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={week === (v === 'week')}
            onClick={() => show(day, v)}
            className={`min-h-11 rounded-xl font-semibold capitalize ${week === (v === 'week') ? 'bg-slate-950 text-white dark:bg-chalk dark:text-slate-950' : 'text-slate-700 dark:text-slate-300'}`}
          >
            {v}
          </button>
        ))}
      </div>

      {week && targetsQ.data !== undefined && <WeekView athlete={athlete} day={day} targets={targets} onDay={(d) => show(d, 'week')} onPick={(d) => show(d)} />}

      {!week && <div className="flex items-center justify-between gap-2">
        <Button variant="secondary" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}>
          ←
        </Button>
        <div className="text-center">
          <p className="font-bold">{isToday ? 'Today' : formatDate(day, { weekday: 'long' })}</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">{formatDate(day, { month: 'long', day: 'numeric' })}</p>
        </div>
        <Button variant="secondary" aria-label="Next day" onClick={() => setDay(addDays(day, 1))}>
          →
        </Button>
      </div>}

      {targetsQ.error && <ErrorBox error={targetsQ.error} onRetry={targetsQ.reload} />}
      {entriesQ.error && <ErrorBox error={entriesQ.error} onRetry={entriesQ.reload} />}
      {saveError && <ErrorBox error={saveError} title="Couldn't save that" />}

      {week ? null : entriesQ.loading && entriesQ.data?.[0]?.eaten_on !== day ? (
        <Spinner />
      ) : (
        <>
          <Card>
            <div className="flex flex-col gap-3">
              <Bar label="Calories" eaten={summary.eaten.kcal} planned={summary.planned.kcal} target={targets?.kcal} unit="kcal" />
              <Bar label="Protein" eaten={summary.eaten.protein_g} planned={summary.planned.protein_g} target={targets?.protein_g} unit="g" />
              <Bar label="Fiber" eaten={summary.eaten.fiber_g} planned={summary.planned.fiber_g} target={targets?.fiber_g ?? undefined} unit="g" />
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
              <Stat
                label={summary.overBy > 0 ? 'Over target' : 'Flex left'}
                value={summary.flexLeft === null ? '—' : `${summary.overBy > 0 ? summary.overBy : summary.flexLeft} kcal`}
                tone={summary.overBy > 0 ? 'warn' : 'ok'}
              />
              <Stat label="Fat" value={`${round(summary.planned.fat_g)} g`} />
              <Stat label="Carbs" value={`${round(summary.planned.carbs_g)} g`} />
            </dl>
            {targets?.window_start && targets.window_end && (
              <p className="mt-3 text-center text-sm text-slate-600 dark:text-slate-400">
                Eating window {targets.window_start.slice(0, 5)}–{targets.window_end.slice(0, 5)}
              </p>
            )}
          </Card>

          {day < todayDate && unticked.length > 0 && (
            <div role="note" className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-3 text-amber-950 dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-100">
              <p className="font-bold">
                {unticked.length} {unticked.length === 1 ? 'food was' : 'foods were'} never ticked off.
              </p>
              <p>This day won't count in your weekly average until you sort {unticked.length === 1 ? 'it' : 'them'} out.</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button variant="secondary" disabled={saving !== null} onClick={() => void mark(unticked, 'eaten')}>
                  Ate {unticked.length === 1 ? 'it' : 'them all'}
                </Button>
                <Button variant="secondary" disabled={saving !== null} onClick={() => void mark(unticked, 'skipped')}>
                  Skipped {unticked.length === 1 ? 'it' : 'them all'}
                </Button>
              </div>
            </div>
          )}

          <Link to={addLink()} className="flex min-h-14 items-center justify-center rounded-2xl bg-brand-600 text-lg font-semibold text-white hover:bg-brand-700">
            ＋ Add food
          </Link>

          {entries.length === 0 ? (
            <Card>
              <p className="text-slate-700 dark:text-slate-300">
                Nothing here yet. Add food above, or tell Claude what you ate or ask it to plan the day.
              </p>
            </Card>
          ) : (
            groupBySlot(entries).map((g) => {
              const t = sumMacros(g.entries.filter((e) => e.status !== 'skipped'))
              return (
                <Card key={g.slot}>
                  <div className="mb-2 flex items-baseline justify-between">
                    <h2 className="text-lg font-bold">{g.label}</h2>
                    <span className="text-sm text-slate-600 dark:text-slate-400">
                      {round(t.kcal)} kcal · {round(t.protein_g)} g protein
                    </span>
                  </div>
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {g.entries.map((e) => (
                      <li key={e.id} className="flex items-center gap-3 py-2">
                        <button
                          type="button"
                          onClick={() => void mark([e], e.status === 'eaten' ? 'planned' : 'eaten')}
                          disabled={saving !== null}
                          aria-pressed={e.status === 'eaten'}
                          aria-label={e.status === 'eaten' ? `Mark ${e.name} as not eaten` : `Mark ${e.name} as eaten`}
                          className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold ${
                            e.status === 'eaten'
                              ? 'border-brand-600 bg-brand-600 text-white'
                              : 'border-slate-300 text-transparent dark:border-slate-600'
                          }`}
                        >
                          ✓
                        </button>
                        <Link to={`/food/edit/${e.id}`} aria-label={`Edit ${e.name}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <div className={`min-w-0 flex-1 ${e.status === 'skipped' ? 'line-through opacity-50' : ''}`}>
                          <p className="font-medium">{e.name}</p>
                          {(e.amount_label || e.notes) && (
                            <p className="text-sm text-slate-600 dark:text-slate-400">{[e.amount_label, e.notes].filter(Boolean).join(' · ')}</p>
                          )}
                        </div>
                        <div className="shrink-0 text-right text-sm">
                          <p className="font-semibold">{round(e.kcal)}</p>
                          <p className="text-slate-600 dark:text-slate-400">{round(e.protein_g)} g</p>
                        </div>
                        <span aria-hidden className="text-slate-400">›</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link to={addLink(g.slot)} className="mt-1 flex min-h-11 items-center justify-center rounded-2xl bg-slate-100 font-semibold dark:bg-slate-800">
                    ＋ Add to {g.label}
                  </Link>
                </Card>
              )
            })
          )}
        </>
      )}
    </div>
  )
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'ok' | 'warn' }) {
  return (
    <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
      <dt className="text-xs text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className={`font-bold ${tone === 'warn' ? 'text-red-700 dark:text-red-400' : ''}`}>{value}</dd>
      {sub && <dd className="text-xs text-slate-600 dark:text-slate-400">{sub}</dd>}
    </div>
  )
}

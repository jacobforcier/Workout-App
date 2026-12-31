import { Button, Card, ErrorBox, Spinner } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { listMealEntriesBetween } from '../../lib/api'
import { addDays, formatDate, startOfWeek, today } from '../../lib/dates'
import { nutritionWeek, type NutritionDay } from '../../lib/nutrition'
import type { Athlete, NutritionTargets } from '../../lib/types'
import Bar from './Bar'

const why = (d: NutritionDay): string | null =>
  d.state === 'unticked' ? `${d.unticked} not ticked off` : d.state === 'partial' ? 'Looks half logged' : d.state === 'none' ? 'Nothing logged' : d.state === 'today' ? 'Today, so far' : null

export default function WeekView({ athlete, day, targets, onDay, onPick }: { athlete: Athlete; day: string; targets: NutritionTargets | null; onDay: (day: string) => void; onPick: (day: string) => void }) {
  const todayDate = today()
  const start = startOfWeek(day)
  const q = useAsync(() => listMealEntriesBetween(athlete.id, addDays(start, -7), addDays(start, 6)), [athlete.id, start])
  const nav = (
    <div className="flex items-center justify-between gap-2">
      <Button variant="secondary" aria-label="Previous week" onClick={() => onDay(addDays(start, -7))}>
        ←
      </Button>
      <div className="text-center">
        <p className="font-bold">{start === startOfWeek(todayDate) ? 'This week' : 'Week of'}</p>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {formatDate(start)} – {formatDate(addDays(start, 6))}
        </p>
      </div>
      <Button variant="secondary" aria-label="Next week" disabled={start >= startOfWeek(todayDate)} onClick={() => onDay(addDays(start, 7))}>
        →
      </Button>
    </div>
  )
  if (q.error) return <>{nav}<ErrorBox error={q.error} onRetry={q.reload} title="Couldn't load the week" /></>
  if (!q.data || q.loading) return <>{nav}<Spinner /></>

  const week = nutritionWeek(q.data, start, todayDate, targets)
  const before = nutritionWeek(q.data, addDays(start, -7), todayDate, targets)
  const a = week.average
  const max = Math.max(targets?.kcal ?? 0, ...week.days.map((d) => d.eaten.kcal), 1)
  const left = week.days.filter((d) => d.state === 'unticked')
  const diff = (now: number, then: number, unit: string) => {
    const n = Math.round(now) - Math.round(then)
    return n === 0 ? `same ${unit === 'kcal' ? 'calories' : 'protein'}` : `${Math.abs(n)} ${unit} ${n > 0 ? 'more' : 'less'}`
  }
  return (
    <>
      {nav}
      <Card>
        <h2 className="text-lg font-bold">Daily average</h2>
        {a ? (
          <>
            <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
              From {week.counted} complete {week.counted === 1 ? 'day' : 'days'}
              {targets ? `. Protein goal hit on ${week.proteinDays} of ${week.counted}.` : '.'}
            </p>
            <div className="flex flex-col gap-3">
              <Bar label="Calories" eaten={a.kcal} target={targets?.kcal} unit="kcal" />
              <Bar label="Protein" eaten={a.protein_g} target={targets?.protein_g} unit="g" />
              <Bar label="Fiber" eaten={a.fiber_g} target={targets?.fiber_g ?? undefined} unit="g" />
            </div>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
              Fat {Math.round(a.fat_g)} g · Carbs {Math.round(a.carbs_g)} g
              {before.average && ` · Compared with the week before: ${diff(a.kcal, before.average.kcal, 'kcal')}, ${diff(a.protein_g, before.average.protein_g, 'g protein')}`}
            </p>
          </>
        ) : (
          <p className="mt-1 text-slate-700 dark:text-slate-300">No complete days yet. A day counts once it's over and everything is ticked off or skipped.</p>
        )}
      </Card>

      {left.length > 0 && (
        <p role="note" className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-3 text-amber-950 dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-100">
          {left.length} {left.length === 1 ? 'day has' : 'days have'} food that was never ticked off, so {left.length === 1 ? "it isn't" : "they aren't"} in the average. Tap a day to fix it.
        </p>
      )}

      <Card>
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {week.days.map((d) => (
            <li key={d.date}>
              <button type="button" onClick={() => onPick(d.date)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                <span className="w-16 shrink-0">
                  <span className="block font-bold">{formatDate(d.date, { weekday: 'short' })}</span>
                  <span className="block text-sm text-slate-600 dark:text-slate-400">{formatDate(d.date)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <span className={`block h-full rounded-full ${d.state === 'counted' ? 'bg-brand-600' : 'bg-slate-400 dark:bg-slate-600'}`} style={{ width: `${(d.eaten.kcal / max) * 100}%` }} />
                  </span>
                  {why(d) && <span className="mt-1 block text-sm text-slate-600 dark:text-slate-400">{why(d)}</span>}
                </span>
                <span className="tabular w-20 shrink-0 text-right text-sm">
                  {d.eaten.kcal > 0 && (
                    <>
                      <span className="block font-semibold">{Math.round(d.eaten.kcal)} kcal</span>
                      <span className="block text-slate-600 dark:text-slate-400">
                        {Math.round(d.eaten.protein_g)} g{targets && Math.round(d.eaten.protein_g) >= targets.protein_g ? ' ✓' : ''}
                      </span>
                    </>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-right text-sm text-slate-600 dark:text-slate-400">Calories and protein eaten</p>
      </Card>
    </>
  )
}

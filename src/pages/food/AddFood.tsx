import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button, Card, ErrorBox, Field, inputClass, PageTitle, Spinner, Toggle } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { addMealEntries, getNutritionTargets, listFoods, listMealEntriesBetween, listRecipes } from '../../lib/api'
import { addDays, formatDate, today } from '../../lib/dates'
import {
  entryFromPick,
  lastMeal,
  MEAL_SLOTS,
  mealForHour,
  nextPosition,
  pickFromEntry,
  pickFromFood,
  pickFromRecipe,
  scalePick,
  summarizeDay,
  sumMacros,
  usualFoods,
  type Pick,
} from '../../lib/nutrition'
import { matches } from '../../lib/search'
import type { Athlete, MealSlot } from '../../lib/types'
import Amount from './Amount'
import NumberFields, { readNumbers } from './NumberFields'
import { useOwnAthlete } from './useOwnAthlete'

const LOOK_BACK = 45
const USUAL = 12

export default function AddFood() {
  const own = useOwnAthlete()
  return own ? <Add key={own.id} athlete={own} /> : <Spinner />
}

function Add({ athlete }: { athlete: Athlete }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const todayDate = today()
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.get('day') ?? '') ? params.get('day')! : todayDate
  const [meal, setMeal] = useState<MealSlot>(MEAL_SLOTS.find((m) => m.slot === params.get('meal'))?.slot ?? mealForHour(new Date().getHours()))
  const [eaten, setEaten] = useState(day <= todayDate)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [byHand, setByHand] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [added, setAdded] = useState<string | null>(null)

  const entriesQ = useAsync(() => listMealEntriesBetween(athlete.id, addDays(day, -LOOK_BACK), day), [athlete.id, day])
  const foodsQ = useAsync(() => listFoods(athlete.household_id), [athlete.household_id])
  const recipesQ = useAsync(() => listRecipes(athlete.household_id), [athlete.household_id])
  const targetsQ = useAsync(() => getNutritionTargets(athlete.id), [athlete.id])

  const entries = useMemo(() => entriesQ.data ?? [], [entriesQ.data])
  const dayEntries = entries.filter((e) => e.eaten_on === day)
  const usual = useMemo(() => usualFoods(entries), [entries])
  const again = lastMeal(entries, meal, day)
  const mealLabel = MEAL_SLOTS.find((m) => m.slot === meal)!.label

  const term = search.trim()
  const usualShown = term ? usual.filter((p) => matches(p.name, term)).slice(0, 20) : usual.slice(0, USUAL)
  const known = new Set(usual.map((p) => p.name.toLowerCase()))
  const foods = term ? (foodsQ.data ?? []).filter((f) => !known.has(f.name.toLowerCase()) && matches(`${f.name} ${f.brand ?? ''}`, term)).map(pickFromFood) : []
  const recipes = (term ? (recipesQ.data ?? []).filter((r) => matches(r.name, term)) : []).map(pickFromRecipe).filter((p) => p !== null)

  const add = async (picks: Pick[], done: string) => {
    setBusy(true)
    setError(null)
    setAdded(null)
    try {
      const start = nextPosition(dayEntries, meal)
      await addMealEntries(picks.map((p, i) => entryFromPick(p, { athleteId: athlete.id, day, meal, position: start + i, status: eaten ? 'eaten' : 'planned' })))
      setAdded(done)
      setOpen(null)
      setByHand(false)
      setSearch('')
      entriesQ.reload()
      window.scrollTo({ top: 0 })
    } catch (e) {
      setError(e as Error)
    } finally {
      setBusy(false)
    }
  }

  const total = summarizeDay(dayEntries, targetsQ.data ?? null).planned
  const list = (title: string, picks: Pick[]) =>
    picks.length > 0 && (
      <Card key={title}>
        <h2 className="mb-1 text-lg font-bold">{title}</h2>
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {picks.map((p) => (
            <li key={p.key}>
              <button type="button" aria-expanded={open === p.key} onClick={() => setOpen(open === p.key ? null : p.key)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{p.name}</span>
                  <span className="block text-sm text-slate-600 dark:text-slate-400">{[p.label, p.approx && 'approx.'].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="shrink-0 text-right text-sm">
                  <span className="block font-semibold">{Math.round(p.kcal)} kcal</span>
                  <span className="block text-slate-600 dark:text-slate-400">{Math.round(p.protein_g)} g protein</span>
                </span>
              </button>
              {open === p.key && <PickForm pick={p} busy={busy} mealLabel={mealLabel} onAdd={(x) => void add([x], x.name)} />}
            </li>
          ))}
        </ul>
      </Card>
    )

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <PageTitle sub={day === todayDate ? 'Today' : formatDate(day, { weekday: 'long', month: 'long', day: 'numeric' })}>Add food</PageTitle>
        <Button variant="secondary" onClick={() => navigate(`/food?day=${day}`, { replace: true })}>
          Done
        </Button>
      </div>

      {added && (
        <p role="status" className="rounded-2xl bg-green-50 p-3 font-semibold text-green-900 dark:bg-green-950 dark:text-green-100">
          ✓ Added {added}. Day total: {Math.round(total.kcal)} kcal, {Math.round(total.protein_g)} g protein.
        </p>
      )}
      {error && <ErrorBox error={error} title="Couldn't add it" />}
      {entriesQ.error && <ErrorBox error={entriesQ.error} onRetry={entriesQ.reload} title="Couldn't load your foods" />}
      {foodsQ.error && <ErrorBox error={foodsQ.error} onRetry={foodsQ.reload} title="Couldn't load the food list" />}
      {recipesQ.error && <ErrorBox error={recipesQ.error} onRetry={recipesQ.reload} title="Couldn't load recipes" />}

      <Card className="flex flex-col gap-2">
        <Field label="Meal">
          <select className={inputClass} value={meal} onChange={(e) => setMeal(e.target.value as MealSlot)}>
            {MEAL_SLOTS.map((m) => (
              <option key={m.slot} value={m.slot}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
        <Toggle label="Already eaten" hint={eaten ? undefined : 'Added to the plan. Tick it off when you eat it.'} checked={eaten} onChange={setEaten} />
      </Card>

      <input className={inputClass} type="search" placeholder="Search your foods and recipes" aria-label="Search your foods and recipes" value={search} onChange={(e) => setSearch(e.target.value)} />

      {!term && again && (
        <Card className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-bold">
              Same {mealLabel} as {formatDate(again.date, { weekday: 'short', month: 'short', day: 'numeric' })}
            </p>
            <p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{again.entries.map((e) => e.name).join(', ')}</p>
            <p className="text-sm font-semibold">
              {Math.round(sumMacros(again.entries).kcal)} kcal · {Math.round(sumMacros(again.entries).protein_g)} g protein
            </p>
          </div>
          <Button variant="secondary" disabled={busy} onClick={() => void add(again.entries.map(pickFromEntry), `${again.entries.length} ${again.entries.length === 1 ? 'food' : 'foods'}`)}>
            Add all
          </Button>
        </Card>
      )}

      {entriesQ.loading && !entriesQ.data && <Spinner />}
      {list(term ? 'You’ve had' : 'Your usual foods', usualShown)}
      {list('Food list', foods)}
      {list('Recipes, per serving', recipes)}
      {term && entriesQ.data && foodsQ.data && recipesQ.data && usualShown.length + foods.length + recipes.length === 0 && <p className="text-center text-slate-600 dark:text-slate-400">Nothing matches “{term}”.</p>}

      {byHand ? (
        <HandForm name={term} busy={busy} mealLabel={mealLabel} onAdd={(p) => void add([p], p.name)} onCancel={() => setByHand(false)} />
      ) : (
        <Button variant="secondary" size="lg" block onClick={() => setByHand(true)}>
          ✎ Enter it by hand
        </Button>
      )}
    </div>
  )
}

function PickForm({ pick, busy, mealLabel, onAdd }: { pick: Pick; busy: boolean; mealLabel: string; onAdd: (p: Pick) => void }) {
  const [factor, setFactor] = useState<number | null>(1)
  const p = factor === null ? null : scalePick(pick, factor)
  return (
    <div className="flex flex-col gap-3 pb-4">
      <Amount grams={pick.grams} factor={factor} onChange={setFactor} />
      <Button size="lg" block disabled={busy || !p} onClick={() => p && onAdd(p)}>
        {p ? `Add to ${mealLabel} · ${Math.round(p.kcal)} kcal, ${Math.round(p.protein_g)} g` : 'Enter an amount'}
      </Button>
    </div>
  )
}

function HandForm({ name: initial, busy, mealLabel, onAdd, onCancel }: { name: string; busy: boolean; mealLabel: string; onAdd: (p: Pick) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial)
  const [label, setLabel] = useState('')
  const [approx, setApprox] = useState(true)
  const [text, setText] = useState({ kcal: '', protein_g: '', fat_g: '', carbs_g: '', fiber_g: '' })
  const n = readNumbers(text)
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">Enter it by hand</h2>
      <Field label="Food">
        <input className={inputClass} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Amount (optional)">
        <input className={inputClass} maxLength={80} placeholder="1 slice" value={label} onChange={(e) => setLabel(e.target.value)} />
      </Field>
      <NumberFields value={text} onChange={setText} />
      <Toggle label="This is an estimate" checked={approx} onChange={setApprox} hint="Turn off for numbers from a label." />
      <Button
        size="lg"
        block
        disabled={busy || !n || !name.trim()}
        onClick={() => n && onAdd({ key: 'hand', name: name.trim(), label: label.trim() || null, grams: null, food_id: null, approx, ...n })}
      >
        Add to {mealLabel}
      </Button>
      <Button variant="ghost" block onClick={onCancel}>
        Cancel
      </Button>
    </Card>
  )
}

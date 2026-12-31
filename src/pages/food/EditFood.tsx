import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button, Card, ErrorBox, Field, inputClass, PageTitle, Spinner } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { deleteMealEntry, getMealEntry, listMealEntries, updateMealEntry } from '../../lib/api'
import { MEAL_SLOTS, nextPosition, pickFromEntry, scalePick } from '../../lib/nutrition'
import type { MealEntry, MealSlot, MealStatus } from '../../lib/types'
import Amount from './Amount'
import NumberFields, { readNumbers, type FoodText } from './NumberFields'

const STATUSES: { s: MealStatus; label: string }[] = [
  { s: 'eaten', label: 'Ate it' },
  { s: 'planned', label: 'Planned' },
  { s: 'skipped', label: 'Skipped' },
]

export default function EditFood() {
  const { id = '' } = useParams()
  const q = useAsync(() => getMealEntry(id), [id])
  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} title="Couldn't load this food" />
  if (q.loading) return <Spinner />
  if (!q.data) return <ErrorBox error="It may have been deleted." title="Food not found" />
  return <Editor key={q.data.id} entry={q.data} />
}

const t = (n: number | null) => (n === null ? '' : String(Number(n)))
const toText = (x: { kcal: number; protein_g: number; fat_g: number | null; carbs_g: number | null; fiber_g: number | null }): FoodText => ({
  kcal: t(x.kcal),
  protein_g: t(x.protein_g),
  fat_g: t(x.fat_g),
  carbs_g: t(x.carbs_g),
  fiber_g: t(x.fiber_g),
})

function Editor({ entry }: { entry: MealEntry }) {
  const navigate = useNavigate()
  const base = pickFromEntry(entry)
  const [name, setName] = useState(entry.name)
  const [factor, setFactor] = useState<number | null>(1)
  const [text, setText] = useState(() => toText(base))
  const [meal, setMeal] = useState<MealSlot>(entry.meal)
  const [status, setStatus] = useState<MealStatus>(entry.status)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const n = readNumbers(text)

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      navigate(`/food?day=${entry.eaten_on}`, { replace: true })
    } catch (e) {
      setError(e as Error)
      setBusy(false)
    }
  }
  const save = () =>
    act(async () => {
      const amount = scalePick(base, factor!)
      const position = meal === entry.meal ? entry.position : nextPosition(await listMealEntries(entry.athlete_id, entry.eaten_on), meal)
      await updateMealEntry(entry.id, { name: name.trim(), amount_label: amount.label, grams: amount.grams, ...n!, meal, position, status })
    })

  return (
    <div className="space-y-4">
      <PageTitle sub={entry.amount_label}>Edit food</PageTitle>
      <Card className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Status">
          {STATUSES.map((x) => (
            <Button key={x.s} variant={status === x.s ? 'primary' : 'secondary'} className="!px-2" aria-pressed={status === x.s} onClick={() => setStatus(x.s)}>
              {x.label}
            </Button>
          ))}
        </div>
        <Amount
          grams={base.grams}
          factor={factor}
          onChange={(f) => {
            setFactor(f)
            if (f !== null) setText(toText(scalePick(base, f)))
          }}
        />
        <Field label="Meal">
          <select className={inputClass} value={meal} onChange={(e) => setMeal(e.target.value as MealSlot)}>
            {MEAL_SLOTS.map((m) => (
              <option key={m.slot} value={m.slot}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
      </Card>
      <Card className="flex flex-col gap-3">
        <Field label="Name">
          <input className={inputClass} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <NumberFields value={text} onChange={setText} />
      </Card>
      {error && <ErrorBox error={error} title="Couldn't save that" />}
      <Button size="xl" block disabled={busy || !n || factor === null || !name.trim()} onClick={() => void save()}>
        {busy ? 'Please wait…' : 'Save'}
      </Button>
      <Button variant="ghost" block disabled={busy} onClick={() => navigate(`/food?day=${entry.eaten_on}`, { replace: true })}>
        Cancel
      </Button>
      <Button
        variant="danger"
        block
        disabled={busy}
        onClick={() => {
          if (window.confirm(`Delete ${entry.name}?`)) void act(() => deleteMealEntry(entry.id))
        }}
      >
        Delete
      </Button>
    </div>
  )
}

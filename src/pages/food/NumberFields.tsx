import { Field, inputClass } from '../../components/ui'
import { foodNumber } from '../../lib/nutrition'

export interface FoodText {
  kcal: string
  protein_g: string
  fat_g: string
  carbs_g: string
  fiber_g: string
}

export const FIELDS = [
  { k: 'kcal', label: 'Calories', max: 10000 },
  { k: 'protein_g', label: 'Protein (g)', max: 1000 },
  { k: 'fat_g', label: 'Fat (g)', max: 1000 },
  { k: 'carbs_g', label: 'Carbs (g)', max: 2000 },
  { k: 'fiber_g', label: 'Fiber (g)', max: 500 },
] as const

/** null until the calories are filled in and every number makes sense. Blank protein counts as 0; other blanks stay unknown. */
export function readNumbers(t: FoodText) {
  const n = Object.fromEntries(FIELDS.map((f) => [f.k, foodNumber(t[f.k], f.max)])) as Record<keyof FoodText, number | null | undefined>
  if (n.kcal == null || Object.values(n).includes(undefined)) return null
  return { kcal: n.kcal, protein_g: n.protein_g ?? 0, fat_g: n.fat_g ?? null, carbs_g: n.carbs_g ?? null, fiber_g: n.fiber_g ?? null }
}

export default function NumberFields({ value, onChange }: { value: FoodText; onChange: (v: FoodText) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {FIELDS.map((f) => {
        const bad = foodNumber(value[f.k], f.max) === undefined
        return (
          <Field key={f.k} label={f.label}>
            <input
              className={`${inputClass} ${bad ? '!border-red-600 dark:!border-red-400' : ''}`}
              inputMode="decimal"
              aria-invalid={bad}
              value={value[f.k]}
              onChange={(e) => onChange({ ...value, [f.k]: e.target.value.replace(',', '.').replace(/[^\d.]/g, '') })}
            />
          </Field>
        )
      })}
    </div>
  )
}

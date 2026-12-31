import { useState } from 'react'
import { Button, Field, inputClass } from '../../components/ui'
import { foodNumber } from '../../lib/nutrition'

const QUICK = [
  { f: 0.5, l: '½' },
  { f: 1, l: '1×' },
  { f: 1.5, l: '1½' },
  { f: 2, l: '2×' },
]

/** How much, as a multiple of the starting amount, or in grams when they're known. `null` = not a usable amount. */
export default function Amount({ grams, factor, onChange }: { grams: number | null; factor: number | null; onChange: (f: number | null) => void }) {
  const [text, setText] = useState(String(grams === null ? 1 : Math.round(grams)))
  const base = grams ?? 1
  const set = (f: number) => {
    setText(String(grams === null ? f : Math.round(grams * f)))
    onChange(f)
  }
  return (
    <div className="flex flex-col gap-2">
      <Field label={grams === null ? 'How many of these?' : 'Grams'}>
        <input
          className={`${inputClass} tabular text-lg font-bold ${factor === null ? '!border-red-600 dark:!border-red-400' : ''}`}
          inputMode="decimal"
          aria-invalid={factor === null}
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = e.target.value.replace(',', '.').replace(/[^\d.]/g, '')
            setText(v)
            const n = foodNumber(v, grams === null ? 50 : 5000)
            onChange(n ? (grams !== null && n === Math.round(grams) ? 1 : n / base) : null)
          }}
        />
      </Field>
      <div className="grid grid-cols-4 gap-2">
        {QUICK.map((q) => (
          <Button key={q.f} variant={factor === q.f ? 'primary' : 'secondary'} aria-pressed={factor === q.f} aria-label={`${q.f} times`} onClick={() => set(q.f)}>
            {q.l}
          </Button>
        ))}
      </div>
    </div>
  )
}

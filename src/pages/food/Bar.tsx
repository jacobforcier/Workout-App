/** Eaten (solid) and still planned (lighter) against a target. */
export default function Bar({ label, eaten, planned = eaten, target, unit }: { label: string; eaten: number; planned?: number; target?: number; unit: string }) {
  const pct = (n: number) => (target ? Math.min(100, (n / target) * 100) : 0)
  const more = Math.round(planned) > Math.round(eaten)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{label}</span>
        <span className="text-sm text-slate-700 dark:text-slate-300">
          <span className="text-base font-bold">{Math.round(eaten)}</span>
          {target ? ` / ${target}` : ''} {unit}
          {more && <span className="text-slate-600 dark:text-slate-400"> · {Math.round(planned)} with plan</span>}
        </span>
      </div>
      {target ? (
        <div
          className="relative mt-1 h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          role="progressbar"
          aria-valuenow={Math.min(Math.round(eaten), target)}
          aria-valuemax={target}
          aria-label={label}
        >
          <div className="absolute inset-y-0 left-0 rounded-full bg-brand-600/35" style={{ width: `${pct(planned)}%` }} />
          <div className="absolute inset-y-0 left-0 rounded-full bg-brand-600" style={{ width: `${pct(eaten)}%` }} />
        </div>
      ) : null}
    </div>
  )
}

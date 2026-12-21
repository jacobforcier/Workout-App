import type { ReactNode } from 'react'
import type { Headline } from '../../lib/analysis'

export const muted = 'text-slate-600 dark:text-slate-400'

/** Keeps "Single-leg" on one line. */
const keep = (s: string) => s.replaceAll('-', '\u2011')

export function Heading({ over, headline }: { over: ReactNode; headline: Headline }) {
  return (
    <header className="flex flex-col gap-2 py-2">
      <div className={`text-sm ${muted}`}>{over}</div>
      <h1 className="font-display text-4xl leading-[1.06] font-semibold tracking-tight text-balance">
        {keep(headline.main)} <span className={muted}>{keep(headline.rest)}</span>
      </h1>
    </header>
  )
}

export function Panel({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-transparent dark:bg-slate-900">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{title}</h2>
        {side}
      </div>
      {children}
    </section>
  )
}

/** The one inverted card on a screen: the plain-language takeaway. */
export function ReadCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-slate-950 p-5 text-white dark:bg-chalk dark:text-slate-950">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

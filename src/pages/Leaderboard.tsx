import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button, Card, ErrorBox, Field, inputClass, PageTitle, Pill, Spinner } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { addChallengeEntry, createLeague, getLeagueBoard, joinLeague, leaveLeague } from '../lib/api'
import { addDays, formatDate, startOfWeek, today } from '../lib/dates'
import {
  activeAthletes,
  callouts,
  challengeStandings,
  formatDelta,
  formatPct,
  monthlyBoard,
  POINTS,
  REP_CAP,
  streakRace,
  weeklyBoard,
  type BoardData,
} from '../lib/leaderboard'
import { useApp } from '../state/AppContext'

/** Off because nobody used them. Scoring and saved results are untouched, so turning this on brings them back. */
const SHOW_CHALLENGES: boolean = false

type Tab = 'week' | 'challenge' | 'month' | 'feed'
const TABS: { id: Tab; label: string }[] = [
  { id: 'week', label: 'Week' },
  ...(SHOW_CHALLENGES ? [{ id: 'challenge' as const, label: 'Challenge' }] : []),
  { id: 'month', label: 'Month' },
  { id: 'feed', label: 'Feed' },
]

const MEDALS = ['🥇', '🥈', '🥉']

export default function Leaderboard() {
  const { membership, kidMode } = useApp()
  const q = useAsync(() => getLeagueBoard(), [])
  const [tab, setTab] = useState<Tab>('week')

  if (kidMode) return <p className="rounded-2xl bg-slate-100 p-3 dark:bg-slate-800">The leaderboard is for grown-ups. Switch profiles (top right) to see it.</p>
  if (!membership) return <Spinner />
  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} title="Couldn't load the leaderboard" />
  if (q.loading && !q.data) return <Spinner />
  if (!q.data) return <LeagueSetup isOwner={membership.role === 'owner'} onDone={q.reload} />

  const data = q.data
  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub={`${data.league.name} · scored against your own past`}>Leaderboard</PageTitle>
      <div role="tablist" className="flex gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-11 flex-1 rounded-xl text-sm font-bold ${tab === t.id ? 'bg-white shadow dark:bg-slate-950' : 'text-slate-600 dark:text-slate-300'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'week' && <WeekTab data={data} />}
      {tab === 'challenge' && <ChallengeTab data={data} onSaved={q.reload} />}
      {tab === 'month' && <MonthTab data={data} />}
      {tab === 'feed' && <FeedTab data={data} />}
      <LeagueFooter data={data} householdId={membership.household_id} isOwner={membership.role === 'owner'} onLeft={q.reload} />
    </div>
  )
}

// --- Week ---------------------------------------------------------------------

function WeekTab({ data }: { data: BoardData }) {
  const todayDate = today()
  const [weekStart, setWeekStart] = useState(startOfWeek(todayDate))
  const board = useMemo(() => weeklyBoard(data, todayDate, weekStart), [data, todayDate, weekStart])
  const streaks = useMemo(() => streakRace(data, todayDate), [data, todayDate])
  const isThisWeek = weekStart === startOfWeek(todayDate)
  const inactive = data.athletes.length - activeAthletes(data, todayDate).length

  return (
    <>
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Previous week">
          ‹
        </Button>
        <p className="font-bold">
          {isThisWeek ? 'This week' : 'Week of'} {formatDate(weekStart)}–{formatDate(addDays(weekStart, 6))}
        </p>
        <Button variant="ghost" disabled={isThisWeek} onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Next week">
          ›
        </Button>
      </div>

      {board.length === 0 && (
        <Card>
          <p>Nobody has trained in the last 4 weeks.</p>
        </Card>
      )}

      {board.map(({ athlete, score }, i) => (
        <Card key={athlete.id} className={i === 0 && score.points > 0 ? 'border-brand-500' : ''}>
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-lg font-extrabold">
              <span aria-hidden>{score.points > 0 ? (MEDALS[i] ?? '') : ''}</span> {athlete.name}
            </p>
            <p className="tabular text-2xl font-black">
              {score.points}
              <span className="text-sm font-semibold text-slate-500"> pts</span>
            </p>
          </div>
          <dl className="mt-2 grid grid-cols-4 gap-2 text-center">
            <Metric label="Sessions" value={`${score.done}/${score.planned}`} />
            <Metric label="Strength" value={formatPct(score.gain)} hint={score.gainExercises ? `${score.gainExercises} lifts` : 'no compare'} />
            <Metric label="PRs" value={String(score.prs.length)} />
            <Metric label="Streak" value={`${score.streak}🔥`} />
          </dl>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
            <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.round(score.consistency * 100)}%` }} />
          </div>
          {score.prs.length > 0 && (
            <ul className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {score.prs.slice(0, 4).map((p) => (
                <li key={p}>💪 {p}</li>
              ))}
              {score.prs.length > 4 && <li>…and {score.prs.length - 4} more</li>}
            </ul>
          )}
        </Card>
      ))}

      {streaks.length > 0 && (
        <Card>
          <h2 className="text-lg font-extrabold">Streak race</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">Planned sessions in a row. Rest and recovery days don't break it.</p>
          <ol className="mt-2 flex flex-col gap-1">
            {streaks.map((r, i) => (
              <li key={r.athlete.id} className="flex justify-between">
                <span>
                  {i + 1}. {r.athlete.name}
                </span>
                <span className="tabular font-bold">
                  {r.streak} <span className="font-normal text-slate-500">(best {r.best})</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <ScoringNote />
      {inactive > 0 && <p className="text-sm text-slate-500">{inactive} profile{inactive === 1 ? '' : 's'} with no training in 4 weeks not shown.</p>}
    </>
  )
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="tabular text-lg font-extrabold">{value}</dd>
      {hint && <dd className="text-xs text-slate-500">{hint}</dd>}
    </div>
  )
}

function ScoringNote() {
  return (
    <details className="rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
      <summary className="cursor-pointer font-bold">How points work</summary>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
        <li>
          Up to {POINTS.consistency} for the share of your planned sessions done, so a 3-day plan and a 6-day plan score the same. Extra
          sessions and recovery walks don't count.
        </li>
        <li>+{POINTS.perfectWeek} for finishing every planned session in the week.</li>
        <li>
          +{POINTS.pr} per personal record (a heavier bell, or more reps at your top bell), up to {POINTS.prCap} a week.
        </li>
        {SHOW_CHALLENGES && (
          <li>
            +{POINTS.challenge} for doing the weekly challenge, +{POINTS.challengeBest} more for beating your own best.
          </li>
        )}
        <li>
          Strength % compares this week's best set on each lift with your best from the 4 weeks before. Reps past {REP_CAP} don't add
          anything, so there's no reason to grind.
        </li>
      </ul>
    </details>
  )
}

// --- Challenge ------------------------------------------------------------------

function ChallengeTab({ data, onSaved }: { data: BoardData; onSaved: () => void }) {
  const { athletes, activeAthlete } = useApp()
  const todayDate = today()
  const weekStart = startOfWeek(todayDate)
  const { challenge, rows } = useMemo(() => challengeStandings(data, weekStart, todayDate), [data, weekStart, todayDate])
  const mine = athletes.filter((a) => a.kind === 'adult' && a.on_leaderboard)
  const [who, setWho] = useState(activeAthlete && mine.some((a) => a.id === activeAthlete.id) ? activeAthlete.id : (mine[0]?.id ?? ''))
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const unit = challenge.unit === 'seconds' ? 's' : ' reps'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await addChallengeEntry({ athlete_id: who, week_start: weekStart, challenge_id: challenge.id, value: Number(value) })
      setValue('')
      onSaved()
    } catch (err) {
      setError(err as Error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Card className="border-brand-500">
        <p className="text-sm font-bold text-brand-700 dark:text-brand-500">This week · ends {formatDate(addDays(weekStart, 6), { weekday: 'long' })}</p>
        <h2 className="text-2xl font-black">🎯 {challenge.name}</h2>
        <p className="mt-1 text-lg font-semibold">{challenge.goal}</p>
        <p className="mt-2">{challenge.how}</p>
        <p className="mt-2 rounded-xl bg-amber-50 p-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">⚠️ {challenge.safety}</p>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Ranked by how you did against your own best. First try sets your baseline.</p>
      </Card>

      <Card>
        <h3 className="font-extrabold">Standings</h3>
        <ol className="mt-2 flex flex-col gap-2">
          {rows.map((r, i) => (
            <li key={r.athlete.id} className="flex items-center justify-between gap-2">
              <span className="font-semibold">
                {r.value !== null ? (MEDALS[i] ?? `${i + 1}.`) : '·'} {r.athlete.name}
              </span>
              <span className="tabular text-right">
                {r.value === null ? (
                  <span className="text-slate-500">not yet</span>
                ) : (
                  <>
                    <strong>
                      {r.value}
                      {unit}
                    </strong>{' '}
                    {r.ratio !== null ? (
                      <Pill tone={r.ratio > 1 ? 'green' : 'slate'}>{Math.round(r.ratio * 100)}% of best</Pill>
                    ) : (
                      <Pill tone="blue">baseline</Pill>
                    )}
                  </>
                )}
              </span>
            </li>
          ))}
        </ol>
      </Card>

      {mine.length > 0 && (
        <Card>
          <h3 className="mb-2 font-extrabold">Log a result</h3>
          <form className="flex flex-col gap-3" onSubmit={submit}>
            {mine.length > 1 && (
              <Field label="Who">
                <select className={inputClass} value={who} onChange={(e) => setWho(e.target.value)}>
                  {mine.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label={challenge.unit === 'seconds' ? 'Seconds' : 'Reps'} hint={challenge.cap ? `Counts up to ${challenge.cap} s.` : undefined}>
              <input className={inputClass} inputMode="numeric" required value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} />
            </Field>
            {error && <ErrorBox error={error} title="Couldn't save" />}
            <Button type="submit" disabled={busy || !value || Number(value) <= 0 || !who}>
              {busy ? 'Saving…' : 'Save result'}
            </Button>
          </form>
        </Card>
      )}
    </>
  )
}

// --- Month ------------------------------------------------------------------------

function MonthTab({ data }: { data: BoardData }) {
  const todayDate = today()
  const month = todayDate.slice(0, 7)
  const rows = useMemo(() => monthlyBoard(data, month, todayDate), [data, month, todayDate])
  const monthName = new Date(`${month}-15T12:00:00`).toLocaleDateString(undefined, { month: 'long' })
  const sharers = data.athletes.filter((a) => a.share_body_trend)

  return (
    <>
      <Card>
        <h2 className="text-lg font-extrabold">👑 {monthName} crown</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">Points from every week that ends in {monthName}.</p>
        <ol className="mt-3 flex flex-col gap-2">
          {rows.map((r, i) => (
            <li key={r.athlete.id} className="flex items-center justify-between">
              <span className={`font-semibold ${i === 0 && r.points > 0 ? 'text-lg' : ''}`}>
                {i === 0 && r.points > 0 ? '👑' : `${i + 1}.`} {r.athlete.name}
              </span>
              <span className="tabular font-bold">{r.points} pts</span>
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <h2 className="text-lg font-extrabold">Body trends</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Change over the last 35 days, for people who chose to share it. Actual numbers stay private.
        </p>
        {sharers.length === 0 ? (
          <p className="mt-2">
            Nobody is sharing yet. Turn on <strong>Share body trends</strong> for your profile in{' '}
            <Link to="/family" className="font-semibold text-brand-700 underline dark:text-brand-500">
              Family
            </Link>
            .
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {sharers.map((a) => {
              const t = data.body.find((b) => b.athlete_id === a.id)?.trend
              const parts = t
                ? [formatDelta(t.body_fat_pct, ' pts body fat'), formatDelta(t.waist_in, ' in waist'), formatDelta(t.weight_lb, ' lb')].filter(Boolean)
                : []
              return (
                <li key={a.id}>
                  <p className="font-bold">{a.name}</p>
                  {t && t.readings >= 2 && parts.length ? (
                    <p className="tabular">
                      {parts.join(' · ')} <span className="text-sm text-slate-500">over {t.days} days</span>
                    </p>
                  ) : (
                    <p className="text-slate-500">Needs two readings in the last 35 days.</p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </>
  )
}

// --- Feed -------------------------------------------------------------------------

function FeedTab({ data }: { data: BoardData }) {
  const items = useMemo(() => callouts(data, today()), [data])
  if (items.length === 0)
    return (
      <Card>
        <p>Nothing in the last 2 weeks yet. PRs, streaks, and perfect weeks show up here.</p>
      </Card>
    )
  return (
    <ul className="flex flex-col gap-2">
      {items.map((c, i) => (
        <li key={`${c.date}-${i}`}>
          <Card className="flex gap-3 py-3">
            <span className="text-2xl" aria-hidden>
              {c.icon}
            </span>
            <div>
              <p>{c.text}</p>
              <p className="text-sm text-slate-500">{formatDate(c.date, { weekday: 'short', month: 'short', day: 'numeric' })}</p>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  )
}

// --- League setup -------------------------------------------------------------------

function LeagueSetup({ isOwner, onDone }: { isOwner: boolean; onDone: () => void }) {
  const [name, setName] = useState('Family league')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      onDone()
    } catch (e) {
      setError(e as Error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Compare training with family in another household.">Leaderboard</PageTitle>
      {!isOwner ? (
        <Card>
          <p>Ask your household's owner to start or join a league.</p>
        </Card>
      ) : (
        <>
          <Card className="flex flex-col gap-3">
            <h2 className="text-lg font-extrabold">Start a league</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">You'll get a 6-character code to give the other household.</p>
            <Field label="League name">
              <input className={inputClass} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Button disabled={busy} onClick={() => void run(() => createLeague(name))}>
              Start league
            </Button>
          </Card>
          <Card className="flex flex-col gap-3">
            <h2 className="text-lg font-extrabold">Join with a code</h2>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                void run(() => joinLeague(code))
              }}
            >
              <input
                className={`${inputClass} tabular uppercase`}
                maxLength={6}
                placeholder="ABC123"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              />
              <Button type="submit" disabled={busy || code.length !== 6}>
                Join
              </Button>
            </form>
          </Card>
        </>
      )}
      {error && <ErrorBox error={error} title="Couldn't set up the league" />}
    </div>
  )
}

function LeagueFooter({ data, householdId, isOwner, onLeft }: { data: BoardData; householdId: string; isOwner: boolean; onLeft: () => void }) {
  const [error, setError] = useState<Error | null>(null)
  const households = new Set(data.athletes.map((a) => a.household_id)).size
  return (
    <div className="mt-2 flex flex-col gap-2 text-sm text-slate-600 dark:text-slate-300">
      <p>
        Join code <strong className="tabular text-slate-900 dark:text-slate-100">{data.league.join_code}</strong> · {households} household
        {households === 1 ? '' : 's'} linked. The other household's owner enters this code on their Leaderboard tab.
      </p>
      <p>
        Hide a profile or share body trends from{' '}
        <Link to="/family" className="font-semibold text-brand-700 underline dark:text-brand-500">
          Family
        </Link>
        . Kids are never shown.
      </p>
      {isOwner && (
        <button
          type="button"
          className="self-start font-semibold text-red-700 underline dark:text-red-400"
          onClick={async () => {
            if (!window.confirm('Leave this league? Your household will stop seeing and appearing on the board.')) return
            try {
              await leaveLeague(data.league.id, householdId)
              onLeft()
            } catch (e) {
              setError(e as Error)
            }
          }}
        >
          Leave league
        </button>
      )}
      {error && <ErrorBox error={error} />}
    </div>
  )
}

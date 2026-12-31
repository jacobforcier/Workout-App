import { useState } from 'react'
import { useNavigate } from 'react-router'
import { deleteDraft } from '../lib/api'
import { formatDate, toISODate, today } from '../lib/dates'
import { draftSummary, type SessionDraft } from '../lib/draft'
import { Button, Card, ErrorBox } from './ui'

/** Offers to pick up a workout that was left before it was saved. */
export default function UnfinishedWorkout({ draft, onGone }: { draft: SessionDraft; onGone: () => void }) {
  const navigate = useNavigate()
  const [error, setError] = useState<Error | null>(null)
  const [busy, setBusy] = useState(false)
  const { name, done } = draftSummary(draft)
  const started = new Date(draft.started_at)
  const day = toISODate(started)
  const when = `${day === today() ? '' : `${formatDate(day, { weekday: 'short', month: 'short', day: 'numeric' })}, `}${started.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`

  const resume = () => {
    const path = `/session/${draft.workout_id}`
    // Two steps, so swiping back during the workout asks before leaving it.
    if (window.location.hash !== `#${path}`) navigate(path)
    navigate(`${path}?resume=${draft.athlete_id}`)
  }
  const discard = async () => {
    if (!window.confirm(`Discard this ${name}? Its sets can't be recovered.`)) return
    setBusy(true)
    setError(null)
    try {
      await deleteDraft(draft)
      onGone()
    } catch (e) {
      setError(e as Error)
      setBusy(false)
    }
  }

  return (
    <Card className="flex flex-col gap-3 border-2 !border-brand-500">
      <div>
        <h2 className="text-lg font-extrabold">Unfinished workout</h2>
        <p className="text-slate-700 dark:text-slate-300">
          {name}, started {when}. {done === 0 ? 'No sets done yet.' : `${done} ${done === 1 ? 'set' : 'sets'} done.`}
        </p>
      </div>
      <Button size="lg" block onClick={resume}>
        ▶ Resume
      </Button>
      <Button variant="ghost" block disabled={busy} onClick={() => void discard()}>
        Discard it
      </Button>
      {error && <ErrorBox error={error} title="Couldn't discard it" />}
    </Card>
  )
}

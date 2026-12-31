import { useState, type ReactNode } from 'react'
import { Button, ErrorBox } from '../../components/ui'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../../config'
import { useAsync } from '../../hooks/useAsync'
import { createBodySyncKey, deleteBodySyncKey, getBodySync } from '../../lib/api'
import { formatDate, toISODate } from '../../lib/dates'
import type { Athlete } from '../../lib/types'
import { muted, Panel } from './parts'

const when = (iso: string) => {
  const d = new Date(iso)
  return `${formatDate(toISODate(d))}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
}

/** Apple Health can't be read by a web page, so an iPhone Shortcut sends the readings. */
export default function HealthSync({ athlete }: { athlete: Athlete }) {
  const q = useAsync(() => getBodySync(athlete.id), [athlete.id])
  const [key, setKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      q.reload()
    } catch (e) {
      setError(e as Error)
    } finally {
      setBusy(false)
    }
  }
  const setUp = () => {
    if (q.data && !window.confirm('This makes a new key. The Shortcut you have now stops working until you paste the new one in.')) return
    void act(async () => setKey(await createBodySyncKey(athlete.id)))
  }
  const disconnect = () => {
    if (!window.confirm('Disconnect Apple Health? Your entries stay.')) return
    void act(async () => {
      await deleteBodySyncKey(athlete.id)
      setKey(null)
    })
  }

  return (
    <Panel title="Apple Health" side={q.data?.last_used_at ? <span className={`text-sm ${muted}`}>Synced {when(q.data.last_used_at)}</span> : null}>
      {q.error && <ErrorBox error={q.error} onRetry={q.reload} title="Couldn't check the connection" />}
      {!key && q.data !== undefined && (
        <p className={muted}>
          {q.data === null
            ? 'Send your weight here from Apple Health with an iPhone Shortcut. Setup takes a few minutes, once.'
            : q.data.last_used_at
              ? 'Connected. Weights you type in here are never overwritten.'
              : 'Set up, but nothing has arrived yet. Run the Shortcut once to test it.'}
        </p>
      )}
      {key && <Steps syncKey={key} />}
      {error && <ErrorBox error={error} />}
      {!key && q.data !== undefined && (
        <Button variant="secondary" disabled={busy} onClick={setUp}>
          {q.data ? 'Set it up again' : 'Connect Apple Health'}
        </Button>
      )}
      {key && (
        <Button
          variant="secondary"
          onClick={() => {
            setKey(null)
            q.reload()
          }}
        >
          Done
        </Button>
      )}
      {q.data && (
        <Button variant="ghost" disabled={busy} onClick={disconnect}>
          Disconnect
        </Button>
      )}
    </Panel>
  )
}

function Steps({ syncKey }: { syncKey: string }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-xl bg-amber-50 p-3 text-amber-950 dark:bg-amber-950/60 dark:text-amber-100">
        Leave this page open until you finish: the key is shown only once. Anyone with it could add weights to your profile, so don't share the Shortcut.
      </p>
      <ol className="flex flex-col gap-5">
        <Step n={1} title="Make a Shortcut">
          In the Shortcuts app, tap ＋ and name it “Send weight”.
        </Step>
        <Step n={2} title="Get your weigh-ins">
          Add the action <b>Find Health Samples</b>. Set Type to <b>Weight</b>, add the filter <b>Start Date is in the last 7 days</b>, set the unit to <b>lb</b> if it asks, and leave Limit off.
        </Step>
        <Step n={3} title="Send them">
          Add <b>Get Contents of URL</b> and paste this address:
          <Copy label="Address" value={`${SUPABASE_URL}/rest/v1/rpc/sync_body_metrics`} />
          Open the action's options, set Method to <b>POST</b>, and add one header named <Code>apikey</Code> with this value:
          <Copy label="Header value" value={SUPABASE_ANON_KEY} />
        </Step>
        <Step n={4} title="Fill in the request">
          Set Request Body to <b>JSON</b> and add three <b>Text</b> fields. First, <Code>p_key</Code>:
          <Copy label="Your key" value={syncKey} />
          Then <Code>p_weight</Code>: insert the variable <b>Health Samples</b>, tap it and choose <b>Value</b>.
          <br />
          Last, <Code>p_weight_dates</Code>: insert <b>Health Samples</b> again, tap it and choose <b>Start Date</b>.
        </Step>
        <Step n={5} title="Test it">
          Add <b>Show Result</b> at the end and tap ▶. Allow access to Health. It should say “Synced” with your latest weight.
        </Step>
        <Step n={6} title="Make it automatic">
          In the Automation tab, add one that runs when an app you open every morning <b>is opened</b>, such as your scale's app. Choose <b>Run Immediately</b> and pick “Send weight”. A fixed time can fail, because Health
          is locked while your phone is. You can delete Show Result once it works.
        </Step>
      </ol>
    </div>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-950 text-sm font-bold text-white dark:bg-chalk dark:text-slate-950">
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-bold">{title}</h3>
        <div className="leading-relaxed">{children}</div>
      </div>
    </li>
  )
}

const Code = ({ children }: { children: ReactNode }) => <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm font-bold dark:bg-slate-800">{children}</code>

function Copy({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="my-2 flex items-center gap-2 rounded-xl border-2 border-slate-300 p-1.5 pl-3 dark:border-slate-700">
      <span className="min-w-0 flex-1">
        <span className={`block text-xs font-semibold ${muted}`}>{label}</span>
        <input aria-label={label} readOnly value={value} onFocus={(e) => e.target.select()} className="w-full truncate bg-transparent font-mono text-sm outline-none" />
      </span>
      <Button
        variant="secondary"
        aria-label={`Copy ${label.toLowerCase()}`}
        onClick={() => {
          navigator.clipboard.writeText(value).then(
            () => {
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            },
            () => window.alert("Couldn't copy. Press and hold the text to copy it."),
          )
        }}
      >
        {copied ? '✓' : 'Copy'}
      </Button>
    </div>
  )
}

import { useState, type FormEvent } from 'react'
import { Button, Card, ErrorBox, Field, inputClass } from '../components/ui'
import { OFFLINE_MESSAGE } from '../lib/api'
import { supabase } from '../lib/supabase'
import { useApp } from '../state/AppContext'

/** Where a "reset your password" email link lands. */
export default function NewPassword() {
  const { session, passwordReset } = useApp()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      passwordReset()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(!navigator.onLine || /fetch/i.test(msg) ? OFFLINE_MESSAGE : msg)
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-4">
      <Card>
        <h1 className="text-2xl font-black">Choose a new password</h1>
        <p className="mt-1 mb-4 text-slate-600 dark:text-slate-300">For {session?.user.email}</p>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <input type="email" autoComplete="username" value={session?.user.email ?? ''} readOnly hidden />
          <Field label="New password" hint="At least 8 characters.">
            <input
              className={inputClass}
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && <ErrorBox error={error} title="Couldn't change your password" />}
          <Button type="submit" size="lg" block disabled={busy}>
            {busy ? 'Please wait…' : 'Save and continue'}
          </Button>
        </form>
      </Card>
    </main>
  )
}

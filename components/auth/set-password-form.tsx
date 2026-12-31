'use client'

import { useState } from 'react'
import { CheckCircle2, LoaderCircle } from 'lucide-react'

export default function SetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (password.length < 10) return setError('Use at least 10 characters.')
    if (password !== confirm) return setError('The two passwords do not match.')
    setBusy(true)
    try {
      const response = await fetch('/api/auth/set-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Your password could not be saved.')
      setSaved(true)
      setBusy(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your password could not be saved.')
      setBusy(false)
    }
  }

  if (saved) {
    return (
      <div className="mt-8">
        <CheckCircle2 className="size-10 text-success" aria-hidden="true" />
        <h2 className="mt-3 font-heading text-xl font-bold">Password saved</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Sign in with your email address and the password you just chose.
        </p>
        <a href="/login" className="mt-5 inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90">
          Go to sign in
        </a>
        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          This browser is already signed in to another account? Sign out first, then sign in with your own email.
        </p>
      </div>
    )
  }

  const input = 'h-12 rounded-xl border border-input bg-card px-4 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15'
  return (
    <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        New password
        <input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 10 characters" autoComplete="new-password" className={input} />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        Confirm password
        <input required type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder="Type it again" autoComplete="new-password" className={input} />
      </label>
      {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
      <button type="submit" disabled={busy} className="mt-1 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50">
        {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
        {busy ? 'Saving…' : 'Save password'}
      </button>
    </form>
  )
}

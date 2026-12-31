'use client'

import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'

export default function SetupForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (password.length < 10) {
      setError('Use at least 10 characters for the administrator password.')
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Setup could not be completed.')
      window.location.assign(data.redirect || '/admin')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Setup could not be completed.')
      setBusy(false)
    }
  }

  const input = 'h-12 rounded-xl border border-input bg-card px-4 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15'
  return (
    <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        Full name
        <input required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Ama Mensah" autoComplete="name" className={input} />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        Administrator email
        <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="registrar@university.edu" autoComplete="username" className={input} />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold">
        Password
        <input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 10 characters" autoComplete="new-password" className={input} />
        <span className="text-[11px] font-normal text-muted-foreground">Minimum 10 characters. You can change it later from your profile.</span>
      </label>
      {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
      <button type="submit" disabled={busy} className="mt-1 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50">
        {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
        {busy ? 'Creating account…' : 'Create administrator account'}
      </button>
    </form>
  )
}

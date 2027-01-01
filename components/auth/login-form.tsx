'use client'

import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { safeNextPath } from '@/lib/auth/next-path'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function LoginForm({ nextPath }: { nextPath?: string }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Sign in failed. Try again.')
      const destination = safeNextPath(nextPath) ?? data.redirect ?? '/'
      window.location.assign(destination)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign in failed. Try again.')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 flex flex-col gap-4" noValidate>
      <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
        Email address
        <input
          type="email"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@university.edu"
          className="h-12 rounded-xl border border-input bg-card px-4 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
        Password
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Your password"
          className="h-12 rounded-xl border border-input bg-card px-4 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
        />
      </label>
      {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
      <button
        type="submit"
        disabled={busy || !email.trim() || !password}
        className="mt-1 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
      >
        {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
      <p className="text-xs leading-5 text-muted-foreground">
        Accounts are created by your administrator. If you received an invite link, open it to set your password.
      </p>
    </form>
  )
}

'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function StaffSignInForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Sign-in failed.')
      router.replace(data.redirectTo)
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] px-4 py-10 text-[#1d1d32]"><section className="w-full max-w-md rounded-3xl border border-[#e8e9f1] bg-white p-7 shadow-sm sm:p-9"><p className="text-xs font-bold uppercase tracking-[.17em] text-[#5046e5]">Attendly · Staff access</p><h1 className="mt-3 text-2xl font-bold">Sign in to your dashboard</h1><p className="mt-2 text-sm text-[#777b8c]">Use your teacher or administrator account to continue.</p><form onSubmit={submit} className="mt-7 space-y-4"><label className="block text-sm font-semibold">Email<input type="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5] focus:ring-2 focus:ring-[#5046e5]/15" /></label><label className="block text-sm font-semibold">Password<input type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5] focus:ring-2 focus:ring-[#5046e5]/15" /></label>{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}<button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center rounded-xl bg-[#5046e5] px-4 text-sm font-bold text-white hover:bg-[#4338ca] disabled:opacity-60">{busy ? 'Signing in…' : 'Sign in'}</button></form><p className="mt-6 text-center text-xs text-[#858698]">First administrator? <a href="/setup-admin" className="font-semibold text-[#5046e5] underline">Set up admin access</a></p></section></main>
}

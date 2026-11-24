'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function AdminBootstrapForm() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [setupToken, setSetupToken] = useState('')
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, email, password, setupToken }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Administrator setup failed.')
      setFailed(false)
      setMessage('Administrator account created. Remove AUTH_BOOTSTRAP_TOKEN from Vercel, redeploy, then sign in.')
      setPassword('')
      setSetupToken('')
      router.refresh()
    } catch (cause) {
      setFailed(true)
      setMessage(cause instanceof Error ? cause.message : 'Administrator setup failed.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] px-4 py-10 text-[#1d1d32]"><section className="w-full max-w-lg rounded-3xl border border-[#e8e9f1] bg-white p-7 shadow-sm sm:p-9"><p className="text-xs font-bold uppercase tracking-[.17em] text-[#5046e5]">One-time setup</p><h1 className="mt-3 text-2xl font-bold">Create the first administrator</h1><p className="mt-2 text-sm leading-relaxed text-[#777b8c]">Requires a random AUTH_BOOTSTRAP_TOKEN of at least 32 characters configured in Vercel. This setup is disabled after an administrator password is established.</p><form onSubmit={submit} className="mt-7 space-y-4"><label className="block text-sm font-semibold">Administrator name<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5]" /></label><label className="block text-sm font-semibold">Administrator email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5]" /></label><label className="block text-sm font-semibold">Password<input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5]" /><span className="mt-1 block text-xs font-normal text-[#858698]">Use at least 12 characters.</span></label><label className="block text-sm font-semibold">One-time setup token<input type="password" required maxLength={256} autoComplete="off" value={setupToken} onChange={(event) => setSetupToken(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5]" /></label>{message && <p role={failed ? 'alert' : 'status'} className={`rounded-lg p-3 text-sm ${failed ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>{message}</p>}<button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center rounded-xl bg-[#5046e5] px-4 text-sm font-bold text-white hover:bg-[#4338ca] disabled:opacity-60">{busy ? 'Creating account…' : 'Create administrator'}</button></form><a href="/sign-in" className="mt-5 block text-center text-sm font-semibold text-[#5046e5] underline">Back to sign in</a></section></main>
}

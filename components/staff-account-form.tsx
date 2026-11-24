'use client'

import { FormEvent, useState } from 'react'

export default function StaffAccountForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [staffId, setStaffId] = useState('')
  const [campus, setCampus] = useState('')
  const [role, setRole] = useState<'LECTURER' | 'ADMIN'>('LECTURER')
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch('/api/auth/accounts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, email, password, role, staffId, campus }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Account could not be created.')
      setFailed(false)
      setNotice(data.reset ? `${data.user.name} (${data.user.email}) password updated; active sessions were revoked.` : `${data.user.name} (${data.user.email}) can now sign in as ${data.user.role.toLowerCase()}.`)
      setName('')
      setEmail('')
      setPassword('')
    } catch (cause) {
      setFailed(true)
      setNotice(cause instanceof Error ? cause.message : 'Account could not be created.')
    } finally {
      setBusy(false)
    }
  }

  return <form onSubmit={submit} className="max-w-xl space-y-4 rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-7"><div><h2 className="text-lg font-bold">Create or reset staff access</h2><p className="mt-1 text-sm text-[#777b8c]">Only administrators can provision credentials. Submitting an existing staff email resets its password and revokes active sessions.</p></div><label className="block text-sm font-semibold">Full name<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5]" /></label><label className="block text-sm font-semibold">Email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5]" /></label><label className="block text-sm font-semibold">Temporary password<input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5]" /><span className="mt-1 block text-xs font-normal text-[#858698]">At least 12 characters. Share it with the staff member through a secure channel.</span></label><label className="block text-sm font-semibold">Role<select value={role} onChange={(event) => setRole(event.target.value as 'LECTURER' | 'ADMIN')} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] bg-white px-3 font-normal outline-none focus:border-[#5046e5]"><option value="LECTURER">Teacher / Lecturer</option><option value="ADMIN">Administrator</option></select></label>{role === 'LECTURER' && <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-semibold">Staff ID<input required minLength={2} maxLength={50} value={staffId} onChange={(event) => setStaffId(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5]" /></label><label className="block text-sm font-semibold">Campus<input required minLength={2} maxLength={100} value={campus} onChange={(event) => setCampus(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 font-normal outline-none focus:border-[#5046e5]" /></label></div>}{notice && <p role={failed ? 'alert' : 'status'} className={`rounded-lg p-3 text-sm ${failed ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>{notice}</p>}<button type="submit" disabled={busy} className="h-11 rounded-xl bg-[#5046e5] px-5 text-sm font-bold text-white hover:bg-[#4338ca] disabled:opacity-60">{busy ? 'Creating…' : 'Create account'}</button></form>
}

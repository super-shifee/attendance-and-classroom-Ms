'use client'

import { useState } from 'react'

type Role = 'LECTURER' | 'ADMIN'

export default function AccountProvisioner() {
  const [role, setRole] = useState<Role>('LECTURER')
  const [identifier, setIdentifier] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const response = await fetch('/api/management/accounts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role, identifier, name: name || undefined, password }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Credential could not be provisioned.')
      setMessage(`${role === 'LECTURER' ? 'Lecturer' : 'Admin'} credential provisioned.`)
      setIdentifier('')
      setName('')
      setPassword('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Credential could not be provisioned.')
    } finally {
      setBusy(false)
    }
  }

  return <form onSubmit={submit} className="mt-6 rounded-2xl border border-[#e8e9f1] bg-[#fbfbfe] p-5"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Admin account setup</p><h3 className="mt-2 text-sm font-bold">Provision a role credential</h3><p className="mt-1 text-xs text-[#858698]">Passwords are handled by Better Auth and are never saved in attendance records.</p><div className="mt-4 grid gap-3 md:grid-cols-4"><select aria-label="Credential role" value={role} onChange={(event) => setRole(event.target.value as Role)} className="rounded-lg border border-[#dfe1eb] bg-white p-3 text-sm"><option value="LECTURER">Lecturer</option><option value="ADMIN">Admin</option></select><input required aria-label={role === 'LECTURER' ? 'Lecturer ID' : 'Admin ID'} value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder={role === 'LECTURER' ? 'DAN001' : 'ADMIN001'} className="rounded-lg border border-[#dfe1eb] bg-white p-3 text-sm" /><input aria-label="Account name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Display name (optional)" className="rounded-lg border border-[#dfe1eb] bg-white p-3 text-sm" /><input required minLength={8} type="password" aria-label="Temporary password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Temporary password" className="rounded-lg border border-[#dfe1eb] bg-white p-3 text-sm" /></div><button disabled={busy} className="mt-3 rounded-lg bg-[#5046e5] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{busy ? 'Provisioning…' : 'Provision credential'}</button>{message && <p role="status" className="mt-3 text-xs font-semibold text-[#269b77]">{message}</p>}{error && <p role="alert" className="mt-3 text-xs font-semibold text-red-600">{error}</p>}</form>
}

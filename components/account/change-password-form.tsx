'use client'

import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'

export default function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(''); setMessage('')
    if (newPassword.length < 10) return setError('Use at least 10 characters for the new password.')
    if (newPassword !== confirm) return setError('The two new passwords do not match.')
    setBusy(true)
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Password could not be changed.')
      setMessage('Password updated. Other devices have been signed out.')
      setCurrentPassword(''); setNewPassword(''); setConfirm('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Password could not be changed.')
    } finally {
      setBusy(false)
    }
  }

  const input = 'mt-1.5 h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15'
  return (
    <form onSubmit={submit} className="flex max-w-md flex-col gap-4">
      <label className="text-xs font-bold">Current password
        <input required type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" className={input} />
      </label>
      <label className="text-xs font-bold">New password
        <input required type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" className={input} />
      </label>
      <label className="text-xs font-bold">Confirm new password
        <input required type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" className={input} />
      </label>
      {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">{message}</p>}
      <button disabled={busy} className="flex h-11 w-fit items-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
        {busy && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
        {busy ? 'Saving…' : 'Update password'}
      </button>
    </form>
  )
}

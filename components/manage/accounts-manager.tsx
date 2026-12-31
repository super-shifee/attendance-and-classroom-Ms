'use client'

import { useCallback, useEffect, useState } from 'react'
import { Building2, Copy, LoaderCircle, Plus, UserPlus } from 'lucide-react'
import { Badge } from '@/components/ui-kit'

type User = {
  id: string; name: string; email: string; role: string; status: string
  departmentId: string | null; departmentName: string | null; departmentCode: string | null
  activated: boolean; lastLoginAt: string | null; ugr: string | null; staffId: string | null
}
type Department = { id: string; name: string; code: string; students: number; lecturers: number; courses: number; hodName: string | null }

const input = 'mt-1.5 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15'
const label = 'text-xs font-bold'
const ROLE_LABEL: Record<string, string> = { ADMIN: 'Administrator', HOD: 'Head of Department', LECTURER: 'Lecturer', STUDENT: 'Student' }

export default function AccountsManager() {
  const [users, setUsers] = useState<User[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [inviteLink, setInviteLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [form, setForm] = useState({ name: '', email: '', role: 'HOD', departmentId: '' })
  const [deptForm, setDeptForm] = useState({ name: '', code: '' })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [usersResponse, departmentsResponse] = await Promise.all([
        fetch('/api/admin/users', { cache: 'no-store' }),
        fetch('/api/admin/departments', { cache: 'no-store' }),
      ])
      const usersData = await usersResponse.json().catch(() => ({}))
      const departmentsData = await departmentsResponse.json().catch(() => ({}))
      if (!usersResponse.ok) throw new Error(usersData.error || 'Accounts could not be loaded.')
      setUsers(usersData.users ?? [])
      setDepartments(departmentsData.departments ?? [])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Accounts could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function createAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(''); setMessage(''); setInviteLink(''); setCopied(false)
    if (form.role === 'HOD' && !form.departmentId) return setError('Select the department this HOD will lead.')
    setBusy(true)
    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: form.name, email: form.email, role: form.role, departmentId: form.role === 'HOD' ? form.departmentId : null }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'The account could not be created.')
      setMessage(`${ROLE_LABEL[data.user.role]} account created for ${data.user.email}.`)
      setInviteLink(data.inviteUrl)
      setForm({ name: '', email: '', role: 'HOD', departmentId: '' })
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The account could not be created.')
    } finally {
      setBusy(false)
    }
  }

  async function createDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(''); setMessage(''); setInviteLink('')
    setBusy(true)
    try {
      const response = await fetch('/api/admin/departments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(deptForm),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'The department could not be created.')
      setMessage(`Department ${data.department.code} · ${data.department.name} created.`)
      setDeptForm({ name: '', code: '' })
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The department could not be created.')
    } finally {
      setBusy(false)
    }
  }

  async function patch(userId: string, body: Record<string, unknown>) {
    setError(''); setMessage(''); setInviteLink('')
    const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return setError(data.error || 'The account could not be updated.')
    setMessage('Account updated.')
    await load()
  }

  async function invite(user: User) {
    setError(''); setMessage(''); setInviteLink(''); setCopied(false)
    const response = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}/invite`, { method: 'POST' })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return setError(data.error || 'The invite link could not be created.')
    setInviteLink(data.inviteUrl)
    setMessage(`New invite link for ${user.name} (valid 24 hours).`)
  }

  async function copyInvite() {
    try { await navigator.clipboard.writeText(inviteLink); setCopied(true) } catch { setCopied(false) }
  }

  const visibleUsers = users.filter((user) => roleFilter === 'ALL' || user.role === roleFilter)

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <h2 className="flex items-center gap-2 font-heading text-sm font-bold"><UserPlus size={16} className="text-primary" aria-hidden="true" /> Create staff account</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">Student and lecturer logins are created from their record pages. Use this for HODs and fellow administrators.</p>
          <form onSubmit={createAccount} className="mt-4 flex flex-col gap-4">
            <label className={label}>Full name<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Dr. Selam Tesfaye" className={input} /></label>
            <label className={label}>Email<input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="selam@university.edu" className={input} /></label>
            <label className={label}>Role
              <select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} className={input}>
                <option value="HOD">Head of Department</option>
                <option value="ADMIN">Administrator</option>
              </select>
            </label>
            <label className={label}>Department
              <select value={form.departmentId} onChange={(event) => setForm({ ...form, departmentId: event.target.value })} disabled={form.role !== 'HOD'} className={`${input} disabled:opacity-50`}>
                <option value="">{form.role === 'HOD' ? 'Select department' : 'Not needed'}</option>
                {departments.map((department) => <option key={department.id} value={department.id}>{department.code} · {department.name}{department.hodName ? ` (HOD: ${department.hodName})` : ''}</option>)}
              </select>
            </label>
            <button disabled={busy} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {busy ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
              {busy ? 'Creating…' : 'Create account & invite link'}
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <h2 className="flex items-center gap-2 font-heading text-sm font-bold"><Building2 size={16} className="text-primary" aria-hidden="true" /> Departments</h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            {departments.map((department) => (
              <li key={department.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-bold">{department.code} · {department.name}</p>
                  <p className="text-xs text-muted-foreground">{department.students} students · {department.lecturers} lecturers · {department.courses} courses</p>
                </div>
                {department.hodName ? <Badge tone="success">HOD set</Badge> : <Badge tone="warning">No HOD</Badge>}
              </li>
            ))}
          </ul>
          <form onSubmit={createDepartment} className="mt-4 border-t border-border pt-4">
            <p className="text-xs font-bold">Add department</p>
            <div className="mt-2 grid grid-cols-[1fr_110px] gap-2">
              <label className="sr-only" htmlFor="dept-name">Department name</label>
              <input id="dept-name" required value={deptForm.name} onChange={(event) => setDeptForm({ ...deptForm, name: event.target.value })} placeholder="Information Systems" className={input} />
              <label className="sr-only" htmlFor="dept-code">Department code</label>
              <input id="dept-code" required value={deptForm.code} onChange={(event) => setDeptForm({ ...deptForm, code: event.target.value.toUpperCase() })} placeholder="IS" maxLength={12} className={input} />
            </div>
            <button disabled={busy} className="mt-3 h-10 rounded-xl border border-border px-4 text-xs font-bold text-primary hover:bg-accent disabled:opacity-50">Add department</button>
          </form>
        </section>
      </div>

      <section className="rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-heading text-sm font-bold">Accounts</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{loading ? 'Loading…' : `${visibleUsers.length} of ${users.length} accounts`}</p>
          </div>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="role-filter">Filter by role</label>
            <select id="role-filter" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className="h-9 rounded-lg border border-input bg-card px-2 text-xs">
              <option value="ALL">All roles</option>
              <option value="ADMIN">Administrators</option>
              <option value="HOD">Heads of Department</option>
              <option value="LECTURER">Lecturers</option>
              <option value="STUDENT">Students</option>
            </select>
            <button type="button" onClick={() => { void load() }} className="text-xs font-bold text-primary">Refresh</button>
          </div>
        </div>

        {error && <p role="alert" className="mx-5 mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive sm:mx-6">{error}</p>}
        {message && <p role="status" className="mx-5 mt-4 rounded-xl bg-success/10 px-4 py-3 text-sm text-success sm:mx-6">{message}</p>}
        {inviteLink && (
          <div className="mx-5 mt-3 rounded-xl border border-success/30 bg-success/5 p-3 sm:mx-6">
            <p className="break-all text-[11px] leading-5">{inviteLink}</p>
            <button type="button" onClick={copyInvite} className="mt-2 flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-bold hover:bg-muted">
              <Copy size={13} aria-hidden="true" /> {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        )}

        {loading ? (
          <p className="px-5 py-8 text-sm text-muted-foreground sm:px-6">Loading accounts…</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-[10px] font-bold uppercase tracking-[.12em] text-muted-foreground">
                  <th className="px-4 py-3">Account</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Department</th><th className="px-4 py-3">Access</th><th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleUsers.map((user) => (
                  <tr key={user.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{user.name}</p>
                      <p className="text-xs text-muted-foreground">{user.email}{user.ugr ? ` · ${user.ugr}` : user.staffId ? ` · ${user.staffId}` : ''}</p>
                    </td>
                    <td className="px-4 py-3">
                      {user.role === 'ADMIN' || user.role === 'HOD' ? (
                        <select
                          value={user.role}
                          aria-label={`Role for ${user.name}`}
                          onChange={(event) => {
                            const nextRole = event.target.value
                            if (nextRole === 'HOD' && !user.departmentId) { setError('Assign a department to this account before making them HOD.'); return }
                            void patch(user.id, { role: nextRole, departmentId: nextRole === 'ADMIN' ? null : user.departmentId })
                          }}
                          className="h-9 rounded-lg border border-input bg-card px-2 text-xs"
                        >
                          <option value="ADMIN">Administrator</option>
                          <option value="HOD">Head of Department</option>
                        </select>
                      ) : <Badge tone="primary">{ROLE_LABEL[user.role] ?? user.role}</Badge>}
                    </td>
                    <td className="px-4 py-3">
                      {user.role === 'HOD' ? (
                        <select
                          value={user.departmentId ?? ''}
                          aria-label={`Department for ${user.name}`}
                          onChange={(event) => { void patch(user.id, { departmentId: event.target.value || null }) }}
                          className="h-9 rounded-lg border border-input bg-card px-2 text-xs"
                        >
                          <option value="">Select department</option>
                          {departments.map((department) => <option key={department.id} value={department.id}>{department.code} · {department.name}</option>)}
                        </select>
                      ) : <span className="text-xs text-muted-foreground">{user.departmentName ?? '—'}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        {user.status === 'DISABLED' ? <Badge tone="danger">Disabled</Badge> : <Badge tone="success">Active</Badge>}
                        <span className="text-[11px] text-muted-foreground">
                          {user.activated ? (user.lastLoginAt ? `Last login ${new Date(user.lastLoginAt).toLocaleDateString()}` : 'Password set') : 'Pending activation'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        {user.status === 'ACTIVE' && <button type="button" onClick={() => { void invite(user) }} className="rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-bold text-primary hover:bg-accent">{user.activated ? 'Reset link' : 'Invite'}</button>}
                        <button
                          type="button"
                          onClick={() => { void patch(user.id, { status: user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' }) }}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${user.status === 'ACTIVE' ? 'border-destructive/30 text-destructive hover:bg-destructive/5' : 'border-border text-primary hover:bg-accent'}`}
                        >
                          {user.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

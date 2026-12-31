'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Copy, LoaderCircle, Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui-kit'

type Resource = 'students' | 'lecturers' | 'courses' | 'classrooms'
type Rec = Record<string, any>
type Option = { id: string; label: string; departmentId?: string | null }

const TITLES: Record<Resource, { singular: string; plural: string; subtitle: string }> = {
  students: { singular: 'student', plural: 'Students', subtitle: 'Enroll students, keep their details current, and issue activation links.' },
  lecturers: { singular: 'lecturer', plural: 'Lecturers', subtitle: 'Lecturer records own courses and open attendance sessions.' },
  courses: { singular: 'course', plural: 'Courses', subtitle: 'Each course is assigned to one lecturer and belongs to one department.' },
  classrooms: { singular: 'classroom', plural: 'Classrooms', subtitle: 'Rooms used when opening attendance sessions.' },
}

const input = 'mt-1.5 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15'
const label = 'text-xs font-bold'

export default function ResourceManager({
  resource,
  departments = [],
  isAdmin,
}: {
  resource: Resource
  departments?: Option[]
  isAdmin: boolean
}) {
  const [records, setRecords] = useState<Rec[]>([])
  const [lecturers, setLecturers] = useState<Rec[]>([])
  const [courses, setCourses] = useState<Rec[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [inviteLink, setInviteLink] = useState('')
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/management/${resource}`, { cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Records could not be loaded.')
      setRecords(data.records ?? [])
      if (resource === 'courses' || resource === 'students') {
        const lecturerResponse = await fetch('/api/management/lecturers', { cache: 'no-store' })
        const lecturerData = await lecturerResponse.json().catch(() => ({}))
        if (lecturerResponse.ok) setLecturers(lecturerData.records ?? [])
      }
      if (resource === 'students') {
        const courseResponse = await fetch('/api/management/courses', { cache: 'no-store' })
        const courseData = await courseResponse.json().catch(() => ({}))
        if (courseResponse.ok) setCourses(courseData.records ?? [])
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Records could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [resource])

  useEffect(() => { setEditingId(null); setForm({}); setMessage(''); setError(''); setInviteLink(''); void load() }, [load])

  const set = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }))

  function startEdit(record: Rec) {
    setEditingId(String(record._id))
    setMessage(''); setError(''); setInviteLink('')
    setForm({
      fullName: record.fullName ?? '',
      ugr: record.ugr ?? '',
      phone: record.phone ?? record.phoneNumber ?? '',
      campus: record.campus ?? '',
      staffId: record.staffId ?? '',
      email: record.email ?? '',
      code: record.code ?? '',
      name: record.name ?? '',
      lecturerId: String(record.lecturerId?._id || record.lecturerId || ''),
      latitude: String(record.latitude ?? ''),
      longitude: String(record.longitude ?? ''),
      radiusMeters: String(record.radiusMeters ?? 100),
      departmentId: String(record.departmentId ?? record.department_id ?? (isAdmin ? '' : record.departmentId ?? '')),
      courseIds: (record.courses ?? record.registeredCourseIds ?? []).map((course: any) => typeof course === 'string' ? course : course._id).join(','),
    })
  }

  function reset() {
    setEditingId(null); setForm({}); setError(''); setMessage('')
  }

  const formDepartment = isAdmin ? form.departmentId || '' : ''

  const courseOptions = useMemo(
    () => courses.filter((course) => !isAdmin || !formDepartment || course.departmentId === formDepartment),
    [courses, isAdmin, formDepartment],
  )
  const lecturerOptions = useMemo(
    () => lecturers.filter((lecturer) => !isAdmin || !formDepartment || lecturer.departmentId === formDepartment),
    [lecturers, isAdmin, formDepartment],
  )

  function toggleCourse(id: string) {
    const current = (form.courseIds || '').split(',').filter(Boolean)
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    set('courseIds', next.join(','))
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    try {
      let payload: Record<string, any>
      if (resource === 'students') {
        payload = {
          id: editingId ?? undefined,
          fullName: form.fullName ?? '', ugr: form.ugr ?? '', phone: form.phone ?? '', campus: form.campus ?? '',
          departmentId: isAdmin ? form.departmentId || undefined : undefined,
          courseIds: (form.courseIds || '').split(',').filter(Boolean),
        }
      } else if (resource === 'lecturers') {
        payload = { id: editingId ?? undefined, fullName: form.fullName ?? '', staffId: form.staffId ?? '', campus: form.campus ?? '', email: form.email ?? '', departmentId: isAdmin ? form.departmentId || undefined : undefined }
      } else if (resource === 'courses') {
        payload = { id: editingId ?? undefined, code: form.code ?? '', name: form.name ?? '', lecturerId: form.lecturerId ?? '', departmentId: isAdmin ? form.departmentId || undefined : undefined }
      } else {
        payload = {
          id: editingId ?? undefined, name: form.name ?? '', campus: form.campus ?? '',
          latitude: Number(form.latitude), longitude: Number(form.longitude), radiusMeters: Number(form.radiusMeters || 100),
          departmentId: isAdmin ? form.departmentId || undefined : undefined,
        }
      }
      const response = await fetch(`/api/management/${resource}`, {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'The record could not be saved.')
      setMessage(editingId ? 'Changes saved.' : `${TITLES[resource].singular[0].toUpperCase()}${TITLES[resource].singular.slice(1)} added. Issue an invite link so they can sign in.`)
      reset()
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The record could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(record: Rec) {
    if (!window.confirm(`Delete ${record.fullName || record.name || record.code}? This cannot be undone.`)) return
    setError(''); setMessage(''); setInviteLink('')
    const query = new URLSearchParams({ id: String(record._id) })
    if (resource === 'students' && record.userId) query.set('userId', String(record.userId))
    const response = await fetch(`/api/management/${resource}?${query.toString()}`, { method: 'DELETE' })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return setError(data.error || 'The record could not be deleted.')
    setMessage('Record deleted.')
    await load()
  }

  async function invite(record: Rec) {
    const userId = record.userId
    if (!userId) return setError('This record has no linked login account.')
    setError(''); setMessage(''); setInviteLink(''); setCopied(false)
    const response = await fetch(`/api/admin/users/${encodeURIComponent(String(userId))}/invite`, { method: 'POST' })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return setError(data.error || 'The invite link could not be created.')
    setInviteLink(data.inviteUrl)
  }

  async function copyInvite() {
    try { await navigator.clipboard.writeText(inviteLink); setCopied(true) } catch { setCopied(false) }
  }

  const addDisabled = isAdmin && !formDepartment

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-sm font-bold">{editingId ? `Edit ${TITLES[resource].singular}` : `Add ${TITLES[resource].singular}`}</h2>
          {editingId && <button type="button" onClick={reset} className="text-xs font-bold text-primary">Cancel</button>}
        </div>
        <form onSubmit={submit} className="mt-4 flex flex-col gap-4">
          {isAdmin && (
            <label className={label}>Department
              <select value={form.departmentId ?? ''} onChange={(event) => { set('departmentId', event.target.value); set('lecturerId', ''); set('courseIds', '') }} className={input}>
                <option value="">Select a department</option>
                {departments.map((department) => <option key={department.id} value={department.id}>{department.label}</option>)}
              </select>
            </label>
          )}

          {resource === 'students' && (
            <>
              <label className={label}>Full name<input required value={form.fullName ?? ''} onChange={(event) => set('fullName', event.target.value)} placeholder="e.g. Abebe Kebede" className={input} /></label>
              <label className={label}>University registration number<input required value={form.ugr ?? ''} onChange={(event) => set('ugr', event.target.value)} placeholder="UGR/12345/26" className={input} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className={label}>Campus<input required value={form.campus ?? ''} onChange={(event) => set('campus', event.target.value)} placeholder="AU Woliso Campus" className={input} /></label>
                <label className={label}>Phone<input value={form.phone ?? ''} onChange={(event) => set('phone', event.target.value)} placeholder="09XXXXXXXX" inputMode="tel" className={input} /></label>
              </div>
              <fieldset>
                <legend className={label}>Enrolled courses</legend>
                {courseOptions.length === 0 ? <p className="mt-1.5 text-xs text-muted-foreground">{isAdmin ? 'Select a department to list its courses.' : 'No courses exist in your department yet.'}</p> : (
                  <div className="mt-2 flex max-h-40 flex-col gap-1.5 overflow-auto rounded-xl border border-border p-3">
                    {courseOptions.map((course) => {
                      const selected = (form.courseIds || '').split(',').includes(String(course._id))
                      return (
                        <label key={course._id} className="flex items-center gap-2 text-xs">
                          <input type="checkbox" checked={selected} onChange={() => toggleCourse(String(course._id))} className="size-4 accent-[var(--primary)]" />
                          <span className="font-semibold">{course.code}</span> <span className="text-muted-foreground">{course.name}</span>
                        </label>
                      )
                    })}
                  </div>
                )}
              </fieldset>
            </>
          )}

          {resource === 'lecturers' && (
            <>
              <label className={label}>Full name<input required value={form.fullName ?? ''} onChange={(event) => set('fullName', event.target.value)} placeholder="Dr. Ama Mensah" className={input} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className={label}>Staff ID<input required value={form.staffId ?? ''} onChange={(event) => set('staffId', event.target.value)} placeholder="STAFF001" className={input} /></label>
                <label className={label}>Campus<input required value={form.campus ?? ''} onChange={(event) => set('campus', event.target.value)} placeholder="Main Campus" className={input} /></label>
              </div>
              <label className={label}>Login email (optional)<input type="email" value={form.email ?? ''} onChange={(event) => set('email', event.target.value)} placeholder="Defaults to staff ID @attendly.local" className={input} /></label>
            </>
          )}

          {resource === 'courses' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className={label}>Course code<input required value={form.code ?? ''} onChange={(event) => set('code', event.target.value.toUpperCase())} placeholder="CS201" className={input} /></label>
                <label className={label}>Course name<input required value={form.name ?? ''} onChange={(event) => set('name', event.target.value)} placeholder="Algorithms" className={input} /></label>
              </div>
              <label className={label}>Lecturer
                <select required value={form.lecturerId ?? ''} onChange={(event) => set('lecturerId', event.target.value)} className={input}>
                  <option value="">Select a lecturer</option>
                  {lecturerOptions.map((lecturer) => <option key={lecturer._id} value={lecturer._id}>{lecturer.fullName} · {lecturer.staffId}</option>)}
                </select>
                {isAdmin && formDepartment && lecturerOptions.length === 0 && <span className="mt-1 block text-[11px] font-normal text-muted-foreground">No lecturers in that department yet.</span>}
              </label>
            </>
          )}

          {resource === 'classrooms' && (
            <>
              <label className={label}>Room name<input required value={form.name ?? ''} onChange={(event) => set('name', event.target.value)} placeholder="Room B204" className={input} /></label>
              <label className={label}>Campus<input required value={form.campus ?? ''} onChange={(event) => set('campus', event.target.value)} placeholder="Main Campus" className={input} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className={label}>Latitude<input required type="number" step="any" value={form.latitude ?? ''} onChange={(event) => set('latitude', event.target.value)} placeholder="8.5400" className={input} /></label>
                <label className={label}>Longitude<input required type="number" step="any" value={form.longitude ?? ''} onChange={(event) => set('longitude', event.target.value)} placeholder="37.9700" className={input} /></label>
              </div>
              <label className={label}>Radius (meters)<input required type="number" min={10} value={form.radiusMeters ?? '100'} onChange={(event) => set('radiusMeters', event.target.value)} className={input} /></label>
            </>
          )}

          {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
          {message && <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">{message}</p>}
          <button disabled={busy || addDisabled} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {busy ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
            {busy ? 'Saving…' : editingId ? 'Save changes' : `Add ${TITLES[resource].singular}`}
          </button>
          {addDisabled && <p className="text-[11px] text-muted-foreground">Choose a department before saving.</p>}
        </form>

        {inviteLink && (
          <div className="mt-5 rounded-xl border border-success/30 bg-success/5 p-3">
            <p className="text-xs font-bold text-success">Single-use invite link (valid 24 hours)</p>
            <p className="mt-1.5 break-all text-[11px] leading-5">{inviteLink}</p>
            <button type="button" onClick={copyInvite} className="mt-2 flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-bold hover:bg-muted">
              <Copy size={13} aria-hidden="true" /> {copied ? 'Copied' : 'Copy link'}
            </button>
            <p className="mt-2 text-[11px] text-muted-foreground">Send this to the person privately. They set their own password; you never see it.</p>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-heading text-sm font-bold">{TITLES[resource].plural}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{loading ? 'Loading…' : `${records.length} record${records.length === 1 ? '' : 's'}`}</p>
          </div>
          <button type="button" onClick={() => { void load() }} className="text-xs font-bold text-primary">Refresh</button>
        </div>
        {loading ? (
          <p className="px-5 py-8 text-sm text-muted-foreground sm:px-6">Loading records…</p>
        ) : records.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground sm:px-6">No {resource} yet. Add the first one using the form.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-[10px] font-bold uppercase tracking-[.12em] text-muted-foreground">
                  {resource === 'students' && <><th className="px-4 py-3">Student</th><th className="px-4 py-3">UGR</th><th className="px-4 py-3">Courses</th><th className="px-4 py-3">Account</th></>}
                  {resource === 'lecturers' && <><th className="px-4 py-3">Lecturer</th><th className="px-4 py-3">Staff ID</th><th className="px-4 py-3">Campus</th></>}
                  {resource === 'courses' && <><th className="px-4 py-3">Course</th><th className="px-4 py-3">Lecturer</th><th className="px-4 py-3">Students</th></>}
                  {resource === 'classrooms' && <><th className="px-4 py-3">Room</th><th className="px-4 py-3">Campus</th><th className="px-4 py-3">Radius</th></>}
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {records.map((record) => (
                  <tr key={String(record._id)}>
                    {resource === 'students' && <><td className="px-4 py-3 font-semibold">{record.fullName}</td><td className="px-4 py-3 text-muted-foreground">{record.ugr}</td><td className="max-w-[160px] px-4 py-3 text-xs text-muted-foreground" title={(record.registeredCourses ?? []).join(', ')}>{(record.courses ?? []).length ? (record.courses as Rec[]).map((course) => course.code).join(', ') : (record.registeredCourses ?? []).join(', ') || '—'}</td><td className="px-4 py-3">{record.activated ? <Badge tone="success">Active</Badge> : <Badge tone="warning">Pending activation</Badge>}</td></>}
                    {resource === 'lecturers' && <><td className="px-4 py-3 font-semibold">{record.fullName}</td><td className="px-4 py-3 text-muted-foreground">{record.staffId}</td><td className="px-4 py-3 text-muted-foreground">{record.campus}</td></>}
                    {resource === 'courses' && <><td className="px-4 py-3"><p className="font-semibold">{record.code}</p><p className="text-xs text-muted-foreground">{record.name}</p></td><td className="px-4 py-3 text-muted-foreground">{record.lecturerId?.fullName ?? 'Unassigned'}</td><td className="px-4 py-3 text-muted-foreground">{(record.studentIds ?? []).length}</td></>}
                    {resource === 'classrooms' && <><td className="px-4 py-3 font-semibold">{record.name}</td><td className="px-4 py-3 text-muted-foreground">{record.campus}</td><td className="px-4 py-3 text-muted-foreground">{record.radiusMeters} m</td></>}
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        {(resource === 'students' || resource === 'lecturers') && record.userId && (
                          <button type="button" onClick={() => { void invite(record) }} className="rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-bold text-primary hover:bg-accent">Invite</button>
                        )}
                        {resource === 'courses' && <a href={`${isAdmin ? '/admin' : '/hod'}/courses/${record._id}`} className="rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-bold text-primary hover:bg-accent">Open</a>}
                        <button type="button" onClick={() => startEdit(record)} aria-label={`Edit ${record.fullName || record.name}`} className="grid size-8 place-items-center rounded-lg border border-border text-primary hover:bg-accent"><Pencil size={13} aria-hidden="true" /></button>
                        <button type="button" onClick={() => { void remove(record) }} aria-label={`Delete ${record.fullName || record.name}`} className="grid size-8 place-items-center rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/5"><Trash2 size={13} aria-hidden="true" /></button>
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

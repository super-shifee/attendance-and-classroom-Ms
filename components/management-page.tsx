'use client'

import { useEffect, useState } from 'react'

type Resource = 'courses' | 'lecturers' | 'classrooms' | 'students'
type RecordItem = Record<string, any>

const config = {
  courses: { title: 'My courses', subtitle: 'Manage courses available for attendance sessions.' },
  lecturers: { title: 'Lecturers', subtitle: 'Manage the lecturer records that own courses and sessions.' },
  classrooms: { title: 'Classrooms', subtitle: 'Manage physical rooms used by attendance sessions.' },
  students: { title: 'Students', subtitle: 'Register official UGRs and enroll students in courses.' },
} as const

export default function ManagementPage({ resource }: { resource: Resource }) {
  const [records, setRecords] = useState<RecordItem[]>([])
  const [lecturers, setLecturers] = useState<RecordItem[]>([])
  const [courses, setCourses] = useState<RecordItem[]>([])
  const [form, setForm] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [courseFilter, setCourseFilter] = useState('')
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [notification, setNotification] = useState({ audience: 'all', courseId: '', message: '' })
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([])
  const [notificationResult, setNotificationResult] = useState('')

  async function load() {
    setLoading(true); setErrorMessage('')
    try {
      const response = await fetch(`/api/management/${resource}`, { cache: 'no-store' }); const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Records could not be loaded.')
      setRecords(data.records || [])
      if (resource === 'courses' || resource === 'students') { const lecturerResponse = await fetch('/api/management/lecturers', { cache: 'no-store' }); const lecturerData = await lecturerResponse.json(); if (lecturerResponse.ok) setLecturers(lecturerData.records || []) }
      if (resource === 'students') { const courseResponse = await fetch('/api/management/courses', { cache: 'no-store' }); const courseData = await courseResponse.json(); if (courseResponse.ok) setCourses(courseData.records || []) }
    } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : 'Records could not be loaded.') } finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [resource])
  const update = (name: string, value: string) => setForm((current) => ({ ...current, [name]: value }))
  const startEdit = (record: RecordItem) => { setEditing(String(record._id)); setForm({ ...record, lecturerId: String(record.lecturerId?._id || record.lecturerId || ''), latitude: String(record.latitude ?? ''), longitude: String(record.longitude ?? ''), radiusMeters: String(record.radiusMeters ?? 100), courseIds: (record.courses || []).map((course: RecordItem) => course._id).join(',') }); setMessage(''); setErrorMessage('') }
  const reset = () => { setEditing(null); setForm({}); setMessage(''); setErrorMessage('') }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setMessage(''); setErrorMessage('')
    try {
      const payload = resource === 'students'
        ? { id: editing ?? undefined, fullName: (form.fullName || '').trim(), ugr: (form.ugr || '').trim(), department: (form.department || 'Computer Science').trim(), campus: (form.campus || 'AU Woliso Campus').trim(), phone: (form.phone || '').trim(), courseIds: (form.courseIds || '').split(',').filter(Boolean) }
        : editing ? { ...form, id: editing } : form
      const response = await fetch(`/api/management/${resource}`, { method: editing ? 'PUT' : 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not save record.')
      setMessage(editing ? 'Changes saved to MongoDB.' : 'Record saved to MongoDB.')
      reset()
      await load()
    } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : 'Could not save record.') } finally { setSaving(false) }
  }
  async function remove(record: RecordItem) {
    if (!window.confirm(`Delete ${displayName(record)}?`)) return
    setErrorMessage(''); setMessage('')
    const response = await fetch(`/api/management/${resource}?id=${encodeURIComponent(record._id)}`, { method: 'DELETE' }); const data = await response.json()
    if (!response.ok) setErrorMessage(data.error || 'Could not delete record.'); else { setMessage('Record deleted from MongoDB.'); await load() }
  }
  return <section className="space-y-6"><Heading title={config[resource].title} subtitle={config[resource].subtitle} />
    <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
      <form onSubmit={submit} className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><div className="flex items-center justify-between"><h3 className="text-sm font-bold">{editing ? 'Edit record' : `Add ${resource.slice(0, -1)}`}</h3>{editing && <button type="button" onClick={reset} className="text-xs font-bold text-[#5046e5]">Cancel</button>}</div>
        {resource === 'courses' && <><Field label="Course code" value={form.code || ''} onChange={(v) => update('code', v)} placeholder="CS301" /><Field label="Course name" value={form.name || ''} onChange={(v) => update('name', v)} placeholder="Data Structures" /><SelectField label="Lecturer" value={form.lecturerId || ''} onChange={(v) => update('lecturerId', v)} options={lecturers.map((item) => [item._id, `${item.fullName} · ${item.staffId}`])} /></>}
        {resource === 'lecturers' && <><Field label="Full name" value={form.fullName || ''} onChange={(v) => update('fullName', v)} placeholder="Dr. Daniel Owusu" /><Field label="Staff ID" value={form.staffId || ''} onChange={(v) => update('staffId', v)} placeholder="DAN001" /><Field label="Campus" value={form.campus || ''} onChange={(v) => update('campus', v)} placeholder="Main Campus" /></>}
        {resource === 'students' && <><Field label="Full name" value={form.fullName || ''} onChange={(v) => update('fullName', v)} placeholder="Student full name" /><Field label="University registration number" value={form.ugr || ''} onChange={(v) => update('ugr', v)} placeholder="Official UGR" /><Field label="Department" value={form.department || 'Computer Science'} onChange={(v) => update('department', v)} placeholder="Computer Science" /><Field label="Campus" value={form.campus || 'AU Woliso Campus'} onChange={(v) => update('campus', v)} placeholder="AU Woliso Campus" /><Field label="Ethiopian phone number" value={form.phone || ''} onChange={(v) => update('phone', v)} placeholder="0938158413" pattern="09[0-9]{8}" /><fieldset className="mt-4"><legend className="text-xs font-semibold">Registered courses</legend><div className="mt-2 grid gap-2">{courses.map((item) => <label key={item._id} className="flex items-center gap-2 text-xs font-normal"><input type="checkbox" checked={(form.courseIds || '').split(',').filter(Boolean).includes(item._id)} onChange={(event) => { const selected = new Set((form.courseIds || '').split(',').filter(Boolean)); event.target.checked ? selected.add(item._id) : selected.delete(item._id); update('courseIds', [...selected].join(',')) }} />{item.code} · {item.name}</label>)}</div></fieldset></>}
        {resource === 'classrooms' && <><Field label="Room name" value={form.name || ''} onChange={(v) => update('name', v)} placeholder="Room B204" /><Field label="Campus" value={form.campus || ''} onChange={(v) => update('campus', v)} placeholder="Main Campus" /><div className="grid grid-cols-2 gap-3"><Field label="Latitude" value={form.latitude || ''} onChange={(v) => update('latitude', v)} placeholder="5.6037" type="number" /><Field label="Longitude" value={form.longitude || ''} onChange={(v) => update('longitude', v)} placeholder="-0.1870" type="number" /></div><Field label="Radius in meters" value={form.radiusMeters || '100'} onChange={(v) => update('radiusMeters', v)} placeholder="100" type="number" /></>}
        <button disabled={saving} className="mt-6 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-xs font-bold text-white disabled:opacity-60">{saving ? 'Saving…' : editing ? 'Save changes' : 'Save record'}</button>
        {message && <p role="status" className="mt-3 text-xs font-semibold text-[#269b77]">{message}</p>}{errorMessage && <p role="alert" className="mt-3 text-xs font-semibold text-red-600">{errorMessage}</p>}
      </form>
      <section className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-bold">Saved records</h3><div className="flex gap-3">{resource === 'students' && <><select aria-label="Filter students by course" value={courseFilter} onChange={(event) => setCourseFilter(event.target.value)} className="rounded-lg border px-2 py-2 text-xs"><option value="">All courses</option>{courses.map((item) => <option key={item._id} value={item._id}>{item.code}</option>)}</select><button onClick={() => setNotificationOpen(true)} className="rounded-lg bg-[#5046e5] px-3 py-2 text-xs font-bold text-white">Send Notification to All</button></>}<button onClick={() => void load()} className="text-xs font-bold text-[#5046e5]">Refresh</button></div></div>{loading ? <p className="mt-6 text-sm text-[#858698]">Loading MongoDB records…</p> : records.length === 0 ? <p className="mt-6 rounded-xl bg-[#fff8e8] p-4 text-sm text-[#956b14]">No {resource} exist yet. Add the first real record using the form.</p> : <div className="mt-4 space-y-3">{records.filter((record) => resource !== 'students' || !courseFilter || (record.courses || []).some((course: RecordItem) => course._id === courseFilter)).map((record) => <div key={record._id} className="flex items-center justify-between gap-4 rounded-xl border border-[#eef0f5] p-4"><div><p className="text-sm font-bold">{displayName(record)}</p><p className="mt-1 text-xs text-[#858698]">{detail(record, resource)}</p></div><div className="flex shrink-0 gap-3"><button onClick={() => startEdit(record)} className="text-xs font-bold text-[#5046e5]">Edit</button><button onClick={() => void remove(record)} className="text-xs font-bold text-red-600">Delete</button></div></div>)}</div>}</section>
    </div>
    {notificationOpen && resource === 'students' && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/30 p-4"><div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><h3 className="text-lg font-bold">Send student notification</h3><button onClick={() => setNotificationOpen(false)} aria-label="Close" className="text-xl">×</button></div><p className="mt-1 text-sm text-[#858698]">SMS gateway setup is required before messages can be delivered.</p><label className="mt-5 block text-xs font-semibold">Recipients<select value={notification.audience} onChange={(event) => setNotification({ ...notification, audience: event.target.value })} className="mt-2 w-full rounded-lg border p-3 text-sm"><option value="all">All students</option><option value="course">By course</option><option value="selected">Selected students</option></select></label>{notification.audience === 'selected' && <div className="mt-3 max-h-32 space-y-2 overflow-auto rounded-lg border p-3">{records.map((record) => <label key={record._id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={selectedStudentIds.includes(record._id)} onChange={(event) => setSelectedStudentIds((current) => event.target.checked ? [...current, record._id] : current.filter((id) => id !== record._id))}/>{record.fullName} · {record.phone || 'No phone'}</label>)}</div>}{notification.audience === 'course' && <select value={notification.courseId} onChange={(event) => setNotification({ ...notification, courseId: event.target.value })} className="mt-3 w-full rounded-lg border p-3 text-sm"><option value="">Select course</option>{courses.map((item) => <option key={item._id} value={item._id}>{item.code} · {item.name}</option>)}</select>}<textarea required value={notification.message} onChange={(event) => setNotification({ ...notification, message: event.target.value })} placeholder="Dear students, your class will be held tomorrow at 10:00 AM." className="mt-3 min-h-28 w-full rounded-lg border p-3 text-sm"/><p className="mt-2 text-xs text-[#858698]">Recipients: {notification.audience === 'selected' ? selectedStudentIds.length : records.filter((record) => notification.audience !== 'course' || (record.courses || []).some((course: RecordItem) => course._id === notification.courseId)).length}</p>{notificationResult && <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{notificationResult}</p>}<div className="mt-5 flex justify-end gap-3"><button onClick={() => setNotificationOpen(false)} className="rounded-lg border px-4 py-2 text-xs font-bold">Cancel</button><button onClick={() => setNotificationResult('SMS provider is not configured. Add a server-side SMS gateway before sending live messages.')} disabled={!notification.message.trim()} className="rounded-lg bg-[#5046e5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Confirm send</button></div></div></div>}
  </section>
}
function displayName(record: RecordItem) { return record.code ? `${record.code} · ${record.name}` : record.fullName || record.name }
function detail(record: RecordItem, resource: Resource) { if (resource === 'courses') return `${record.lecturerId?.fullName || 'Unassigned lecturer'}`; if (resource === 'lecturers') return `${record.staffId} · ${record.campus}`; if (resource === 'students') return `${record.ugr} · ${record.campus}`; return `${record.campus} · ${record.latitude}, ${record.longitude}` }
function Field({ label, value, onChange, placeholder, type = 'text', pattern }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; type?: string; pattern?: string }) { return <label className="mt-4 block text-xs font-semibold">{label}<input required={label !== 'Ethiopian phone number'} pattern={pattern} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} type={type} step={type === 'number' ? 'any' : undefined} className="mt-2 w-full rounded-lg border p-3 text-sm" /></label> }
function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[][] }) { return <label className="mt-4 block text-xs font-semibold">{label}<select required value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 w-full rounded-lg border p-3 text-sm"><option value="">Select lecturer</option>{options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label> }
function Heading({ title, subtitle }: { title: string; subtitle: string }) { return <div><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Workspace</p><h2 className="mt-2 text-3xl font-bold tracking-tight">{title}</h2><p className="mt-1 text-sm text-[#858698]">{subtitle}</p></div> }

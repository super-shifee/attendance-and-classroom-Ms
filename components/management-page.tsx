'use client'

import { useEffect, useState } from 'react'

type Resource = 'courses' | 'lecturers' | 'classrooms'
type RecordItem = Record<string, any>

export default function ManagementPage({ resource }: { resource: Resource }) {
  const [records, setRecords] = useState<RecordItem[]>([])
  const [lecturers, setLecturers] = useState<RecordItem[]>([])
  const [form, setForm] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const labels = { courses: ['My courses', 'Create courses that can be used for attendance sessions.'], lecturers: ['Lecturers', 'Create the lecturer records that own courses and sessions.'], classrooms: ['Classrooms', 'Create physical rooms used by attendance sessions.'] }[resource]

  async function load() {
    setLoading(true); setErrorMessage('')
    try {
      const response = await fetch(`/api/management/${resource}`); const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Records could not be loaded.')
      setRecords(data.records || [])
      if (resource === 'courses') { const lecturersResponse = await fetch('/api/management/lecturers'); const lecturerData = await lecturersResponse.json(); if (lecturersResponse.ok) setLecturers(lecturerData.records || []) }
    } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : 'Records could not be loaded.') } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [resource])
  function update(name: string, value: string) { setForm((current) => ({ ...current, [name]: value })) }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setMessage(''); setErrorMessage('')
    try { const response = await fetch(`/api/management/${resource}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Could not save record.'); setForm({}); setMessage('Saved to MongoDB.'); await load() } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : 'Could not save record.') } finally { setSaving(false) }
  }
  return <section className="space-y-6"><Heading eyebrow="Workspace" title={labels[0]} subtitle={labels[1]} /><div className="grid gap-6 xl:grid-cols-[360px_1fr]"><form onSubmit={submit} className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><h3 className="mb-5 text-sm font-bold">Add {resource.slice(0, -1)}</h3>{resource === 'courses' && <><Field label="Course code" value={form.code || ''} onChange={(value) => update('code', value)} placeholder="CS301" /><Field label="Course name" value={form.name || ''} onChange={(value) => update('name', value)} placeholder="Data Structures" /><label className="mt-4 block text-xs font-semibold">Lecturer<select required value={form.lecturerId || ''} onChange={(event) => update('lecturerId', event.target.value)} className="mt-2 w-full rounded-lg border p-3 text-sm"><option value="">Select lecturer</option>{lecturers.map((item) => <option key={item._id} value={item._id}>{item.fullName} · {item.staffId}</option>)}</select></label></>}{resource === 'lecturers' && <><Field label="Full name" value={form.fullName || ''} onChange={(value) => update('fullName', value)} placeholder="Dr. Daniel Owusu" /><Field label="Staff ID" value={form.staffId || ''} onChange={(value) => update('staffId', value)} placeholder="DAN001" /><Field label="Campus" value={form.campus || ''} onChange={(value) => update('campus', value)} placeholder="Main Campus" /></>}{resource === 'classrooms' && <><Field label="Room name" value={form.name || ''} onChange={(value) => update('name', value)} placeholder="Room B204" /><Field label="Campus" value={form.campus || ''} onChange={(value) => update('campus', value)} placeholder="Main Campus" /><div className="grid grid-cols-2 gap-3"><Field label="Latitude" value={form.latitude || ''} onChange={(value) => update('latitude', value)} placeholder="5.6037" type="number" /><Field label="Longitude" value={form.longitude || ''} onChange={(value) => update('longitude', value)} placeholder="-0.1870" type="number" /></div><Field label="Geofence radius (meters)" value={form.radiusMeters || '100'} onChange={(value) => update('radiusMeters', value)} placeholder="100" type="number" /></>}<button disabled={saving} className="mt-5 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save record'}</button>{message && <p role="status" className="mt-3 text-xs font-semibold text-emerald-700">{message}</p>}{errorMessage && <p role="alert" className="mt-3 text-xs font-semibold text-red-600">{errorMessage}</p>}</form><div className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><h3 className="mb-5 text-sm font-bold">Saved records <span className="font-normal text-slate-500">({records.length})</span></h3>{loading ? <p className="text-sm text-slate-500">Loading from MongoDB…</p> : records.length === 0 ? <p className="rounded-lg bg-[#fff8e8] p-4 text-sm text-[#956b14]">No records exist yet. Add the first one using the form.</p> : <div className="space-y-3">{records.map((item) => <div key={item._id} className="rounded-xl border p-4"><p className="font-semibold">{resource === 'courses' ? `${item.code} · ${item.name}` : resource === 'lecturers' ? item.fullName : item.name}</p><p className="mt-1 text-xs text-slate-500">{resource === 'courses' ? `${item.lecturerId?.fullName || 'Unassigned'} · ${item.lecturerId?.staffId || ''}` : resource === 'lecturers' ? `${item.staffId} · ${item.campus}` : `${item.campus} · ${item.radiusMeters}m radius`}</p><p className="mt-2 font-mono text-[10px] text-slate-400">ID: {item._id}</p></div>)}</div>}</div></div></section>
}
function Field({ label, value, onChange, placeholder, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; type?: string }) { return <label className="mt-4 block text-xs font-semibold">{label}<input required value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} type={type} step={type === 'number' ? 'any' : undefined} className="mt-2 w-full rounded-lg border p-3 text-sm" /></label> }
function Heading({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) { return <div><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">{eyebrow}</p><h2 className="mt-2 text-3xl font-bold tracking-tight">{title}</h2><p className="mt-1 text-sm text-[#858698]">{subtitle}</p></div> }

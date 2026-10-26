'use client'

import { useEffect, useMemo, useState } from 'react'
import { Pencil, Search, Trash2 } from 'lucide-react'

type StudentRecord = {
  _id: string
  fullName: string
  ugr: string
  department?: string
  campus: string
  phoneNumber?: string
  registeredCourses: string[]
  createdAt?: string
}

const courseOptions = ['Operating System', 'Java Programming', 'Software Engineering', 'Automata', 'Microprocessor', 'Database', 'Web Programming']
const emptyForm = { fullName: '', ugr: '', department: '', campus: '', phoneNumber: '', registeredCourses: [] as string[] }

export default function StudentRecords() {
  const [form, setForm] = useState(emptyForm)
  const [records, setRecords] = useState<StudentRecord[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function loadRecords() {
    const response = await fetch('/api/students', { cache: 'no-store' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Could not load student records.')
    setRecords(data.records)
  }

  useEffect(() => { loadRecords().catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not load student records.')) }, [])

  function updateField(field: keyof typeof emptyForm, value: string) { setForm((current) => ({ ...current, [field]: value })) }
  function toggleCourse(course: string) { setForm((current) => ({ ...current, registeredCourses: current.registeredCourses.includes(course) ? current.registeredCourses.filter((item) => item !== course) : [...current.registeredCourses, course] })) }
  function clearForm() { setForm(emptyForm); setEditingId(null); setMessage('') }

  async function saveRecord(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('')
    try {
      const response = await fetch(editingId ? `/api/students/${editingId}` : '/api/students', { method: editingId ? 'PATCH' : 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not save student record.')
      await loadRecords(); clearForm(); setMessage(editingId ? 'Student record updated.' : 'Student record saved.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save student record.') } finally { setBusy(false) }
  }

  async function deleteRecord(id: string) {
    if (!window.confirm('Delete this student record?')) return
    setError('')
    const response = await fetch(`/api/students/${id}`, { method: 'DELETE' })
    const data = await response.json()
    if (!response.ok) { setError(data.error || 'Could not delete student record.'); return }
    await loadRecords()
  }

  const visibleRecords = useMemo(() => records.filter((record) => `${record.fullName} ${record.ugr} ${record.department} ${record.phoneNumber}`.toLowerCase().includes(query.toLowerCase())), [records, query])
  const date = (value?: string) => value ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value)) : '—'

  return <div>
    <div className="mb-7"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Workspace</p><h2 className="mt-2 text-3xl font-bold tracking-tight">Student registration</h2><p className="mt-1 text-sm text-[#858698]">Register students and manage saved records from MongoDB.</p></div>
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(300px,390px)_minmax(0,1fr)]">
      <form onSubmit={saveRecord} className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><h3 className="mb-5 text-sm font-bold">{editingId ? 'Edit student' : 'Student information'}</h3><div className="flex flex-col gap-4">{[['fullName','Full Name'],['ugr','UGR'],['department','Department'],['campus','Campus'],['phoneNumber','Phone Number']].map(([field, label]) => <label key={field} className="text-xs font-bold">{label}<input required={field !== 'department'} value={form[field as keyof typeof form] as string} onChange={(event) => updateField(field as keyof typeof emptyForm, event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-[#5046e5]" /></label>)}<fieldset><legend className="text-xs font-bold">Registered Courses</legend><div className="mt-2 grid gap-2">{courseOptions.map((course) => <label key={course} className="flex items-center gap-2 text-xs font-normal"><input type="checkbox" checked={form.registeredCourses.includes(course)} onChange={() => toggleCourse(course)} />{course}</label>)}</div></fieldset></div>{error && <p role="alert" className="mt-4 text-xs font-semibold text-red-600">{error}</p>}{message && <p role="status" className="mt-4 text-xs font-semibold text-[#269b77]">{message}</p>}<div className="mt-6 flex flex-wrap gap-2"><button disabled={busy} className="rounded-xl bg-[#5046e5] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60">{busy ? 'Saving…' : 'Save Record'}</button><button type="button" onClick={clearForm} className="rounded-xl border px-4 py-2.5 text-xs font-bold">{editingId ? 'Cancel' : 'Clear Form'}</button></div></form>
      <section className="min-w-0 rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-bold">Saved student records</h3><div className="flex items-center rounded-lg border px-3"><Search size={15} className="text-[#aaaab8]"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search records" className="w-44 bg-transparent px-2 py-2 text-xs outline-none" /></div></div><div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-xs"><thead><tr className="border-b text-[10px] uppercase tracking-wider text-[#999baa]"><th className="px-3 py-3">No.</th><th className="px-3 py-3">Full Name</th><th className="px-3 py-3">UGR</th><th className="px-3 py-3">Department</th><th className="px-3 py-3">Campus</th><th className="px-3 py-3">Phone Number</th><th className="px-3 py-3">Registered Courses</th><th className="px-3 py-3">Registration Date</th><th className="px-3 py-3">Actions</th></tr></thead><tbody>{visibleRecords.map((record, index) => <tr className="border-b align-top last:border-0" key={record._id}><td className="px-3 py-4">{index + 1}</td><td className="px-3 py-4 font-semibold">{record.fullName || '—'}</td><td className="px-3 py-4">{record.ugr || '—'}</td><td className="px-3 py-4">{record.department || '—'}</td><td className="px-3 py-4">{record.campus || '—'}</td><td className="px-3 py-4 whitespace-nowrap">{record.phoneNumber || '—'}</td><td className="max-w-[220px] px-3 py-4">{record.registeredCourses?.length ? record.registeredCourses.join(', ') : '—'}</td><td className="whitespace-nowrap px-3 py-4">{date(record.createdAt)}</td><td className="px-3 py-4"><div className="flex gap-2"><button onClick={() => { setEditingId(record._id); setForm({ fullName: record.fullName, ugr: record.ugr, department: record.department || '', campus: record.campus, phoneNumber: record.phoneNumber || '', registeredCourses: record.registeredCourses || [] }) }} aria-label={`Edit ${record.fullName}`}><Pencil size={15}/></button><button onClick={() => deleteRecord(record._id)} aria-label={`Delete ${record.fullName}`}><Trash2 size={15}/></button></div></td></tr>)}{!visibleRecords.length && <tr><td colSpan={9} className="px-3 py-10 text-center text-xs text-[#999baa]">No saved student records found.</td></tr>}</tbody></table></div></section>
    </div>
  </div>
}

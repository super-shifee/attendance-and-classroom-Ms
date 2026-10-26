'use client'

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'

type Student = { _id: string; fullName: string; ugr: string; department?: string; campus: string }

type Course = { _id: string; code: string; name: string }

export default function StudentManagement({ query, setQuery }: { query: string; setQuery: (value: string) => void }) {
  const [students, setStudents] = useState<Student[]>([])
  const [courses, setCourses] = useState<Course[]>([])
  const [form, setForm] = useState({ fullName: '', ugr: '', department: '', campus: 'Main Campus', courseId: '' })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function load() {
    const [studentResponse, optionResponse] = await Promise.all([fetch('/api/students'), fetch('/api/attendance/sessions')])
    const studentData = await studentResponse.json()
    const optionData = await optionResponse.json()
    if (!studentResponse.ok) throw new Error(studentData.error || 'Could not load students.')
    setStudents(studentData.students ?? [])
    setCourses(optionData.options?.courses ?? [])
  }

  useEffect(() => { load().catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not load students.')) }, [])

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true); setError(''); setMessage('')
    try {
      const response = await fetch('/api/students', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Student registration failed.')
      setStudents((current) => [...current, data.student].sort((a, b) => a.fullName.localeCompare(b.fullName)))
      setForm({ fullName: '', ugr: '', department: '', campus: 'Main Campus', courseId: '' })
      setMessage('Student registered successfully. They can now submit attendance when enrolled in the selected course.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Student registration failed.') } finally { setSaving(false) }
  }

  const visible = students.filter((student) => `${student.fullName} ${student.ugr} ${student.department ?? ''}`.toLowerCase().includes(query.toLowerCase()))
  return <><Heading eyebrow="Workspace" title="Students" subtitle="Register official student records before they submit attendance."/><div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]"><Card title="Register student"><form onSubmit={register} className="grid gap-3"><input required value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} placeholder="Full name" className="rounded-xl border px-3 py-3 text-sm"/><input required value={form.ugr} onChange={(event) => setForm({ ...form, ugr: event.target.value })} placeholder="Official UGR registration number" className="rounded-xl border px-3 py-3 text-sm"/><input value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} placeholder="Department (optional)" className="rounded-xl border px-3 py-3 text-sm"/><input required value={form.campus} onChange={(event) => setForm({ ...form, campus: event.target.value })} placeholder="Campus" className="rounded-xl border px-3 py-3 text-sm"/><select value={form.courseId} onChange={(event) => setForm({ ...form, courseId: event.target.value })} className="rounded-xl border px-3 py-3 text-sm"><option value="">Register without course enrollment</option>{courses.map((course) => <option key={course._id} value={course._id}>{course.code} · {course.name}</option>)}</select>{error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-800">{error}</p>}{message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">{message}</p>}<button disabled={saving} className="rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Registering…' : 'Register student'}</button></form></Card><Card title="Registered students"><Toolbar query={query} setQuery={setQuery}/><div className="grid gap-3">{visible.map((student) => <div key={student._id} className="rounded-xl border p-3"><b className="text-sm">{student.fullName}</b><p className="text-xs text-[#77798b]">{student.ugr} · {student.campus}</p></div>)}{visible.length === 0 && <p className="text-sm text-[#77798b]">No registered students found.</p>}</div></Card></div></>
}

function Heading({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) { return <div className="mb-7"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">{eyebrow}</p><h2 className="mt-2 text-3xl font-bold tracking-tight">{title}</h2><p className="mt-1 text-sm text-[#858698]">{subtitle}</p></div> }
function Card({ title, children }: { title: string; children: ReactNode }) { return <section className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><h3 className="mb-5 text-sm font-bold">{title}</h3>{children}</section> }
function Toolbar({ query, setQuery }: { query: string; setQuery: (value: string) => void }) { return <div className="mb-5 flex items-center rounded-lg border px-3"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search students" className="w-full bg-transparent px-2 py-2 text-xs outline-none"/></div> }

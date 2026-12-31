'use client'

import { useCallback, useEffect, useState } from 'react'
import { LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { WEEKDAYS } from '@/components/timetable/timetable-grid'

type CourseOption = { id: string; code: string; name: string }
type ClassroomOption = { id: string; name: string; campus: string }
type Entry = {
  id: string; courseId: string; courseCode: string; courseName: string; lecturerName: string
  classroomName: string | null; classroomCampus: string | null; dayOfWeek: number; startTime: string; endTime: string
}

const input = 'mt-1.5 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15'
const label = 'text-xs font-bold'

export default function TimetableManager({ courses, classrooms }: { courses: CourseOption[]; classrooms: ClassroomOption[] }) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '')
  const [classroomId, setClassroomId] = useState('')
  const [dayOfWeek, setDayOfWeek] = useState('0')
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('10:30')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/timetable', { cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (response.ok && Array.isArray(data.entries)) setEntries(data.entries)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(''); setMessage('')
    if (!courseId) return setError('Select a course first.')
    setBusy(true)
    try {
      const response = await fetch('/api/timetable', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ courseId, classroomId: classroomId || null, dayOfWeek: Number(dayOfWeek), startTime, endTime }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'The slot could not be saved.')
      setMessage('Timetable slot added.')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The slot could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(entry: Entry) {
    if (!window.confirm(`Remove ${entry.courseCode} on ${WEEKDAYS[entry.dayOfWeek]} at ${entry.startTime}?`)) return
    setError(''); setMessage('')
    const response = await fetch(`/api/timetable/${entry.id}`, { method: 'DELETE' })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return setError(data.error || 'The slot could not be removed.')
    setMessage('Timetable slot removed.')
    await load()
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="font-heading text-sm font-bold">Add a timetable slot</h2>
        <form onSubmit={add} className="mt-4 flex flex-col gap-4">
          <label className={label}>Course
            <select value={courseId} onChange={(event) => setCourseId(event.target.value)} className={input}>
              {courses.length === 0 && <option value="">No courses available</option>}
              {courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.name}</option>)}
            </select>
          </label>
          <label className={label}>Classroom
            <select value={classroomId} onChange={(event) => setClassroomId(event.target.value)} className={input}>
              <option value="">No room assigned</option>
              {classrooms.map((room) => <option key={room.id} value={room.id}>{room.name} · {room.campus}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>Day
              <select value={dayOfWeek} onChange={(event) => setDayOfWeek(event.target.value)} className={input}>
                {WEEKDAYS.map((day, index) => <option key={day} value={String(index)}>{day}</option>)}
              </select>
            </label>
            <label className={label}>Start time<input type="time" required value={startTime} onChange={(event) => setStartTime(event.target.value)} className={input} /></label>
            <label className={label}>End time<input type="time" required value={endTime} onChange={(event) => setEndTime(event.target.value)} className={input} /></label>
          </div>
          {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
          {message && <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">{message}</p>}
          <button disabled={busy || !courses.length} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {busy ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
            {busy ? 'Saving…' : 'Add slot'}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-heading text-sm font-bold">Current timetable</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{loading ? 'Loading…' : `${entries.length} slot${entries.length === 1 ? '' : 's'}`}</p>
          </div>
        </div>
        {loading ? (
          <p className="px-5 py-8 text-sm text-muted-foreground sm:px-6">Loading timetable…</p>
        ) : entries.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground sm:px-6">No slots yet. Add the first class using the form.</p>
        ) : (
          <ul className="divide-y divide-border">
            {WEEKDAYS.map((day, index) => {
              const slots = entries.filter((entry) => entry.dayOfWeek === index)
              if (!slots.length) return null
              return (
                <li key={day} className="px-5 py-4 sm:px-6">
                  <p className="text-[11px] font-bold uppercase tracking-[.14em] text-muted-foreground">{day}</p>
                  <div className="mt-2 flex flex-col gap-2">
                    {slots.map((slot) => (
                      <div key={slot.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                        <div className="min-w-0">
                          <p className="tabular text-xs font-bold text-primary">{slot.startTime} – {slot.endTime}</p>
                          <p className="mt-0.5 truncate text-sm font-semibold">{slot.courseCode} · {slot.courseName}</p>
                          <p className="text-xs text-muted-foreground">{slot.classroomName || 'Room not set'} · {slot.lecturerName}</p>
                        </div>
                        <button type="button" onClick={() => { void remove(slot) }} aria-label={`Remove ${slot.courseCode} slot`} className="grid size-9 shrink-0 place-items-center rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/5">
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

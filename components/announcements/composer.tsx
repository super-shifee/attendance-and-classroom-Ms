'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle, Send } from 'lucide-react'

type CourseOption = { id: string; code: string; name: string }

export default function AnnouncementComposer({
  courses,
  allowDepartment = false,
  allowAll = false,
  departmentName,
}: {
  courses: CourseOption[]
  allowDepartment?: boolean
  allowAll?: boolean
  departmentName?: string | null
}) {
  const router = useRouter()
  const [audience, setAudience] = useState<'course' | 'department' | 'all'>('course')
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(''); setSuccess('')
    if (!title.trim() || !message.trim()) return setError('Write a title and a message.')
    if (audience === 'course' && !courseId) return setError('Select the course that should receive this announcement.')
    setBusy(true)
    try {
      const response = await fetch('/api/announcements', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title, message, audience, courseId: audience === 'course' ? courseId : undefined }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'The announcement could not be published.')
      setSuccess(`Published to ${data.delivered} ${data.delivered === 1 ? 'person' : 'people'}.`)
      setTitle(''); setMessage('')
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The announcement could not be published.')
    } finally {
      setBusy(false)
    }
  }

  const input = 'mt-1.5 w-full rounded-xl border border-input bg-card px-3.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15'
  const audienceOptions: Array<{ value: 'course' | 'department' | 'all'; label: string }> = [
    { value: 'course', label: 'Students in one course' },
    ...(allowDepartment ? [{ value: 'department' as const, label: `${departmentName || 'My department'} — students & lecturers` }] : []),
    ...(allowAll ? [{ value: 'all' as const, label: 'Everyone on Attendly' }] : []),
  ]

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <fieldset>
        <legend className="text-xs font-bold">Audience</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {audienceOptions.map((option) => (
            <label key={option.value} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${audience === option.value ? 'border-primary bg-secondary text-secondary-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}>
              <input type="radio" name="audience" value={option.value} checked={audience === option.value} onChange={() => setAudience(option.value)} className="sr-only" />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      {audience === 'course' && (
        <label className="text-xs font-bold">
          Course
          <select value={courseId} onChange={(event) => setCourseId(event.target.value)} className={`${input} h-11`}>
            {courses.length === 0 && <option value="">No courses available</option>}
            {courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.name}</option>)}
          </select>
        </label>
      )}

      <label className="text-xs font-bold">
        Title
        <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="e.g. Lab session moved to Thursday" className={`${input} h-11`} />
      </label>
      <label className="text-xs font-bold">
        Message
        <textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={2000} rows={4} placeholder="Write the full announcement…" className="mt-1.5 w-full rounded-xl border border-input bg-card px-3.5 py-3 text-sm leading-6 outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
      </label>
      {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
      {success && <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">{success}</p>}
      <button disabled={busy} className="flex h-11 w-fit items-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50">
        {busy ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
        {busy ? 'Publishing…' : 'Publish announcement'}
      </button>
    </form>
  )
}

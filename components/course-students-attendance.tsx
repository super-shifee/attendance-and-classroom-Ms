'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowDownUp, CalendarDays, Check, Clock3, Search, Users } from 'lucide-react'

type Session = { id: string; startsAt: string; endsAt: string; expiresAt: string; closedAt: string | null; status: string }
type Student = { id: string; fullName: string; ugr: string; department?: string }
type RecordItem = { id: string; studentId: string; sessionId: string; status: string; date: string; checkInTime: string }
type Props = { students: Student[]; sessions: Session[]; records: RecordItem[] }
type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'NOT MARKED'

const dateLabel = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
const statusStyles: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  LATE: 'bg-amber-50 text-amber-700 ring-amber-200',
  ABSENT: 'bg-rose-50 text-rose-700 ring-rose-200',
  'NOT MARKED': 'bg-slate-100 text-slate-600 ring-slate-200',
}

export default function CourseStudentsAttendance({ students, sessions, records }: Props) {
  const [selectedSessionId, setSelectedSessionId] = useState(sessions[0]?.id ?? '')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState<'name' | 'percentage'>('name')
  const [lateCounts, setLateCounts] = useState(true)
  const [requiredThreshold, setRequiredThreshold] = useState(75)
  const [expandedStudent, setExpandedStudent] = useState<string | null>(null)

  const sessionsById = useMemo(() => new Map(sessions.map((session) => [session.id, session])), [sessions])
  const finalizedSessions = useMemo(() => sessions.filter((session) => session.status === 'CLOSED' || new Date(session.expiresAt).getTime() <= Date.now()), [sessions])
  const selectedSession = sessionsById.get(selectedSessionId)
  const selectedIsFinal = !!selectedSession && finalizedSessions.some((session) => session.id === selectedSession.id)
  const currentRecords = useMemo(() => records.filter((record) => record.sessionId === selectedSessionId), [records, selectedSessionId])

  const rows = useMemo(() => {
    const attendanceByStudent = new Map<string, RecordItem>()
    for (const record of currentRecords) attendanceByStudent.set(record.studentId, record)
    const normalizedQuery = query.trim().toLocaleLowerCase()
    return students.map((student) => {
      const record = attendanceByStudent.get(student.id)
      const status: AttendanceStatus = record?.status === 'PRESENT' || record?.status === 'LATE'
        ? record.status : selectedIsFinal ? 'ABSENT' : 'NOT MARKED'
      const attended = records.filter((item) => item.studentId === student.id && finalizedSessions.some((session) => session.id === item.sessionId) && (item.status === 'PRESENT' || (lateCounts && item.status === 'LATE'))).length
      const percentage = finalizedSessions.length ? Math.round((attended / finalizedSessions.length) * 100) : null
      return { student, record, status, percentage }
    }).filter(({ student, status }) => {
      const matchesQuery = !normalizedQuery || student.fullName.toLocaleLowerCase().includes(normalizedQuery) || student.ugr.toLocaleLowerCase().includes(normalizedQuery)
      return matchesQuery && (statusFilter === 'ALL' || status === statusFilter)
    }).sort((a, b) => sortBy === 'name' ? a.student.fullName.localeCompare(b.student.fullName) : (b.percentage ?? -1) - (a.percentage ?? -1))
  }, [students, records, currentRecords, finalizedSessions, lateCounts, selectedIsFinal, query, statusFilter, sortBy])

  const currentCount = (status: AttendanceStatus) => students.filter((student) => {
    const record = currentRecords.find((item) => item.studentId === student.id)
    const actual: AttendanceStatus = record?.status === 'PRESENT' || record?.status === 'LATE' ? record.status : selectedIsFinal ? 'ABSENT' : 'NOT MARKED'
    return actual === status
  }).length
  const average = students.length ? Math.round(rowsUnfilteredAverage(students, records, finalizedSessions, lateCounts)) : 0

  return <section aria-labelledby="course-attendance-title" className="mt-7 overflow-hidden rounded-3xl border border-[#e7e9f1] bg-white shadow-[0_12px_40px_-30px_rgba(32,38,75,.35)]">
    <div className="border-b border-[#eef0f5] p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.15em] text-[#5c55d9]"><Users size={15} /> Course management</div><h2 id="course-attendance-title" className="mt-2 text-xl font-bold tracking-tight text-[#171a2b] sm:text-2xl">Course Students &amp; Attendance</h2><p className="mt-1 text-sm text-[#85899b]">Enrollment, session history, and attendance trends in one place.</p></div>
        <label className="flex min-w-56 flex-col gap-1.5 text-xs font-semibold text-[#666b7c]">Attendance session<select aria-label="Attendance session" value={selectedSessionId} onChange={(event) => setSelectedSessionId(event.target.value)} className="h-10 rounded-xl border border-[#e3e5ed] bg-white px-3 text-sm font-medium text-[#25283b] outline-none focus:border-[#655bea] focus:ring-2 focus:ring-[#655bea]/15"><option value="">Select a session</option>{sessions.map((session) => <option key={session.id} value={session.id}>{dateLabel(session.startsAt)} · {session.status === 'CLOSED' || new Date(session.expiresAt).getTime() <= Date.now() ? 'Finalized' : 'Open'}</option>)}</select></label>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Enrolled students" value={students.length} icon={<Users size={16} />} />
        <Stat label="Present" value={selectedSessionId ? currentCount('PRESENT') : 0} tone="green" icon={<Check size={16} />} />
        <Stat label="Late" value={selectedSessionId ? currentCount('LATE') : 0} tone="amber" icon={<Clock3 size={16} />} />
        <Stat label="Absent" value={selectedSessionId ? currentCount('ABSENT') : 0} tone="rose" icon={<AlertTriangle size={16} />} />
        <Stat label="Average attendance" value={`${average}%`} tone="violet" icon={<CalendarDays size={16} />} />
      </div>
      {!selectedSessionId && sessions.length > 0 && <p className="mt-3 text-xs text-[#777b8c]">Choose a session to view individual attendance status.</p>}
      {sessions.length === 0 && <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">No attendance sessions have been created for this course yet.</p>}
      {selectedSession && !selectedIsFinal && <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">This session is still open. Students without a submission are shown as Not marked, not absent.</p>}
    </div>

    <div className="flex flex-wrap items-end gap-3 border-b border-[#eef0f5] bg-[#fbfbfd] p-4 sm:px-7">
      <label className="relative min-w-52 flex-1 text-xs font-semibold text-[#777b8c]"><span className="sr-only">Search students</span><Search className="absolute left-3 top-[29px] text-[#9a9dad]" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or UGR" className="mt-1.5 h-10 w-full rounded-xl border border-[#e3e5ed] bg-white pl-9 pr-3 text-sm font-normal text-[#25283b] outline-none focus:border-[#655bea] focus:ring-2 focus:ring-[#655bea]/15" /></label>
      <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#777b8c]">Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 min-w-36 rounded-xl border border-[#e3e5ed] bg-white px-3 text-sm font-medium text-[#25283b]"><option value="ALL">All statuses</option><option value="PRESENT">Present</option><option value="LATE">Late</option><option value="ABSENT">Absent</option><option value="NOT MARKED">Not marked</option></select></label>
      <button type="button" onClick={() => setSortBy(sortBy === 'name' ? 'percentage' : 'name')} className="flex h-10 items-center gap-2 rounded-xl border border-[#e3e5ed] bg-white px-3 text-sm font-semibold text-[#52566a] hover:bg-slate-50"><ArrowDownUp size={15} /> Sort: {sortBy === 'name' ? 'Name' : 'Attendance %'}</button>
      <label className="flex h-10 items-center gap-2 rounded-xl px-1 text-xs font-medium text-[#666b7c]"><input type="checkbox" checked={lateCounts} onChange={(event) => setLateCounts(event.target.checked)} className="accent-[#5c55d9]" /> Count late as attended</label>
      <label className="flex items-center gap-2 text-xs font-medium text-[#666b7c]">Required % <input aria-label="Required attendance percentage" type="number" min={0} max={100} value={requiredThreshold} onChange={(event) => setRequiredThreshold(Math.min(100, Math.max(0, Number(event.target.value))))} className="h-10 w-[4.5rem] rounded-xl border border-[#e3e5ed] bg-white px-2 text-sm" /></label>
    </div>

    <div className="overflow-x-auto">
      <table className="w-full min-w-[950px] border-collapse text-left">
        <thead><tr className="bg-white text-[10px] font-bold uppercase tracking-[.12em] text-[#9295a5]"><th className="px-5 py-4 sm:px-7">Student name</th><th className="px-4 py-4">UGR / Registration</th><th className="px-4 py-4">Status</th><th className="px-4 py-4">Attendance date</th><th className="px-4 py-4">Submission time</th><th className="px-4 py-4">Attendance %</th><th className="px-4 py-4">Action / details</th></tr></thead>
        <tbody className="divide-y divide-[#f0f1f5]">{rows.map(({ student, record, status, percentage }) => {
          const risk = percentage === null ? false : percentage < requiredThreshold
          return <tr key={student.id} className="align-middle transition-colors hover:bg-[#fbfbff]">
            <td className="px-5 py-4 sm:px-7"><p className="font-semibold text-[#24273a]">{student.fullName}</p>{risk && <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-rose-600"><AlertTriangle size={13} /> Below required {requiredThreshold}% attendance</p>}</td>
            <td className="px-4 py-4 text-sm text-[#686c7d]">{student.ugr}</td>
            <td className="px-4 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide ring-1 ring-inset ${statusStyles[status]}`}>{status}</span></td>
            <td className="px-4 py-4 text-xs text-[#686c7d]">{selectedSession ? new Date(selectedSession.startsAt).toLocaleDateString() : '—'}</td>
            <td className="px-4 py-4 text-xs text-[#686c7d]">{record ? new Date(record.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
            <td className="px-4 py-4"><div className="flex items-center gap-2"><span className={`text-sm font-bold ${risk ? 'text-rose-600' : 'text-[#34374c]'}`}>{percentage === null ? '—' : `${percentage}%`}</span>{percentage !== null && <span className="text-[10px] text-[#9295a5]">{percentage >= 90 ? 'Excellent' : percentage >= 75 ? 'Good' : percentage >= 50 ? 'Warning' : 'Critical'}</span>}</div></td>
            <td className="px-4 py-4"><button type="button" aria-expanded={expandedStudent === student.id} onClick={() => setExpandedStudent(expandedStudent === student.id ? null : student.id)} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#5c55d9] hover:bg-[#f1f0ff]">{expandedStudent === student.id ? 'Hide history' : 'View history'}</button>{expandedStudent === student.id && <div className="mt-2 grid max-w-56 gap-1 text-[11px] text-[#777b8c]">{records.filter((item) => item.studentId === student.id).map((item) => <p key={item.id}>{sessionsById.has(item.sessionId) ? dateLabel(sessionsById.get(item.sessionId)!.startsAt) : 'Session'} · {item.status}</p>)}{!records.some((item) => item.studentId === student.id) && <p>No attendance submissions recorded.</p>}{student.department && <p>{student.department}</p>}</div>}</td>
          </tr>
        })}</tbody>
      </table>
      {rows.length === 0 && <div className="px-6 py-12 text-center"><p className="font-semibold text-[#44485c]">{students.length ? 'No students match your filters' : 'No students enrolled yet'}</p><p className="mt-1 text-sm text-[#9295a5]">{students.length ? 'Try changing the search or status filter.' : 'Enrolled students will appear here.'}</p></div>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eef0f5] px-5 py-3 text-xs text-[#9295a5] sm:px-7"><span>{rows.length} of {students.length} students</span><span>{finalizedSessions.length} finalized session{finalizedSessions.length === 1 ? '' : 's'} included in percentages</span></div>
  </section>
}

function rowsUnfilteredAverage(students: Student[], records: RecordItem[], finalizedSessions: Session[], lateCounts: boolean) {
  if (!finalizedSessions.length) return 0
  const finalizedIds = new Set(finalizedSessions.map((session) => session.id))
  const percentages = students.map((student) => {
    const attended = records.filter((record) => record.studentId === student.id && finalizedIds.has(record.sessionId) && (record.status === 'PRESENT' || (lateCounts && record.status === 'LATE'))).length
    return attended / finalizedSessions.length * 100
  })
  return percentages.reduce((sum, value) => sum + value, 0) / percentages.length
}

function Stat({ label, value, icon, tone = 'slate' }: { label: string; value: string | number; icon: React.ReactNode; tone?: string }) {
  const tones: Record<string, string> = { slate: 'bg-slate-50 text-slate-500', green: 'bg-emerald-50 text-emerald-600', amber: 'bg-amber-50 text-amber-600', rose: 'bg-rose-50 text-rose-600', violet: 'bg-[#f2f1ff] text-[#5c55d9]' }
  return <div className="rounded-2xl border border-[#eef0f5] p-3.5"><div className="flex items-center justify-between gap-2"><span className="text-[11px] font-medium text-[#85899b]">{label}</span><span className={`grid size-7 place-items-center rounded-lg ${tones[tone] ?? tones.slate}`}>{icon}</span></div><p className="mt-2 text-xl font-bold tracking-tight text-[#25283b]">{value}</p></div>
}

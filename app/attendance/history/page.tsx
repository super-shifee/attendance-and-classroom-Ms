'use client'

import { useState } from 'react'

type AttendanceRecord = { studentFullName: string; ugr: string; course?: string; courseCode?: string; lecturer?: string; classroom?: string; checkInTime?: string; status?: string }

export default function AttendanceHistoryPage() {
  const [ugr, setUgr] = useState('')
  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function loadHistory(event: React.FormEvent) {
    event.preventDefault()
    const normalized = ugr.trim()
    if (!normalized) return setError('Enter your university registration number.')
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/attendance/records?ugr=${encodeURIComponent(normalized)}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Attendance history could not be loaded.')
      setRecords(Array.isArray(data.records) ? data.records : [])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Attendance history could not be loaded.')
      setRecords([])
    } finally {
      setLoading(false)
    }
  }

  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b]"><section className="mx-auto max-w-5xl rounded-3xl border bg-white p-6 shadow-sm sm:p-8"><h1 className="text-2xl font-bold">Attendance History</h1><p className="mt-2 text-sm text-slate-600">View saved attendance records from the connected database.</p><form onSubmit={loadHistory} className="mt-6 flex flex-col gap-3 sm:flex-row"><label className="sr-only" htmlFor="history-ugr">University registration number</label><input id="history-ugr" value={ugr} onChange={(event) => setUgr(event.target.value)} placeholder="University registration number" className="rounded-2xl border px-4 py-3" /><button disabled={loading} className="rounded-2xl bg-[#5046e5] px-5 py-3 font-bold text-white disabled:opacity-50">{loading ? 'Loading…' : 'View history'}</button></form>{error && <p role="alert" className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="px-3 py-3">Student</th><th className="px-3 py-3">Course</th><th className="px-3 py-3">Lecturer</th><th className="px-3 py-3">Classroom</th><th className="px-3 py-3">Date and time</th><th className="px-3 py-3">Status</th></tr></thead><tbody>{records.map((record) => <tr className="border-b last:border-0" key={`${record.ugr}-${record.checkInTime}`}><td className="px-3 py-4"><b>{record.studentFullName}</b><span className="block text-xs text-slate-500">{record.ugr}</span></td><td className="px-3 py-4">{record.courseCode} · {record.course}</td><td className="px-3 py-4">{record.lecturer || '—'}</td><td className="px-3 py-4">{record.classroom || '—'}</td><td className="px-3 py-4">{record.checkInTime ? new Date(record.checkInTime).toLocaleString() : '—'}</td><td className="px-3 py-4">{record.status || '—'}</td></tr>)}</tbody></table>{!loading && !error && records.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No saved attendance records found.</p>}</div></section></main>
}

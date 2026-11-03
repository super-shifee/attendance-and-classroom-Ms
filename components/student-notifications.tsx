'use client'

import { useEffect, useState } from 'react'

type Notice = { _id: string; title?: string; message: string; lecturerName?: string; createdAt: string; readAt?: string }

export default function StudentNotifications() {
  const [studentId, setStudentId] = useState('')
  const [notifications, setNotifications] = useState<Notice[]>([])
  const [error, setError] = useState('')
  useEffect(() => { const value = new URLSearchParams(window.location.search).get('studentId') || ''; setStudentId(value); if (!value) return; fetch(`/api/notifications?studentId=${encodeURIComponent(value)}`).then((response) => response.json()).then((data) => { if (!data.notifications) throw new Error(data.error || 'Could not load notifications.'); setNotifications(data.notifications) }).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load notifications.')) }, [])
  return <main className="min-h-screen bg-[#f7f8fc] p-6 text-[#15152a] sm:p-10"><div className="mx-auto max-w-3xl"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Attendly Campus OS</p><h1 className="mt-2 text-3xl font-bold">Announcements</h1><p className="mt-2 text-sm text-[#858698]">Academic announcements from your lecturers. SMS delivery is separate, so you can still read the full message here.</p>{!studentId && <div className="mt-6 rounded-xl border border-[#f0dfae] bg-[#fff9e8] p-4 text-sm text-[#765d1a]">Sign in to view your announcements.</div>}{error && <div className="mt-6 rounded-xl border border-[#f0c7c7] bg-[#fff3f3] p-4 text-sm text-[#a33b3b]">{error}</div>}<div className="mt-8 space-y-4">{notifications.length === 0 && studentId && !error && <p className="text-sm text-[#858698]">No announcements yet.</p>}{notifications.map((notice) => <article key={notice._id} className={`rounded-2xl border bg-white p-5 ${notice.readAt ? 'border-[#e8e9f1]' : 'border-[#cfcaff]'}`}><div className="flex items-start justify-between gap-3"><h2 className="text-lg font-bold">{notice.title || 'Academic announcement'}</h2>{!notice.readAt && <span className="rounded-full bg-[#eeecff] px-2 py-1 text-[10px] font-bold uppercase text-[#5046e5]">New</span>}</div><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#55566a]">{notice.message}</p><p className="mt-4 text-xs text-[#858698]">{notice.lecturerName || 'Attendly Lecturer'} · {new Date(notice.createdAt).toLocaleString()}</p></article>)}</div></div></main>
}

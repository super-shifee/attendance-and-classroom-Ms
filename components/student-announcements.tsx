'use client'

import useSWR from 'swr'
import type { VerifiedStudentIdentity } from '@/components/student-identity-form'

type Notice = { _id: string; title?: string; message: string; lecturerName?: string; createdAt: string; readAt?: string }

async function fetchAnnouncements([url, identity]: [string, VerifiedStudentIdentity]) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ugr: identity.ugr, fullName: identity.fullName }),
    cache: 'no-store',
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.notifications) throw new Error(data.error || 'Could not load announcements.')
  return data.notifications as Notice[]
}

export default function StudentAnnouncements({ identity }: { identity: VerifiedStudentIdentity }) {
  const { data: notifications, error, isLoading } = useSWR<Notice[]>(
    ['/api/notifications/student/announcements', identity],
    fetchAnnouncements,
    { revalidateOnFocus: false },
  )

  if (error) return <p role="alert" className="rounded-xl border border-[#f0c7c7] bg-[#fff3f3] p-4 text-sm text-[#a33b3b]">{error.message}</p>
  if (isLoading || !notifications) return <p role="status" className="text-sm text-[#858698]">Loading announcements…</p>
  if (notifications.length === 0) return <p className="text-sm text-[#858698]">No announcements yet.</p>

  return <ul className="space-y-4">
    {notifications.map((notice) => <li key={notice._id} className={`rounded-2xl border bg-white p-5 ${notice.readAt ? 'border-[#e8e9f1]' : 'border-[#cfcaff]'}`}>
      <div className="flex items-start justify-between gap-3"><h3 className="text-lg font-bold">{notice.title || 'Academic announcement'}</h3>{!notice.readAt && <span className="rounded-full bg-[#eeecff] px-2 py-1 text-[10px] font-bold uppercase text-[#5046e5]">New</span>}</div>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#55566a]">{notice.message}</p>
      <p className="mt-4 text-xs text-[#858698]">{notice.lecturerName || 'Attendly Lecturer'} · {new Date(notice.createdAt).toLocaleString()}</p>
    </li>)}
  </ul>
}

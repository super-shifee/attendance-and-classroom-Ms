'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import ManagementPage from '@/components/management-page'
import { Activity, Bell, BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, FileBarChart, Grid2X2, LayoutDashboard, LoaderCircle, Menu, Plus, QrCode, Search, ShieldCheck, Users, X } from 'lucide-react'

const nav = [
  ['Overview', '/lecturer/overview', LayoutDashboard], ['Attendance', '/lecturer/attendance', ClipboardCheck], ['My Courses', '/lecturer/courses', BookOpen], ['Students', '/lecturer/students', Users], ['Lecturers', '/lecturer/lecturers', Users], ['Classrooms', '/lecturer/classrooms', Grid2X2], ['QR Codes', '/lecturer/qr-codes', QrCode], ['Reports', '/lecturer/reports', FileBarChart], ['Announcements', '/lecturer/announcements', Bell],
] as const
const records = [
  ['Ama Mensah', 'UGR/21/0412', 'CS 301 · Data Structures', '09:02 AM', 'Present'], ['Kwame Asante', 'UGR/22/1184', 'CS 301 · Data Structures', '09:04 AM', 'Present'], ['Esi Boateng', 'UGR/21/0877', 'CS 301 · Data Structures', '09:17 AM', 'Late'], ['Kofi Owusu', 'UGR/23/0209', 'CS 301 · Data Structures', '—', 'Absent'],
]
const courses = [['CS 301', 'Data Structures', 'Computer Science', 'BSc Computer Science', 'A', '42', 'B204', '91.8%'], ['CS 405', 'Software Engineering', 'Computer Science', 'BSc Computer Science', 'B', '38', 'C102', '88.4%'], ['CS 210', 'Web Technologies', 'Computer Science', 'BSc Information Technology', 'A', '56', 'A301', '94.1%']]
const students = [['Ama Mensah', 'UGR/21/0412', 'Computer Science', 'BSc Computer Science', '3', '94.2%'], ['Kwame Asante', 'UGR/22/1184', 'Computer Science', 'BSc Computer Science', '2', '91.6%'], ['Esi Boateng', 'UGR/21/0877', 'Information Technology', 'BSc Information Technology', '3', '76.3%'], ['Kofi Owusu', 'UGR/23/0209', 'Computer Science', 'BSc Computer Science', '1', '68.8%']]

export default function LecturerDashboard({ section = 'overview', detail }: { section?: string; detail?: string }) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [showQr, setShowQr] = useState(false)
  const [loading, setLoading] = useState(section === 'attendance')
  const [apiRecords, setApiRecords] = useState<string[][]>([])
  useEffect(() => { if (section !== 'attendance') return; let active = true; const load = () => fetch('/api/attendance/records').then((r) => r.ok ? r.json() : null).then((data) => { if (active && Array.isArray(data?.records)) setApiRecords(data.records.map((r: any) => [r.studentFullName ?? 'Student', r.ugr ?? '—', `${r.courseCode ?? ''} · ${r.course ?? 'Course'}`, r.checkInTime ? new Date(r.checkInTime).toLocaleString() : '—', r.status ?? 'Present'])) }).catch(() => undefined).finally(() => { if (active) setLoading(false) }); load(); const interval = window.setInterval(load, 5000); return () => { active = false; window.clearInterval(interval) } }, [section])
  const title = nav.find(([label, href]) => href.endsWith(section))?.[0] ?? 'Page Not Found'
  const filtered = useMemo(() => apiRecords.filter((r) => r.join(' ').toLowerCase().includes(query.toLowerCase())), [apiRecords, query])
  return <main className="min-h-screen bg-[#f7f8fc] text-[#171a2b]"><div className="flex min-h-screen">
    <aside className={`${menuOpen ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-[#e9eaf2] bg-white p-4 transition-transform lg:static lg:translate-x-0`}><div className="flex items-center gap-3 px-3"><div className="flex size-10 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck size={21}/></div><div><b>Attendly</b><p className="text-[10px] uppercase tracking-[.18em] text-[#9b9daf]">Campus OS</p></div><button className="ml-auto lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X/></button></div><p className="mt-10 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#a5a6b4]">Workspace</p><nav className="mt-3 flex flex-col gap-1" aria-label="Dashboard navigation">{nav.map(([label, href, Icon]) => <Link key={href} href={href} onClick={() => setMenuOpen(false)} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold ${pathname === href || pathname.startsWith(`${href}/`) ? 'bg-[#f0efff] text-[#5046e5]' : 'text-[#77798b] hover:bg-[#f8f8fb]'}`}><Icon size={18}/><span className="flex-1">{label}</span>{label === 'Attendance' && <span className="rounded-md bg-[#f1f2f7] px-2 py-0.5 text-[10px]">24</span>}</Link>)}</nav><div className="mt-auto border-t border-[#eeeff4] px-2 pt-4"><p className="text-xs font-bold">Dr. Daniel Owusu</p><p className="text-[10px] text-[#999baa]">Senior Lecturer</p></div></aside>
    <section className="min-w-0 flex-1"><header className="flex h-[76px] items-center justify-between border-b border-[#e9eaf2] bg-white px-5 sm:px-8"><div className="flex items-center gap-4"><button className="lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu/></button><div><p className="text-[11px] text-[#999baa]">Saturday, October 4, 2026</p><h1 className="mt-1 text-xl font-bold">Good morning, Daniel</h1></div></div><button className="rounded-xl p-2 hover:bg-[#f6f6fb]" aria-label="Notifications"><Bell size={19}/></button></header><div className="mx-auto max-w-[1440px] px-5 py-7 sm:px-8 lg:px-10">{section === 'overview' ? <Overview onQr={() => setShowQr(true)}/> : <PageContent section={section} title={title} detail={detail} query={query} setQuery={setQuery} filtered={filtered} loading={loading} onQr={() => setShowQr(true)}/>}</div></section></div>{showQr && <QrDialog close={() => setShowQr(false)}/>}</main>
}

function Overview({ onQr }: { onQr: () => void }) { return <><Heading eyebrow="Lecturer overview" title="Your classroom at a glance" subtitle="Here’s what’s happening across your courses today." action={<button onClick={onQr} className="flex items-center gap-2 rounded-xl bg-[#5046e5] px-4 py-3 text-xs font-bold text-white"><Plus size={16}/> Generate QR code</button>}/><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[['Total students','248','Across 6 courses'],['Present today','214','86.3% attendance rate'],['Absent today','34','13.7% of total'],['Avg. attendance','91.8%','Across all courses']].map(([a,b,c])=><div className="rounded-2xl border border-[#e8e9f1] bg-white p-5" key={a}><p className="text-xs text-[#999baa]">{a}</p><p className="mt-2 text-3xl font-bold">{b}</p><p className="mt-1 text-[11px] text-[#a3a4b1]">{c}</p></div>)}</div><div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Attendance trends"><div className="flex h-48 items-end gap-3 border-b border-l border-[#ececf2] p-4">{[78,84,81,88,86,91,87,93,90,96,92,94].map((h,i)=><div key={i} className="flex-1 rounded-t-md bg-[#c9c7fc] hover:bg-[#5046e5]" style={{height:`${h}%`}}/>)}</div></Card><Card title="Today's classes"><div className="flex flex-col gap-4">{[['10:00 AM','CS 301','Room B204'],['01:00 PM','CS 405','Lab C102'],['03:30 PM','CS 210','Room A301']].map((r)=><div className="flex gap-4" key={r[0]}><b className="w-20 text-xs text-[#5046e5]">{r[0]}</b><p className="text-sm"><b>{r[1]}</b><span className="block text-xs text-[#999baa]">{r[2]}</span></p></div>)}</div></Card></div><Card title="Recent attendance" className="mt-6"><DataTable rows={records}/></Card></> }

function PageContent({ section, title, detail, query, setQuery, filtered, loading, onQr }: any) { if (section === 'courses' || section === 'classrooms') return <ManagementPage resource={section} />; if (section === 'lecturers') return <ManagementPage resource="lecturers" />; if (section === 'students') return <ManagementPage resource="students" />; if (section === 'courses') return <><Heading eyebrow="Workspace" title="My courses" subtitle="Manage your assigned courses and attendance."/><div className="grid gap-4 lg:grid-cols-3">{courses.map((c)=><Card key={c[0]} title={`${c[0]} · ${c[1]}`}><p className="text-xs text-[#77798b]">{c[2]} · Section {c[4]}</p><p className="mt-4 text-sm font-bold">{c[5]} students · {c[6]}</p><p className="mt-1 text-xs text-[#269b77]">{c[7]} attendance</p><Link className="mt-5 inline-block text-xs font-bold text-[#5046e5]" href={`/lecturer/courses/${c[0]}`}>View course →</Link></Card>)}</div></>; if (section === 'qr-codes') return <><Heading eyebrow="Manage" title="Dynamic QR codes" subtitle="Create and manage secure attendance sessions." action={<button onClick={onQr} className="rounded-xl bg-[#5046e5] px-4 py-3 text-xs font-bold text-white">Create attendance session</button>}/><Card title="Active sessions"><div className="flex items-center gap-3"><span className="size-2 rounded-full bg-[#23a27b]"/><b>CS 301 · Data Structures</b><span className="ml-auto rounded-md bg-[#e8f8f2] px-2 py-1 text-[10px] font-bold text-[#269b77]">ACTIVE</span></div><p className="mt-3 text-xs text-[#77798b]">Room B204 · Expires in 45 minutes</p><button onClick={onQr} className="mt-5 rounded-lg border px-3 py-2 text-xs font-bold">View QR</button></Card></>; if (section === 'students') return <><Heading eyebrow="Workspace" title="Students" subtitle="Review student profiles and attendance performance."/><Card title="Student directory"><Toolbar query={query} setQuery={setQuery}/><div className="grid gap-3 md:grid-cols-2">{students.filter((s:any)=>s.join(' ').toLowerCase().includes(query.toLowerCase())).map((s)=><div className="rounded-xl border p-4" key={s[1]}><b>{s[0]}</b><p className="text-xs text-[#999baa]">{s[1]} · {s[2]}</p><p className="mt-3 text-sm font-bold">{s[5]} attendance</p><Link className="mt-3 inline-block text-xs font-bold text-[#5046e5]" href={`/lecturer/students/${s[1]}`}>View profile →</Link></div>)}</div></Card></>; if (section === 'attendance') return <><Heading eyebrow="Workspace" title="Attendance" subtitle="Search and review verified attendance records." action={<button className="rounded-xl border px-4 py-3 text-xs font-bold">Export report</button>}/><Card title="Attendance records"><Toolbar query={query} setQuery={setQuery}/>{loading ? <p className="py-10 text-center text-sm text-[#999baa]">Loading attendance records…</p> : <DataTable rows={filtered}/>}</Card></>; const descriptions: any = {classrooms:'Manage rooms, schedules, capacity, and geofences.',reports:'Generate attendance reports across courses and students.',announcements:'Create, schedule, and publish updates to students.'}; return <><Heading eyebrow="Manage" title={title} subtitle={descriptions[section] ?? 'Page not found.'}/><Card title={title === 'Page Not Found' ? 'Page Not Found' : 'Coming up next'}><p className="text-sm text-[#77798b]">{title === 'Page Not Found' ? 'The requested lecturer page does not exist.' : 'This workspace is ready for your records and actions.'}</p>{title === 'Page Not Found' && <Link href="/lecturer/overview" className="mt-5 inline-block rounded-xl bg-[#5046e5] px-4 py-3 text-xs font-bold text-white">Back to Dashboard</Link>}</Card></> }

function Heading({ eyebrow, title, subtitle, action }: any) { return <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">{eyebrow}</p><h2 className="mt-2 text-3xl font-bold tracking-tight">{title}</h2><p className="mt-1 text-sm text-[#858698]">{subtitle}</p></div>{action}</div> }
function Card({ title, children, className='' }: any) { return <section className={`rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6 ${className}`}><h3 className="mb-5 text-sm font-bold">{title}</h3>{children}</section> }
function Toolbar({ query, setQuery }: any) { return <div className="mb-5 flex flex-wrap gap-2"><div className="flex items-center rounded-lg border px-3"><Search size={15} className="text-[#aaaab8]"/><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Search records" className="w-48 bg-transparent px-2 py-2 text-xs outline-none"/></div><select className="rounded-lg border px-3 py-2 text-xs"><option>All courses</option><option>CS 301</option><option>CS 405</option></select><select className="rounded-lg border px-3 py-2 text-xs"><option>All statuses</option><option>Present</option><option>Late</option><option>Absent</option></select></div> }
function DataTable({ rows }: { rows: string[][] }) { return <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead><tr className="border-b text-[10px] uppercase tracking-wider text-[#999baa]"><th className="px-3 py-3">Student</th><th className="px-3 py-3">Course</th><th className="px-3 py-3">Check-in</th><th className="px-3 py-3">Status</th></tr></thead><tbody>{rows.map((r)=><tr className="border-b last:border-0" key={r[1]}><td className="px-3 py-4"><b>{r[0]}</b><span className="mt-1 block text-[10px] text-[#999baa]">{r[1]}</span></td><td className="px-3 py-4">{r[2]}</td><td className="px-3 py-4">{r[3]}</td><td className="px-3 py-4"><span className="rounded-md bg-[#e8f8f2] px-2 py-1 font-bold text-[#269b77]">{r[4]}</span></td></tr>)}</tbody></table></div> }
function QrDialog({ close }: { close: () => void }) {
  const [courseId, setCourseId] = useState('')
  const [lecturerId, setLecturerId] = useState('')
  const [classroomId, setClassroomId] = useState('')
  const [duration, setDuration] = useState('60')
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [attendanceUrl, setAttendanceUrl] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [starting, setStarting] = useState(false)
  const [session, setSession] = useState<{ expiresAt: string } | null>(null)
  const [options, setOptions] = useState<{ courses: { _id: string; code: string; name: string; lecturerId?: string }[]; lecturers: { _id: string; fullName: string; staffId: string }[]; classrooms: { _id: string; name: string; campus: string }[] }>({ courses: [], lecturers: [], classrooms: [] })
  const [optionsLoading, setOptionsLoading] = useState(true)
  const [optionsError, setOptionsError] = useState('')

  const loadOptions = async () => {
    setOptionsLoading(true)
    setOptionsError('')
    try {
      const response = await fetch('/api/attendance/sessions', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok || !data.options) throw new Error(data.error || 'Could not load attendance options.')
      setOptions(data.options)
    } catch (error) {
      setOptionsError(error instanceof Error ? error.message : 'Could not load attendance options.')
    } finally {
      setOptionsLoading(false)
    }
  }

  useEffect(() => { void loadOptions() }, [])

  useEffect(() => {
    if (!courseId || lecturerId) return
    const selectedCourse = options.courses.find((course) => course._id === courseId)
    if (selectedCourse?.lecturerId && options.lecturers.some((lecturer) => lecturer._id === selectedCourse.lecturerId)) setLecturerId(selectedCourse.lecturerId)
  }, [courseId, lecturerId, options.courses, options.lecturers])

  async function startSession() {
    if (starting) return
    setStarting(true)
    setErrorMessage('')
    setQrDataUrl('')
    const minutes = Number(duration)
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) {
      setErrorMessage('Session duration must be a whole number between 1 and 240 minutes.')
      setStarting(false)
      return
    }
    if (!courseId || !lecturerId || !classroomId) {
      setErrorMessage('Select a course, lecturer, and classroom before starting the session.')
      setStarting(false)
      return
    }
    try {
      const now = new Date()
      const endsAt = new Date(now.getTime() + Number(duration) * 60000)
      const sessionResponse = await fetch('/api/attendance/sessions', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ courseId, lecturerId, classroomId, startsAt: now.toISOString(), endsAt: endsAt.toISOString(), expiresAt: endsAt.toISOString(), gracePeriodMinutes: 10 }),
      })
      const sessionData = await sessionResponse.json()
      if (!sessionResponse.ok) throw new Error(sessionData.error || 'Attendance session could not be created.')
      const qrResponse = await fetch('/api/attendance/qr', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: String(sessionData.session._id) }) })
      const qrData = await qrResponse.json()
      if (!qrResponse.ok || typeof qrData.token !== 'string' || qrData.token.length < 20) throw new Error(qrData.error || 'A secure QR token could not be generated.')
const url = typeof qrData.url === 'string' ? qrData.url : ''
  if (!url || !url.startsWith('https://')) throw new Error('The production attendance URL is not configured.')
      const dataUrl = await QRCode.toDataURL(url, { errorCorrectionLevel: 'H', margin: 4, width: 480, color: { dark: '#111827', light: '#ffffff' } })
      setAttendanceUrl(url); setQrDataUrl(dataUrl); setSession({ expiresAt: qrData.expiresAt })
    } catch (error) { setErrorMessage(error instanceof Error ? error.message : 'Could not start attendance session.') } finally { setStarting(false) }
  }

  return <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-5"><div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6"><div className="flex justify-between"><div><p className="text-xs font-bold uppercase text-[#5046e5]">Secure session</p><h2 className="mt-1 text-xl font-bold">Create attendance session</h2></div><button onClick={close} aria-label="Close dialog"><X /></button></div>{!qrDataUrl ? <div className="mt-6 flex flex-col gap-3"><p className="text-xs text-[#77798b]">Choose records from the connected MongoDB database. Numeric demo IDs are not valid for this application.</p>{optionsLoading && <p role="status" className="rounded-lg bg-[#f4f3ff] p-3 text-xs font-semibold text-[#5046e5]">Loading courses, lecturers, and classrooms from MongoDB…</p>}{optionsError && <div className="flex items-center justify-between gap-3 rounded-lg bg-red-50 p-3"><p role="alert" className="text-xs font-semibold text-red-600">{optionsError}</p><button type="button" onClick={() => void loadOptions()} className="shrink-0 rounded-md border border-red-200 px-2 py-1 text-xs font-bold text-red-700">Retry</button></div>}{!optionsLoading && !optionsError && options.courses.length === 0 && <p role="status" className="rounded-lg bg-[#fff8e8] p-3 text-xs font-semibold text-[#956b14]">No courses exist in MongoDB yet. Create a course from the My Courses page before starting a session. <a href="/lecturer/courses" className="ml-1 font-bold underline">Open My Courses</a></p>}{!optionsLoading && !optionsError && options.lecturers.length === 0 && <p role="status" className="rounded-lg bg-[#fff8e8] p-3 text-xs font-semibold text-[#956b14]">No lecturer records exist in MongoDB yet. An administrator must create or link an authorized lecturer record before starting a session. <a href="/lecturer/students" className="ml-1 font-bold underline">Open management</a></p>}{!optionsLoading && !optionsError && options.classrooms.length === 0 && <p role="status" className="rounded-lg bg-[#fff8e8] p-3 text-xs font-semibold text-[#956b14]">No classrooms exist in MongoDB yet. Create a classroom from the Classrooms page before starting a session. <a href="/lecturer/classrooms" className="ml-1 font-bold underline">Open Classrooms</a></p>}<label className="text-xs font-bold">Course<select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal"><option value="">Select a course</option>{options.courses.map((course) => <option key={course._id} value={course._id}>{course.code} · {course.name}</option>)}</select></label><label className="text-xs font-bold">Lecturer<select value={lecturerId} onChange={(e) => setLecturerId(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal"><option value="">Select a lecturer</option>{options.lecturers.map((lecturer) => <option key={lecturer._id} value={lecturer._id}>{lecturer.fullName} · {lecturer.staffId}</option>)}</select></label><label className="text-xs font-bold">Classroom<select value={classroomId} onChange={(e) => setClassroomId(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal"><option value="">Select a classroom</option>{options.classrooms.map((classroom) => <option key={classroom._id} value={classroom._id}>{classroom.name} · {classroom.campus}</option>)}</select></label><label className="text-xs font-bold">Duration in minutes<input type="number" min="1" max="240" value={duration} onChange={(e) => setDuration(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" /></label>{errorMessage && <p role="alert" className="text-xs font-semibold text-red-600">{errorMessage}</p>}<button onClick={startSession} disabled={starting || !courseId || !lecturerId || !classroomId} className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-[#5046e5] py-3 text-xs font-bold text-white disabled:opacity-50">{starting && <LoaderCircle className="animate-spin" />}Start session</button></div> : <div className="mt-6 flex flex-col items-center gap-4"><div className="rounded-xl bg-white p-4"><img src={qrDataUrl} alt="Scannable attendance QR code" className="block size-72 max-w-full" /></div><p className="w-full break-all rounded-lg bg-[#f7f7fc] p-3 text-[10px] text-[#77798b]">{attendanceUrl}</p><p className="text-xs font-bold text-[#269b77]">ACTIVE · Expires {session && new Date(session.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p><button onClick={close} className="w-full rounded-xl border py-3 text-xs font-bold">Close</button></div>}</div></div>
}

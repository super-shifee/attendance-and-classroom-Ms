'use client'

import { useMemo, useState } from 'react'
import {
  Activity,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileBarChart,
  FileText,
  Grid2X2,
  LayoutDashboard,
  Menu,
  MoreHorizontal,
  Plus,
  QrCode,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  X,
  XCircle,
} from 'lucide-react'

type AttendanceStatus = 'Present' | 'Late' | 'Absent'

type AttendanceRow = {
  name: string
  initials: string
  color: string
  ugr: string
  course: string
  date: string
  time: string
  verification: string
  status: AttendanceStatus
}

const records: AttendanceRow[] = [
  { name: 'Ama Mensah', initials: 'AM', color: 'bg-amber-100 text-amber-700', ugr: 'UGR/21/0412', course: 'CS 301 · Data Structures', date: 'Oct 04, 2026', time: '09:02 AM', verification: 'Verified', status: 'Present' },
  { name: 'Kwame Asante', initials: 'KA', color: 'bg-blue-100 text-blue-700', ugr: 'UGR/22/1184', course: 'CS 301 · Data Structures', date: 'Oct 04, 2026', time: '09:04 AM', verification: 'Verified', status: 'Present' },
  { name: 'Esi Boateng', initials: 'EB', color: 'bg-rose-100 text-rose-700', ugr: 'UGR/21/0877', course: 'CS 301 · Data Structures', date: 'Oct 04, 2026', time: '09:17 AM', verification: 'Verified', status: 'Late' },
  { name: 'Kofi Owusu', initials: 'KO', color: 'bg-emerald-100 text-emerald-700', ugr: 'UGR/23/0209', course: 'CS 301 · Data Structures', date: 'Oct 04, 2026', time: '—', verification: 'Not verified', status: 'Absent' },
  { name: 'Nana Yaa Addo', initials: 'NA', color: 'bg-violet-100 text-violet-700', ugr: 'UGR/22/0654', course: 'CS 301 · Data Structures', date: 'Oct 04, 2026', time: '09:06 AM', verification: 'Verified', status: 'Present' },
]

const trend = [78, 84, 81, 88, 86, 91, 87, 93, 90, 96, 92, 94]

const navItems = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Attendance', icon: ClipboardCheck, count: '24' },
  { label: 'My Courses', icon: BookOpen },
  { label: 'Students', icon: Users },
  { label: 'Classrooms', icon: Grid2X2 },
]

export default function Page() {
  const [activeNav, setActiveNav] = useState('Overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const [period, setPeriod] = useState('This week')
  const [query, setQuery] = useState('')

  const filteredRecords = useMemo(() => {
    const normalized = query.toLowerCase().trim()
    if (!normalized) return records
    return records.filter((record) => `${record.name} ${record.ugr} ${record.course}`.toLowerCase().includes(normalized))
  }, [query])

  return (
    <main className="min-h-screen bg-[#f7f8fc] text-[#171a2b]">
      <div className="flex min-h-screen">
        <aside className={`${menuOpen ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-30 flex w-[256px] flex-col border-r border-[#e9eaf2] bg-white px-4 py-5 transition-transform lg:static lg:translate-x-0`}>
          <div className="flex items-center gap-3 px-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-[#5046e5] text-white shadow-lg shadow-indigo-200"><ShieldCheck size={21} /></div>
            <div><p className="text-[15px] font-bold tracking-tight">Attendly</p><p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#9b9daf]">Campus OS</p></div>
            <button className="ml-auto text-[#a4a5b2] lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X /></button>
          </div>

          <div className="mt-10 flex flex-1 flex-col">
            <p className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#a5a6b4]">Workspace</p>
            <nav className="mt-3 flex flex-col gap-1" aria-label="Main navigation">
              {navItems.map(({ label, icon: Icon, count }) => <button key={label} onClick={() => { setActiveNav(label); setMenuOpen(false) }} className={`group flex items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-semibold transition ${activeNav === label ? 'bg-[#f0efff] text-[#5046e5]' : 'text-[#77798b] hover:bg-[#f8f8fb] hover:text-[#303246]'}`}><Icon size={18} strokeWidth={activeNav === label ? 2.4 : 1.8} /><span className="flex-1">{label}</span>{count && <span className={`rounded-md px-2 py-0.5 text-[10px] ${activeNav === label ? 'bg-white text-[#5046e5]' : 'bg-[#f1f2f7] text-[#999baa]'}`}>{count}</span>}</button>)}
            </nav>
            <p className="mt-9 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#a5a6b4]">Manage</p>
            <nav className="mt-3 flex flex-col gap-1">
              <button className="flex items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-semibold text-[#77798b] transition hover:bg-[#f8f8fb] hover:text-[#303246]"><QrCode size={18} strokeWidth={1.8} /><span>QR codes</span><span className="ml-auto size-2 rounded-full bg-[#ee9a43]" /></button>
              <button className="flex items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-semibold text-[#77798b] transition hover:bg-[#f8f8fb] hover:text-[#303246]"><FileBarChart size={18} strokeWidth={1.8} /><span>Reports</span></button>
              <button className="flex items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-semibold text-[#77798b] transition hover:bg-[#f8f8fb] hover:text-[#303246]"><Bell size={18} strokeWidth={1.8} /><span>Announcements</span></button>
            </nav>
            <div className="mt-auto rounded-2xl bg-[#f6f6fe] p-4"><div className="mb-3 flex size-8 items-center justify-center rounded-lg bg-white text-[#5046e5]"><Sparkles size={16} /></div><p className="text-[12px] font-bold">Need a hand?</p><p className="mt-1 text-[11px] leading-relaxed text-[#858698]">Explore the help center to learn more about Attendly.</p><button className="mt-3 text-[11px] font-bold text-[#5046e5]">Visit help center <ChevronRight className="ml-1 inline" size={13} /></button></div>
          </div>
          <div className="mt-5 flex items-center gap-3 border-t border-[#eeeff4] px-2 pt-4"><div className="flex size-9 items-center justify-center rounded-full bg-[#dce8ff] text-[11px] font-bold text-[#3d67b1]">DO</div><div className="min-w-0 flex-1"><p className="truncate text-[12px] font-bold">Dr. Daniel Owusu</p><p className="truncate text-[10px] text-[#999baa]">Senior Lecturer</p></div><Settings size={16} className="text-[#aaabb8]" /></div>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="flex h-[76px] items-center justify-between border-b border-[#e9eaf2] bg-white px-5 sm:px-8 lg:px-10"><div className="flex items-center gap-4"><button className="text-[#6f7183] lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu /></button><div><p className="text-[11px] font-medium text-[#999baa]">Saturday, October 4, 2026</p><h1 className="mt-1 text-[18px] font-bold tracking-tight sm:text-[20px]">Good morning, Daniel</h1></div></div><div className="flex items-center gap-2 sm:gap-4"><button onClick={() => setNotificationsOpen(!notificationsOpen)} className="relative rounded-xl p-2.5 text-[#77798b] transition hover:bg-[#f6f6fb]" aria-label="Notifications"><Bell size={19} strokeWidth={1.8} /><span className="absolute right-2 top-2 size-1.5 rounded-full bg-[#ee7f5d] ring-2 ring-white" /></button><div className="hidden h-7 w-px bg-[#ececf2] sm:block" /><div className="flex items-center gap-2"><div className="flex size-9 items-center justify-center rounded-full bg-[#dce8ff] text-[11px] font-bold text-[#3d67b1]">DO</div><ChevronDown size={15} className="text-[#999baa]" /></div></div></header>
          {notificationsOpen && <div className="absolute right-5 top-[68px] z-20 w-[300px] rounded-2xl border border-[#e7e8f0] bg-white p-4 shadow-xl shadow-[#29245c]/10 sm:right-8"><div className="flex items-center justify-between"><p className="text-sm font-bold">Notifications</p><span className="rounded-full bg-[#f0efff] px-2 py-1 text-[10px] font-bold text-[#5046e5]">3 new</span></div><div className="mt-4 flex flex-col gap-3"><div className="flex gap-3 border-b border-[#f0f0f5] pb-3"><span className="mt-1 size-2 rounded-full bg-[#5046e5]" /><p className="text-xs leading-relaxed text-[#686a7b]">Your CS 301 attendance report is ready to download.</p></div><div className="flex gap-3"><span className="mt-1 size-2 rounded-full bg-[#ee9a43]" /><p className="text-xs leading-relaxed text-[#686a7b]">Room B204 has been reserved for your next class.</p></div></div></div>}

          <div className="mx-auto max-w-[1440px] px-5 py-7 sm:px-8 lg:px-10 lg:py-9">
            <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-[11px] font-bold uppercase tracking-[0.17em] text-[#5046e5]">Lecturer overview</p><h2 className="mt-2 text-[25px] font-bold tracking-[-0.03em] sm:text-[30px]">Your classroom at a glance</h2><p className="mt-1 text-[13px] text-[#858698]">Here&apos;s what&apos;s happening across your courses today.</p></div><div className="relative flex gap-2"><button onClick={() => setShowQr(true)} className="flex items-center gap-2 rounded-xl bg-[#5046e5] px-4 py-2.5 text-[12px] font-bold text-white shadow-lg shadow-indigo-200 transition hover:bg-[#4339d0]"><Plus size={16} /> Generate QR code</button><button className="rounded-xl border border-[#e4e5ed] bg-white p-2.5 text-[#77798b] hover:bg-[#fafaff]" aria-label="More actions" onClick={() => setPeriod(period === 'This week' ? 'This month' : 'This week')}><MoreHorizontal size={17} /></button></div></div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard icon={Users} label="Total students" value="248" detail="Across 6 courses" tint="blue" /><StatCard icon={Check} label="Present today" value="214" detail="86.3% attendance rate" tint="green" trend="+4.6%" /><StatCard icon={XCircle} label="Absent today" value="34" detail="13.7% of total" tint="orange" /><StatCard icon={TrendingUp} label="Avg. attendance" value="91.8%" detail="Across all courses" tint="purple" trend="+2.4%" /></div>

            <div className="mt-6 grid gap-6 xl:grid-cols-[1.65fr_1fr]"><section className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><div className="flex items-start justify-between"><div><h3 className="text-[14px] font-bold">Attendance trends</h3><p className="mt-1 text-[11px] text-[#999baa]">Average attendance across your courses</p></div><select aria-label="Attendance period" value={period} onChange={(event) => setPeriod(event.target.value)} className="rounded-lg border border-[#e9e9f1] bg-white px-3 py-2 text-[11px] font-semibold text-[#77798b] outline-none"><option>This week</option><option>This month</option><option>This semester</option></select></div><div className="mt-7 flex items-end gap-3 sm:gap-5"><div className="flex h-[188px] flex-col justify-between pb-1 text-[10px] text-[#b0b1bd]"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div><div className="relative flex h-[188px] flex-1 items-end justify-between gap-1 border-b border-l border-[#ececf2] bg-[linear-gradient(to_bottom,transparent_24%,#f0f0f5_25%,transparent_26%,transparent_49%,#f0f0f5_50%,transparent_51%,transparent_74%,#f0f0f5_75%,transparent_76%)] px-2 sm:px-4">{trend.map((height, index) => <div key={index} className="group relative flex h-full flex-1 items-end justify-center"><div className="w-full max-w-[22px] rounded-t-md bg-[#c9c7fc] transition-all group-hover:bg-[#5046e5]" style={{ height: `${height}%` }} /><span className="absolute -bottom-6 text-[10px] text-[#aaabb8]">{['M','T','W','T','F','S','S','M','T','W','T','F'][index]}</span></div>)}</div></div><div className="mt-8 flex items-center gap-2 text-[11px] text-[#77798b]"><span className="size-2 rounded-full bg-[#5046e5]" /> <span>Attendance rate</span><span className="ml-auto font-bold text-[#23a27b]">+2.4% <span className="font-normal text-[#999baa]">vs last period</span></span></div></section>
              <section className="rounded-2xl border border-[#e8e9f1] bg-[#5046e5] p-5 text-white shadow-xl shadow-indigo-200 sm:p-6"><div className="flex items-start justify-between"><div><p className="text-[11px] font-medium text-indigo-200">Today&apos;s schedule</p><h3 className="mt-1 text-[17px] font-bold">Your next classes</h3></div><CalendarDays size={19} className="text-indigo-200" /></div><div className="mt-6 flex flex-col gap-4"><Schedule time="10:00 AM" course="CS 301" name="Data Structures" room="Room B204" live /><Schedule time="01:00 PM" course="CS 405" name="Software Engineering" room="Lab C102" /><Schedule time="03:30 PM" course="CS 210" name="Web Technologies" room="Room A301" /></div><button className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-400/60 bg-indigo-500/50 py-2.5 text-[11px] font-bold text-white hover:bg-indigo-400/50">View full schedule <ChevronRight size={14} /></button></section></div>

            <section className="mt-6 rounded-2xl border border-[#e8e9f1] bg-white"><div className="flex flex-col gap-4 border-b border-[#ececf2] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"><div><h3 className="text-[14px] font-bold">Recent attendance</h3><p className="mt-1 text-[11px] text-[#999baa]">Latest verification activity from your classrooms</p></div><div className="flex gap-2"><div className="flex items-center rounded-lg border border-[#e5e6ee] px-3"><Search size={15} className="text-[#aaaab8]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search records" className="w-full bg-transparent px-2 py-2 text-[11px] outline-none placeholder:text-[#b0b1bd] sm:w-36" /></div><button className="flex items-center gap-2 rounded-lg border border-[#e5e6ee] px-3 py-2 text-[11px] font-semibold text-[#77798b]"><FileText size={14} /> <span className="hidden sm:inline">Export</span></button></div></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead><tr className="border-b border-[#f0f0f4] text-[10px] uppercase tracking-[0.12em] text-[#aaabb8]"><th className="px-6 py-3 font-bold">Student</th><th className="px-4 py-3 font-bold">Course</th><th className="px-4 py-3 font-bold">Date &amp; time</th><th className="px-4 py-3 font-bold">Face verification</th><th className="px-4 py-3 font-bold">Status</th><th className="px-6 py-3" /></tr></thead><tbody>{filteredRecords.map((record) => <tr key={record.ugr} className="border-b border-[#f3f3f6] last:border-0 hover:bg-[#fbfbfe]"><td className="px-6 py-4"><div className="flex items-center gap-3"><div className={`flex size-8 items-center justify-center rounded-full text-[10px] font-bold ${record.color}`}>{record.initials}</div><div><p className="text-[12px] font-bold text-[#303246]">{record.name}</p><p className="mt-0.5 text-[10px] text-[#a0a1af]">{record.ugr}</p></div></div></td><td className="px-4 py-4 text-[11px] font-medium text-[#686a7b]">{record.course}</td><td className="px-4 py-4"><p className="text-[11px] font-semibold text-[#555768]">{record.date}</p><p className="mt-0.5 text-[10px] text-[#a0a1af]">{record.time}</p></td><td className="px-4 py-4"><span className={`inline-flex items-center gap-1.5 text-[10px] font-bold ${record.verification === 'Verified' ? 'text-[#239974]' : 'text-[#a0a1af]'}`}><span className={`size-1.5 rounded-full ${record.verification === 'Verified' ? 'bg-[#2db98b]' : 'bg-[#c6c7d0]'}`} />{record.verification}</span></td><td className="px-4 py-4"><StatusBadge status={record.status} /></td><td className="px-6 py-4 text-right"><button aria-label={`Actions for ${record.name}`} className="text-[#b1b2bd] hover:text-[#5046e5]"><MoreHorizontal size={17} /></button></td></tr>)}</tbody></table></div><div className="flex items-center justify-between p-5 sm:px-6"><p className="text-[11px] text-[#999baa]">Showing <span className="font-bold text-[#555768]">{filteredRecords.length}</span> of 248 students</p><button className="flex items-center gap-1 text-[11px] font-bold text-[#5046e5]">View all attendance <ChevronRight size={14} /></button></div></section>
          </div>
        </section>
      </div>
      {showQr && <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#18182b]/40 p-5 backdrop-blur-sm"><div className="w-full max-w-[390px] rounded-3xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5046e5]">Quick action</p><h2 className="mt-1 text-xl font-bold">Generate QR code</h2><p className="mt-1 text-xs text-[#8b8c9a]">Create a secure attendance code for a class.</p></div><button onClick={() => setShowQr(false)} className="rounded-lg p-1 text-[#999baa] hover:bg-[#f6f6fb]" aria-label="Close dialog"><X size={18} /></button></div><div className="mt-6 flex items-center justify-center rounded-2xl bg-[#f7f7fc] p-7"><div className="grid size-36 grid-cols-7 gap-1 rounded-lg bg-white p-3 shadow-sm">{Array.from({ length: 49 }).map((_, index) => <span key={index} className={`${[0,1,2,4,5,6,7,9,11,13,14,15,17,20,21,23,24,25,27,29,30,32,34,35,36,38,40,41,43,45,46,47,48].includes(index) ? 'bg-[#171a2b]' : 'bg-transparent'} rounded-[1px]`} />)}</div></div><div className="mt-5 rounded-xl border border-[#ececf2] p-3"><div className="flex items-center justify-between text-xs"><span className="text-[#8b8c9a]">Course</span><span className="font-bold">CS 301 · Data Structures</span></div><div className="mt-3 flex items-center justify-between text-xs"><span className="text-[#8b8c9a]">Expires in</span><span className="font-bold text-[#ee824f]">45 minutes</span></div></div><div className="mt-5 flex gap-2"><button onClick={() => setShowQr(false)} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#e4e5ed] py-3 text-xs font-bold text-[#686a7b]"><Download size={15} /> Download</button><button onClick={() => setShowQr(false)} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#5046e5] py-3 text-xs font-bold text-white"><Check size={15} /> Done</button></div></div></div>}
    </main>
  )
}

function StatCard({ icon: Icon, label, value, detail, tint, trend }: { icon: typeof Users; label: string; value: string; detail: string; tint: string; trend?: string }) {
  const tones: Record<string, string> = { blue: 'bg-[#eaf1ff] text-[#4b78d0]', green: 'bg-[#e6f8f1] text-[#29a17c]', orange: 'bg-[#fff1e7] text-[#df8246]', purple: 'bg-[#eeecff] text-[#655bd9]' }
  return <div className="rounded-2xl border border-[#e8e9f1] bg-white p-5"><div className="flex items-center justify-between"><div className={`flex size-9 items-center justify-center rounded-xl ${tones[tint]}`}><Icon size={18} /></div>{trend && <span className="rounded-md bg-[#e9faf4] px-2 py-1 text-[10px] font-bold text-[#269a77]">{trend}</span>}</div><p className="mt-5 text-[11px] font-medium text-[#999baa]">{label}</p><p className="mt-1 text-[25px] font-bold tracking-tight">{value}</p><p className="mt-1 text-[10px] text-[#a3a4b1]">{detail}</p></div>
}

function Schedule({ time, course, name, room, live }: { time: string; course: string; name: string; room: string; live?: boolean }) {
  return <div className="flex gap-3"><div className="w-[59px] shrink-0 text-[10px] font-bold text-indigo-200">{time}</div><div className="relative flex-1 border-l border-indigo-400/60 pl-4"><div className="flex items-center gap-2"><p className="text-[12px] font-bold">{course}</p>{live && <span className="rounded-full bg-[#ef9b62] px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide">Now</span>}</div><p className="mt-1 text-[11px] text-indigo-100">{name} · {room}</p></div></div>
}

function StatusBadge({ status }: { status: AttendanceStatus }) {
  const styles = { Present: 'bg-[#e8f8f2] text-[#269b77]', Late: 'bg-[#fff2e8] text-[#de8249]', Absent: 'bg-[#f1f1f5] text-[#9293a1]' }
  return <span className={`inline-flex rounded-md px-2 py-1 text-[10px] font-bold ${styles[status]}`}>{status}</span>
}

'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BookOpen, CalendarDays, ClipboardCheck, FileBarChart, GraduationCap, LayoutDashboard,
  LogOut, Megaphone, Menu, QrCode, School, Send, ShieldCheck, UserRound, Users, X,
  type LucideIcon,
} from 'lucide-react'
import type { Role } from '@/lib/auth/actor'
import { cn } from '@/lib/utils'

type NavItem = { label: string; href: string; icon: LucideIcon }

const NAV: Record<Role, { home: string; workspace: string; items: NavItem[] }> = {
  STUDENT: {
    home: '/student',
    workspace: 'Student workspace',
    items: [
      { label: 'Overview', href: '/student', icon: LayoutDashboard },
      { label: 'My courses', href: '/student/courses', icon: BookOpen },
      { label: 'QR check-in', href: '/student/qr', icon: QrCode },
      { label: 'Attendance', href: '/student/attendance', icon: ClipboardCheck },
      { label: 'Timetable', href: '/student/timetable', icon: CalendarDays },
      { label: 'Announcements', href: '/student/announcements', icon: Megaphone },
      { label: 'Profile', href: '/student/profile', icon: UserRound },
    ],
  },
  LECTURER: {
    home: '/lecturer',
    workspace: 'Lecturer workspace',
    items: [
      { label: 'Overview', href: '/lecturer', icon: LayoutDashboard },
      { label: 'My courses', href: '/lecturer/courses', icon: BookOpen },
      { label: 'Take attendance', href: '/lecturer/attendance', icon: QrCode },
      { label: 'Students', href: '/lecturer/students', icon: Users },
      { label: 'Reports', href: '/lecturer/reports', icon: FileBarChart },
      { label: 'Timetable', href: '/lecturer/timetable', icon: CalendarDays },
      { label: 'Announcements', href: '/lecturer/announcements', icon: Megaphone },
      { label: 'Send notifications', href: '/lecturer/notifications', icon: Send },
      { label: 'Profile', href: '/lecturer/profile', icon: UserRound },
    ],
  },
  HOD: {
    home: '/hod',
    workspace: 'Department workspace',
    items: [
      { label: 'Overview', href: '/hod', icon: LayoutDashboard },
      { label: 'Students', href: '/hod/students', icon: GraduationCap },
      { label: 'Lecturers', href: '/hod/lecturers', icon: Users },
      { label: 'Courses', href: '/hod/courses', icon: BookOpen },
      { label: 'Classrooms', href: '/hod/classrooms', icon: School },
      { label: 'Timetable', href: '/hod/timetable', icon: CalendarDays },
      { label: 'Reports', href: '/hod/reports', icon: FileBarChart },
      { label: 'Announcements', href: '/hod/announcements', icon: Megaphone },
      { label: 'Department', href: '/hod/department', icon: ShieldCheck },
      { label: 'Profile', href: '/hod/profile', icon: UserRound },
    ],
  },
  ADMIN: {
    home: '/admin',
    workspace: 'Administration',
    items: [
      { label: 'Overview', href: '/admin', icon: LayoutDashboard },
      { label: 'Accounts', href: '/admin/accounts', icon: ShieldCheck },
      { label: 'Students', href: '/admin/students', icon: GraduationCap },
      { label: 'Lecturers', href: '/admin/lecturers', icon: Users },
      { label: 'Courses', href: '/admin/courses', icon: BookOpen },
      { label: 'Classrooms', href: '/admin/classrooms', icon: School },
      { label: 'Timetable', href: '/admin/timetable', icon: CalendarDays },
      { label: 'Profile', href: '/admin/profile', icon: UserRound },
    ],
  },
}

const ROLE_LABEL: Record<Role, string> = {
  STUDENT: 'Student',
  LECTURER: 'Lecturer',
  HOD: 'Head of Department',
  ADMIN: 'Administrator',
}

export default function AppShell({ role, user, children }: { role: Role; user: { name: string; email: string }; children: ReactNode }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const config = NAV[role]

  useEffect(() => { setOpen(false) }, [pathname])

  const isActive = (item: NavItem) => item.href === config.home
    ? pathname === config.home
    : pathname === item.href || pathname.startsWith(`${item.href}/`)
  const current = [...config.items].reverse().find(isActive)

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined)
    window.location.assign('/login')
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link href={config.home} className="flex items-center gap-3 px-2" onClick={() => setOpen(false)}>
        <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
          <ShieldCheck size={21} aria-hidden="true" />
        </span>
        <span>
          <span className="block font-heading text-base font-bold leading-tight">Attendly</span>
          <span className="block text-[10px] uppercase tracking-[.18em] text-muted-foreground">{config.workspace}</span>
        </span>
      </Link>

      <nav className="mt-7 flex flex-1 flex-col gap-1 overflow-y-auto" aria-label="Workspace navigation">
        {config.items.map((item) => {
          const Icon = item.icon
          const active = isActive(item)
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
                active ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon size={18} aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </Link>
          )
        })}
      </nav>

      <div className="mt-4 border-t border-border pt-4">
        <div className="flex items-center gap-3 px-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground font-heading text-xs font-bold text-background" aria-hidden="true">
            {(user.name || '?').slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{user.name}</p>
            <p className="truncate text-[11px] text-muted-foreground">{ROLE_LABEL[role]}</p>
          </div>
        </div>
        <button type="button" onClick={signOut} className="mt-3 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          <LogOut size={17} aria-hidden="true" /> Sign out
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-background">
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-68 shrink-0 border-r border-border bg-sidebar p-4 lg:block">
          {sidebar}
        </aside>

        {open && (
          <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <button type="button" className="absolute inset-0 bg-foreground/40" aria-label="Close menu" onClick={() => setOpen(false)} />
            <aside className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-sidebar p-4 shadow-xl">
              <button type="button" onClick={() => setOpen(false)} className="absolute right-3 top-3 rounded-lg p-2 text-muted-foreground hover:bg-muted" aria-label="Close menu">
                <X size={18} aria-hidden="true" />
              </button>
              {sidebar}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur sm:px-6 lg:px-10">
            <button type="button" onClick={() => setOpen(true)} className="rounded-xl p-2 text-muted-foreground hover:bg-muted lg:hidden" aria-label="Open menu">
              <Menu size={20} aria-hidden="true" />
            </button>
            <p className="truncate font-heading text-sm font-bold">{current?.label ?? config.workspace}</p>
            <div className="ml-auto flex items-center gap-3">
              <span className="hidden rounded-full bg-muted px-3 py-1 text-[11px] font-bold text-muted-foreground sm:inline-flex">{ROLE_LABEL[role]}</span>
              <span className="hidden text-sm font-semibold text-foreground md:inline">{user.name}</span>
            </div>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{children}</main>
        </div>
      </div>
    </div>
  )
}

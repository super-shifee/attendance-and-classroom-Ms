-- 001_rbac.sql — Roles, departments, sessions, invites and timetable.
-- Additive and idempotent: safe to run more than once.

create table if not exists public.departments (
  id text primary key default public.gen_object_id(),
  name text not null,
  code text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint departments_name_key unique (name),
  constraint departments_code_key unique (code)
);

insert into public.departments (name, code)
select 'Computer Science', 'CS'
where not exists (select 1 from public.departments where code = 'CS');

-- users: HOD role, department link, account status, last login
alter table public.users drop constraint if exists users_role_check;
alter table public.users add constraint users_role_check check (role = any (array['STUDENT', 'LECTURER', 'HOD', 'ADMIN']));
alter table public.users add column if not exists department_id text references public.departments(id) on delete set null;
alter table public.users add column if not exists status text not null default 'ACTIVE';
alter table public.users drop constraint if exists users_status_check;
alter table public.users add constraint users_status_check check (status = any (array['ACTIVE', 'DISABLED']));
alter table public.users add column if not exists last_login_at timestamptz;
create unique index if not exists users_email_lower_uidx on public.users (lower(email));
create index if not exists users_department_idx on public.users (department_id);
create unique index if not exists users_one_hod_per_department_uidx on public.users (department_id) where role = 'HOD' and department_id is not null;

-- Auth sessions: only the SHA-256 hash of the cookie token is stored
create table if not exists public.auth_sessions (
  id text primary key default public.gen_object_id(),
  user_id text not null references public.users(id) on delete cascade,
  token_hash text not null,
  role_snapshot text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  ip_address text,
  user_agent text,
  constraint auth_sessions_token_hash_key unique (token_hash)
);
create index if not exists auth_sessions_user_idx on public.auth_sessions (user_id);
create index if not exists auth_sessions_expires_idx on public.auth_sessions (expires_at);

-- Rate limiting for login attempts and privileged sends
create table if not exists public.auth_rate_limits (
  key text primary key,
  failure_count integer not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- Single-use account activation / password reset links
create table if not exists public.account_invites (
  id text primary key default public.gen_object_id(),
  user_id text not null references public.users(id) on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by text references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint account_invites_token_hash_key unique (token_hash)
);
create index if not exists account_invites_user_idx on public.account_invites (user_id);

-- Weekly timetable slots. Lecturer and department are derived through courses.
create table if not exists public.timetable_entries (
  id text primary key default public.gen_object_id(),
  course_id text not null references public.courses(id) on delete cascade,
  classroom_id text references public.classrooms(id) on delete set null,
  day_of_week smallint not null,
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint timetable_entries_day_check check (day_of_week between 0 and 6),
  constraint timetable_entries_time_check check (end_time > start_time),
  constraint timetable_entries_slot_key unique (course_id, day_of_week, start_time)
);
create index if not exists timetable_entries_course_idx on public.timetable_entries (course_id, day_of_week);

-- Department ownership on existing entities
alter table public.students add column if not exists department_id text references public.departments(id) on delete set null;
alter table public.lecturers add column if not exists department_id text references public.departments(id) on delete set null;
alter table public.courses add column if not exists department_id text references public.departments(id) on delete set null;
alter table public.classrooms add column if not exists department_id text references public.departments(id) on delete set null;
alter table public.notifications add column if not exists department_id text references public.departments(id) on delete set null;
create index if not exists students_department_idx on public.students (department_id);
create index if not exists lecturers_department_idx on public.lecturers (department_id);
create index if not exists courses_department_idx on public.courses (department_id);
create index if not exists classrooms_department_idx on public.classrooms (department_id);
create index if not exists notifications_department_idx on public.notifications (department_id);

-- In-app inbox can address any user, not only students
alter table public.in_app_notifications add column if not exists user_id text references public.users(id) on delete cascade;
alter table public.in_app_notifications add column if not exists author_user_id text references public.users(id) on delete set null;
create index if not exists in_app_notifications_user_created_idx on public.in_app_notifications (user_id, created_at desc);

-- Backfill: all existing data belongs to Computer Science (CS)
update public.students set department_id = d.id
  from public.departments d where d.code = 'CS' and public.students.department_id is null;
update public.lecturers set department_id = d.id
  from public.departments d where d.code = 'CS' and public.lecturers.department_id is null;
update public.courses set department_id = d.id
  from public.departments d where d.code = 'CS' and public.courses.department_id is null;
update public.classrooms set department_id = d.id
  from public.departments d where d.code = 'CS' and public.classrooms.department_id is null;
update public.users set department_id = d.id
  from public.departments d where d.code = 'CS' and public.users.department_id is null and public.users.role in ('STUDENT', 'LECTURER');
update public.in_app_notifications i
  set user_id = s.user_id
  from public.students s
  where i.user_id is null and i.student_id = s.id and s.user_id is not null;

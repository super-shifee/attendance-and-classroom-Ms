// Applies every SQL file in scripts/migrations once, in filename order.
// Usage: node --env-file-if-exists=.env.development.local scripts/apply-migrations.mjs
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import postgres from 'postgres'

const url = process.env.POSTGRES_URL?.trim()
if (!url) {
  console.error('POSTGRES_URL is not configured.')
  process.exit(1)
}

const sql = postgres(url, { prepare: false, max: 1 })
const migrationsDir = path.join(process.cwd(), 'scripts', 'migrations')

try {
  await sql`create table if not exists public.schema_migrations (
    version text primary key,
    applied_at timestamptz not null default now()
  )`

  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort()
  if (!files.length) {
    console.log('No migration files found.')
  }

  for (const file of files) {
    const version = file.replace(/\.sql$/, '')
    const [existing] = await sql`select version from public.schema_migrations where version = ${version}`
    if (existing) {
      console.log(`skip ${version} (already applied)`)
      continue
    }
    const body = await readFile(path.join(migrationsDir, file), 'utf8')
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('attendly_migrations'))`
      const [applied] = await tx`select version from public.schema_migrations where version = ${version}`
      if (applied) return
      await tx.unsafe(body)
      await tx`insert into public.schema_migrations (version) values (${version})`
      console.log(`applied ${version}`)
    })
  }
  console.log('Migrations up to date.')
} catch (cause) {
  console.error('Migration failed:', cause instanceof Error ? cause.message : cause)
  process.exitCode = 1
} finally {
  await sql.end()
}

// Creates an administrator account without a temporary password ever being printed.
// Usage:
//   ADMIN_PASSWORD=... node --env-file-if-exists=.env.development.local scripts/create-admin.mjs --email admin@example.edu --name "Registrar"
//   ... --add   (allow creating another admin when one already exists)
// Without ADMIN_PASSWORD the password is read from a hidden interactive prompt.
import { randomBytes, scrypt as scryptCallback } from 'node:crypto'
import { promisify } from 'node:util'
import postgres from 'postgres'

const scrypt = promisify(scryptCallback)
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 }

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (!token.startsWith('--')) continue
    const key = token.slice(2)
    const next = argv[i + 1]
    if (!next || next.startsWith('--')) args[key] = true
    else { args[key] = next; i += 1 }
  }
  return args
}

async function hashPassword(password) {
  const salt = randomBytes(16)
  const key = await scrypt(password.normalize('NFKC'), salt, 64, { ...SCRYPT_PARAMS, maxmem: 64 * 1024 * 1024 })
  return `scrypt$${SCRYPT_PARAMS.N}$${SCRYPT_PARAMS.r}$${SCRYPT_PARAMS.p}$${salt.toString('hex')}$${key.toString('hex')}`
}

async function promptHidden(question) {
  const { stdin, stdout } = process
  if (!stdin.isTTY) throw new Error('No TTY available; set ADMIN_PASSWORD instead.')
  stdout.write(question)
  const wasRaw = stdin.isRaw
  stdin.setRawMode?.(true)
  stdin.resume()
  const chars = []
  return new Promise((resolve, reject) => {
    const onData = (buffer) => {
      for (const byte of buffer) {
        if (byte === 13 || byte === 10) {
          stdin.setRawMode?.(wasRaw ?? false)
          stdin.pause()
          stdin.removeListener('data', onData)
          stdout.write('\n')
          resolve(Buffer.from(chars).toString('utf8'))
          return
        }
        if (byte === 3) {
          stdin.setRawMode?.(wasRaw ?? false)
          stdin.pause()
          reject(new Error('Cancelled.'))
          return
        }
        if (byte === 127 || byte === 8) chars.pop()
        else chars.push(byte)
      }
    }
    stdin.on('data', onData)
  })
}

const args = parseArgs(process.argv.slice(2))
const email = typeof args.email === 'string' ? args.email.trim().toLowerCase() : ''
const name = typeof args.name === 'string' ? args.name.trim() : ''
const allowAdd = args.add === true
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Provide a valid --email.')
  process.exit(1)
}
if (!name) {
  console.error('Provide --name.')
  process.exit(1)
}

let password = process.env.ADMIN_PASSWORD ?? ''
if (!password) password = await promptHidden('Administrator password (min 10 characters): ')
if (password.length < 10 || password.length > 200) {
  console.error('Password must be between 10 and 200 characters.')
  process.exit(1)
}

const url = process.env.POSTGRES_URL?.trim()
if (!url) {
  console.error('POSTGRES_URL is not configured.')
  process.exit(1)
}
const sql = postgres(url, { prepare: false, max: 1 })

try {
  const [{ count }] = await sql`select count(*)::int as count from public.users where role = 'ADMIN'`
  if (count > 0 && !allowAdd) {
    console.error('An administrator already exists. Re-run with --add to create another one.')
    process.exitCode = 1
  } else {
    const [existing] = await sql`select id, role from public.users where lower(email) = ${email} limit 1`
    if (existing && existing.role !== 'ADMIN') {
      console.error('That email belongs to a non-administrator account.')
      process.exitCode = 1
    } else {
      const passwordHash = await hashPassword(password)
      const [saved] = existing
        ? await sql`update public.users set name = ${name}, password_hash = ${passwordHash}, status = 'ACTIVE', role = 'ADMIN', updated_at = now() where id = ${existing.id} returning id, email`
        : await sql`insert into public.users (name, email, role, status, password_hash) values (${name}, ${email}, 'ADMIN', 'ACTIVE', ${passwordHash}) returning id, email`
      console.log(`Administrator ready: ${saved.email}`)
    }
  }
} catch (cause) {
  console.error('Could not create administrator:', cause instanceof Error ? cause.message : cause)
  process.exitCode = 1
} finally {
  await sql.end()
}

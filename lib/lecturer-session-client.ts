export type LecturerSession = { lecturer: { _id: string; fullName: string; staffId: string; campus: string } }

export const LECTURER_SESSION_KEY = '/api/auth/lecturer/session'

export async function lecturerSessionFetcher(url: string): Promise<LecturerSession | null> {
  const response = await fetch(url, { cache: 'no-store' })
  if (response.status === 401) return null
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Could not check lecturer sign-in.')
  return data
}

export async function endLecturerSession(): Promise<void> {
  await fetch('/api/auth/lecturer/logout', { method: 'POST' })
}

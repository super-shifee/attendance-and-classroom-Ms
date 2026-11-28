import { NextResponse } from 'next/server'
import { z } from 'zod'
import { connectDb, AttendanceRecord } from '@/lib/models'
import { getSolanaConfiguration } from '@/lib/solana/config'
import { createAttendanceCommitment } from '@/lib/solana/commitment'
import { SolanaAttendanceAnchor } from '@/lib/solana/models'
import { anchorAttendanceCommitment, isAttendanceCommitmentOnChain } from '@/lib/solana/anchor-attendance'

export const runtime = 'nodejs'

const requestSchema = z.object({ recordId: z.string().regex(/^[a-f\d]{24}$/i) })
const json = (body: unknown, status = 200) => NextResponse.json(body, { status })

export async function POST(request: Request) {
  let configuration
  try {
    configuration = getSolanaConfiguration()
  } catch (cause) {
    console.error('[solana] optional attendance anchoring is misconfigured', cause instanceof Error ? cause.message : 'unknown error')
    return json({ status: 'disabled', message: 'Optional Solana anchoring is not configured.' }, 503)
  }
  if (!configuration) return json({ status: 'disabled', message: 'Solana anchoring is disabled; attendance was saved normally.' })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, 400)
  }
  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) return json({ error: 'Invalid attendance record identifier.' }, 400)

  try {
    await connectDb()
    const attendance = await AttendanceRecord.findById(parsed.data.recordId).lean()
    if (!attendance) return json({ error: 'Attendance record was not found.' }, 404)

    const commitment = createAttendanceCommitment(attendance, configuration.commitmentSecret)
    const commitmentHex = commitment.toString('hex')
    let saved = await SolanaAttendanceAnchor.findOne({ attendanceRecordId: attendance._id }).lean()
    if (saved && saved.commitment !== commitmentHex) {
      return json({ status: 'failed', message: 'The commitment secret changed after this record was first anchored.' }, 409)
    }
    if (!saved) {
      try {
        saved = await SolanaAttendanceAnchor.findOneAndUpdate(
          { attendanceRecordId: attendance._id },
          { $setOnInsert: { attendanceRecordId: attendance._id, commitment: commitmentHex, status: 'PENDING' } },
          { upsert: true, new: true, setDefaultsOnInsert: true },
        ).lean()
      } catch (cause: any) {
        if (cause?.code !== 11000) throw cause
        saved = await SolanaAttendanceAnchor.findOne({ attendanceRecordId: attendance._id }).lean()
      }
    }
    if (!saved) throw new Error('Could not create the Solana anchor state.')
    if (saved.commitment !== commitmentHex) return json({ status: 'failed', message: 'The existing proof does not match the current commitment secret.' }, 409)
    if (saved.status === 'CONFIRMED') return json({ status: 'confirmed', signature: saved.signature ?? null, alreadyAnchored: true })
    if ((saved.attempts ?? 0) >= 5) {
      return json({ status: 'failed', retryable: false, message: 'Solana retry limit reached. Attendance remains saved normally.' }, 429)
    }

    await SolanaAttendanceAnchor.updateOne(
      { _id: saved._id },
      { $set: { status: 'PENDING' }, $inc: { attempts: 1 }, $unset: { lastError: 1 } },
    )

    let signature: string | null = null
    try {
      signature = await anchorAttendanceCommitment(configuration, commitment)
    } catch (cause) {
      if (!(await isAttendanceCommitmentOnChain(configuration, commitment))) throw cause
    }

    await SolanaAttendanceAnchor.updateOne(
      { _id: saved._id },
      { $set: { status: 'CONFIRMED', ...(signature ? { signature } : {}), confirmedAt: new Date() }, $unset: { lastError: 1 } },
    )
    return json({ status: 'confirmed', signature })
  } catch (cause) {
    console.error('[solana] optional attendance anchor failed', cause instanceof Error ? cause.message : 'unknown error')
    try {
      await SolanaAttendanceAnchor.updateOne(
        { attendanceRecordId: parsed.data.recordId },
        { $set: { status: 'FAILED', lastError: 'Solana transaction could not be confirmed.' } },
      )
    } catch {
      // Attendance remains saved even if the optional Solana status cannot be updated.
    }
    return json({ status: 'failed', retryable: true, message: 'Attendance was saved normally, but Solana anchoring failed. You can retry it later.' }, 502)
  }
}

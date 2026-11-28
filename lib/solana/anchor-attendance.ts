import { createHash } from 'node:crypto'
import {
  Connection,
  Keypair,
  PublicKey,
  sendAndConfirmTransaction,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js'
import type { SolanaConfiguration } from '@/lib/solana/config'

const instructionDiscriminator = (name: string) => createHash('sha256').update(`global:${name}`).digest().subarray(0, 8)
const accountDiscriminator = (name: string) => createHash('sha256').update(`account:${name}`).digest().subarray(0, 8)

function loadAuthority(secret: string) {
  let parsed: unknown
  try {
    parsed = JSON.parse(secret)
  } catch {
    throw new Error('SOLANA_AUTHORITY_PRIVATE_KEY must be a JSON array of 64 secret-key bytes.')
  }
  if (!Array.isArray(parsed) || parsed.length !== 64 || parsed.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
    throw new Error('SOLANA_AUTHORITY_PRIVATE_KEY must be a JSON array of 64 secret-key bytes.')
  }
  return Keypair.fromSecretKey(Uint8Array.from(parsed))
}

function deriveConfigAddress(programId: PublicKey) {
  return PublicKey.findProgramAddressSync([Buffer.from('config')], programId)[0]
}

function deriveAttendanceAddress(programId: PublicKey, commitment: Buffer) {
  return PublicKey.findProgramAddressSync([Buffer.from('attendance'), commitment], programId)[0]
}

function assertProgramAccount(data: Buffer, expectedName: string, minimumLength: number) {
  if (data.length < minimumLength || !data.subarray(0, 8).equals(accountDiscriminator(expectedName))) {
    throw new Error('The Solana program returned an unexpected account layout.')
  }
}

async function ensureProgramConfig(connection: Connection, programId: PublicKey, authority: Keypair) {
  const configAddress = deriveConfigAddress(programId)
  let account = await connection.getAccountInfo(configAddress, 'confirmed')

  if (!account) {
    const instruction = new TransactionInstruction({
      programId,
      keys: [
        { pubkey: configAddress, isSigner: false, isWritable: true },
        { pubkey: authority.publicKey, isSigner: true, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data: instructionDiscriminator('initialize'),
    })
    try {
      await sendAndConfirmTransaction(connection, new Transaction().add(instruction), [authority], { commitment: 'confirmed' })
    } catch (cause) {
      account = await connection.getAccountInfo(configAddress, 'confirmed')
      if (!account) throw cause
    }
    account ??= await connection.getAccountInfo(configAddress, 'confirmed')
  }

  if (!account || !account.owner.equals(programId)) throw new Error('Solana program configuration account is missing or invalid.')
  assertProgramAccount(account.data, 'ProgramConfig', 40)
  const configuredAuthority = new PublicKey(account.data.subarray(8, 40))
  if (!configuredAuthority.equals(authority.publicKey)) throw new Error('The deployed Solana program is configured with a different authority.')
  return configAddress
}

export async function isAttendanceCommitmentOnChain(configuration: SolanaConfiguration, commitment: Buffer) {
  const connection = new Connection(configuration.rpcUrl, 'confirmed')
  const programId = new PublicKey(configuration.programId)
  const address = deriveAttendanceAddress(programId, commitment)
  const account = await connection.getAccountInfo(address, 'confirmed')
  if (!account) return false
  if (!account.owner.equals(programId)) throw new Error('The attendance proof address is owned by an unexpected program.')
  assertProgramAccount(account.data, 'AttendanceAnchor', 40)
  if (!account.data.subarray(8, 40).equals(commitment)) throw new Error('The stored Solana proof does not match the attendance commitment.')
  return true
}

export async function anchorAttendanceCommitment(configuration: SolanaConfiguration, commitment: Buffer) {
  if (commitment.length !== 32) throw new Error('Attendance commitment must be 32 bytes.')
  const connection = new Connection(configuration.rpcUrl, 'confirmed')
  const programId = new PublicKey(configuration.programId)
  const authority = loadAuthority(configuration.authorityPrivateKey)
  if (authority.publicKey.toBase58() !== configuration.authorityPublicKey) {
    throw new Error('SOLANA_AUTHORITY_PRIVATE_KEY does not match SOLANA_AUTHORITY_PUBLIC_KEY.')
  }
  const configAddress = await ensureProgramConfig(connection, programId, authority)
  const attendanceAddress = deriveAttendanceAddress(programId, commitment)
  const existing = await connection.getAccountInfo(attendanceAddress, 'confirmed')
  if (existing) {
    if (!existing.owner.equals(programId)) throw new Error('The attendance proof address is owned by an unexpected program.')
    assertProgramAccount(existing.data, 'AttendanceAnchor', 40)
    if (!existing.data.subarray(8, 40).equals(commitment)) throw new Error('The existing Solana proof does not match the attendance commitment.')
    return null
  }

  const instruction = new TransactionInstruction({
    programId,
    keys: [
      { pubkey: configAddress, isSigner: false, isWritable: false },
      { pubkey: attendanceAddress, isSigner: false, isWritable: true },
      { pubkey: authority.publicKey, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([instructionDiscriminator('anchor_attendance'), commitment]),
  })

  return sendAndConfirmTransaction(connection, new Transaction().add(instruction), [authority], { commitment: 'confirmed' })
}

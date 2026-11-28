import { PublicKey } from '@solana/web3.js'

export type SolanaConfiguration = {
  rpcUrl: string
  programId: string
  authorityPublicKey: string
  authorityPrivateKey: string
  commitmentSecret: string
}

const REQUIRED_ENVIRONMENT = [
  'SOLANA_RPC_URL',
  'SOLANA_PROGRAM_ID',
  'SOLANA_AUTHORITY_PUBLIC_KEY',
  'SOLANA_AUTHORITY_PRIVATE_KEY',
  'SOLANA_COMMITMENT_SECRET',
] as const

export function getSolanaConfiguration(): SolanaConfiguration | null {
  const values = Object.fromEntries(REQUIRED_ENVIRONMENT.map((key) => [key, process.env[key]?.trim() ?? '']))
  const configuredCount = Object.values(values).filter(Boolean).length
  if (configuredCount === 0) return null
  if (configuredCount !== REQUIRED_ENVIRONMENT.length) {
    throw new Error('Solana configuration is incomplete. Set all required SOLANA_* environment variables to enable anchoring.')
  }

  const rpcUrl = new URL(values.SOLANA_RPC_URL)
  const localHttpEndpoint = rpcUrl.protocol === 'http:' && ['localhost', '127.0.0.1', '::1'].includes(rpcUrl.hostname)
  if ((rpcUrl.protocol !== 'https:' && !localHttpEndpoint) || rpcUrl.username || rpcUrl.password) {
    throw new Error('SOLANA_RPC_URL must use HTTPS, except for a local HTTP validator, and must not embed credentials.')
  }
  new PublicKey(values.SOLANA_PROGRAM_ID)
  new PublicKey(values.SOLANA_AUTHORITY_PUBLIC_KEY)
  if (Buffer.byteLength(values.SOLANA_COMMITMENT_SECRET, 'utf8') < 32) {
    throw new Error('SOLANA_COMMITMENT_SECRET must contain at least 32 bytes of random secret material.')
  }

  return {
    rpcUrl: rpcUrl.toString(),
    programId: values.SOLANA_PROGRAM_ID,
    authorityPublicKey: values.SOLANA_AUTHORITY_PUBLIC_KEY,
    authorityPrivateKey: values.SOLANA_AUTHORITY_PRIVATE_KEY,
    commitmentSecret: values.SOLANA_COMMITMENT_SECRET,
  }
}

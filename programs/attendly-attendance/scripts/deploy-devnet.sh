#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
WORKSPACE_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
PROGRAM_KEYPAIR="$WORKSPACE_DIR/target/deploy/attendly_attendance-keypair.json"

export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$HOME/.avm/bin:$HOME/.local/bin:$PATH"

if [[ "${CONFIRM_DEVNET_DEPLOYMENT:-}" != "YES" ]]; then
  printf 'No transaction sent. Review the deployment, then set CONFIRM_DEVNET_DEPLOYMENT=YES to deploy to Devnet.\n' >&2
  exit 1
fi
: "${ANCHOR_WALLET:?Set ANCHOR_WALLET to your funded Devnet wallet keypair path}"
: "${SOLANA_AUTHORITY_PUBLIC_KEY:?Set SOLANA_AUTHORITY_PUBLIC_KEY to your wallet public key}"

if [[ ! -f "$ANCHOR_WALLET" ]]; then
  printf 'Wallet keypair file not found at ANCHOR_WALLET.\n' >&2
  exit 1
fi
if [[ ! -f "$PROGRAM_KEYPAIR" ]]; then
  printf 'Program keypair missing. Run scripts/generate-program-id.sh and preserve its ignored keypair.\n' >&2
  exit 1
fi

WALLET_PUBLIC_KEY="$(solana-keygen pubkey "$ANCHOR_WALLET")"
if [[ "$WALLET_PUBLIC_KEY" != "$SOLANA_AUTHORITY_PUBLIC_KEY" ]]; then
  printf 'The Devnet wallet must match SOLANA_AUTHORITY_PUBLIC_KEY compiled into the Anchor program.\n' >&2
  exit 1
fi

cd "$WORKSPACE_DIR"
NO_DNA=1 anchor keys sync --provider.cluster devnet
printf 'Devnet target: https://api.devnet.solana.com\n'
printf 'Program ID: '
solana-keygen pubkey "$PROGRAM_KEYPAIR"
printf 'Authority / fee payer: %s\n' "$WALLET_PUBLIC_KEY"
printf 'Current Devnet balance:\n'
solana balance "$WALLET_PUBLIC_KEY" --url https://api.devnet.solana.com

NO_DNA=1 anchor build
NO_DNA=1 anchor deploy \
  --program-name attendly_attendance \
  --program-keypair "$PROGRAM_KEYPAIR" \
  --provider.cluster devnet \
  --provider.wallet "$ANCHOR_WALLET"

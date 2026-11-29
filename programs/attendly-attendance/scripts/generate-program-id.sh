#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
WORKSPACE_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
PROGRAM_KEYPAIR="$WORKSPACE_DIR/target/deploy/attendly_attendance-keypair.json"

export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$HOME/.avm/bin:$HOME/.local/bin:$PATH"
mkdir -p "$WORKSPACE_DIR/target/deploy"

if [[ ! -f "$PROGRAM_KEYPAIR" ]]; then
  solana-keygen new --silent --no-bip39-passphrase --outfile "$PROGRAM_KEYPAIR"
fi

cd "$WORKSPACE_DIR"
NO_DNA=1 anchor keys sync --provider.cluster devnet
NO_DNA=1 anchor keys sync --provider.cluster localnet
printf 'Generated Program ID: '
solana-keygen pubkey "$PROGRAM_KEYPAIR"
printf 'Private program keypair remains in the git-ignored target/deploy directory.\n'

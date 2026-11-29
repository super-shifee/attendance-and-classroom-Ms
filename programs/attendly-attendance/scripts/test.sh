#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
WORKSPACE_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
TEST_AUTHORITY_KEYPAIR="$WORKSPACE_DIR/target/deploy/attendly_test_authority-keypair.json"
AUTHORITY_KEYPAIR="${ANCHOR_WALLET:-$TEST_AUTHORITY_KEYPAIR}"

export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$HOME/.avm/bin:$HOME/.local/bin:$PATH"

if [[ ! -f "$AUTHORITY_KEYPAIR" ]]; then
  if [[ -n "${ANCHOR_WALLET:-}" ]]; then
    printf 'Wallet keypair file not found at ANCHOR_WALLET.\n' >&2
    exit 1
  fi
  mkdir -p "$WORKSPACE_DIR/target/deploy"
  solana-keygen new --silent --no-bip39-passphrase --outfile "$TEST_AUTHORITY_KEYPAIR"
fi

AUTHORITY_PUBLIC_KEY="$(solana-keygen pubkey "$AUTHORITY_KEYPAIR")"
if [[ -n "${SOLANA_AUTHORITY_PUBLIC_KEY:-}" && "$SOLANA_AUTHORITY_PUBLIC_KEY" != "$AUTHORITY_PUBLIC_KEY" ]]; then
  printf 'SOLANA_AUTHORITY_PUBLIC_KEY must match the selected local test signer.\n' >&2
  exit 1
fi

export SOLANA_AUTHORITY_PUBLIC_KEY="$AUTHORITY_PUBLIC_KEY"
export ANCHOR_WALLET="$AUTHORITY_KEYPAIR"
cd "$WORKSPACE_DIR"
NO_DNA=1 anchor build
NO_DNA=1 cargo test --locked

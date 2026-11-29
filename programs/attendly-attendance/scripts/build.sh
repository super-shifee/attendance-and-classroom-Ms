#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
WORKSPACE_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"

: "${SOLANA_AUTHORITY_PUBLIC_KEY:?Set SOLANA_AUTHORITY_PUBLIC_KEY before building the program}"
export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$HOME/.avm/bin:$HOME/.local/bin:$PATH"

cd "$WORKSPACE_DIR"
NO_DNA=1 anchor build

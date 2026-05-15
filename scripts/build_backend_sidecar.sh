#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -x ".venv/bin/python" ]; then
  echo "Missing .venv. Create it first with: python -m venv .venv && source .venv/bin/activate && pip install -r backend/requirements.txt"
  exit 1
fi

if command -v rustc >/dev/null 2>&1; then
  TARGET_TRIPLE="$(rustc -Vv | awk '/host:/ {print $2}')"
else
  ARCH="$(uname -m)"
  if [ "$ARCH" = "arm64" ]; then
    TARGET_TRIPLE="aarch64-apple-darwin"
  else
    TARGET_TRIPLE="x86_64-apple-darwin"
  fi
  echo "rustc was not found; using inferred target triple: $TARGET_TRIPLE"
  echo "Install Rust before building the final Tauri app."
fi
SIDECAR_DIR="apps/desktop/src-tauri/binaries"
SIDECAR_PATH="$SIDECAR_DIR/clinical-redaction-backend-$TARGET_TRIPLE"

".venv/bin/python" -m PyInstaller \
  --noconfirm \
  --clean \
  --onefile \
  --name clinical-redaction-backend \
  --paths backend \
  --add-data "backend/app/prompts:app/prompts" \
  backend/app/sidecar.py

mkdir -p "$SIDECAR_DIR"
cp "dist/clinical-redaction-backend" "$SIDECAR_PATH"
chmod +x "$SIDECAR_PATH"

echo "Built backend sidecar: $SIDECAR_PATH"

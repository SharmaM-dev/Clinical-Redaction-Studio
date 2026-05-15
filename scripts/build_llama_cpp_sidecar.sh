#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v git >/dev/null 2>&1; then
  echo "git is required to fetch llama.cpp."
  exit 1
fi

if ! command -v cmake >/dev/null 2>&1; then
  echo "cmake is required to build llama.cpp."
  echo "Install it on macOS with: brew install cmake"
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
fi

WORK_DIR=".cache/llama.cpp"
BUILD_DIR="$WORK_DIR/build"
SIDECAR_DIR="apps/desktop/src-tauri/binaries"
SIDECAR_PATH="$SIDECAR_DIR/llama-server-$TARGET_TRIPLE"
JOBS="$(sysctl -n hw.ncpu 2>/dev/null || echo 4)"

if [ ! -d "$WORK_DIR/.git" ]; then
  mkdir -p "$(dirname "$WORK_DIR")"
  git clone --depth 1 https://github.com/ggml-org/llama.cpp.git "$WORK_DIR"
else
  git -C "$WORK_DIR" pull --ff-only
fi

cmake -S "$WORK_DIR" -B "$BUILD_DIR" \
  -DCMAKE_BUILD_TYPE=Release \
  -DBUILD_SHARED_LIBS=OFF \
  -DGGML_METAL=ON \
  -DLLAMA_OPENSSL=OFF \
  -DLLAMA_CURL=OFF

cmake --build "$BUILD_DIR" --config Release --target llama-server -j "$JOBS"

SERVER_BIN="$BUILD_DIR/bin/llama-server"
if [ ! -x "$SERVER_BIN" ]; then
  SERVER_BIN="$(find "$BUILD_DIR" -type f -name llama-server -perm +111 | head -n 1)"
fi

if [ -z "${SERVER_BIN:-}" ] || [ ! -x "$SERVER_BIN" ]; then
  echo "Could not find built llama-server binary under $BUILD_DIR."
  exit 1
fi

mkdir -p "$SIDECAR_DIR"
cp "$SERVER_BIN" "$SIDECAR_PATH"
chmod +x "$SIDECAR_PATH"

echo "Built llama.cpp sidecar: $SIDECAR_PATH"

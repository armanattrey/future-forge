#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$(dirname "$0")"

PORT="${PORT:-4001}"

# Ensure production UI bundle exists
if [ ! -d "dist" ]; then
  echo "[NOVA] Building frontend..."
  npm run build
fi

echo "[NOVA] Starting unified server on http://localhost:${PORT}..."
node server/index.ts &
SERVER_PID=$!

cleanup() {
  echo ""
  echo "[NOVA] Shutting down server and Cloudflare Tunnel..."
  kill "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

sleep 1.5
echo "[NOVA] Launching free Cloudflare HTTPS Tunnel..."
cloudflared tunnel --url "http://localhost:${PORT}"

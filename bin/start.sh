#!/usr/bin/env bash
# Starts the local Supabase stack (Docker) and the Next.js dev server in
# the background. Safe to re-run — no-ops if either is already up.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="$ROOT_DIR/.run"
PID_FILE="$RUN_DIR/dev-server.pid"
LOG_FILE="$RUN_DIR/dev-server.log"
PORT="${PORT:-3000}"

mkdir -p "$RUN_DIR"
cd "$ROOT_DIR"

if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  echo "Dev server already running (PID $(cat "$PID_FILE")) — http://localhost:$PORT"
  exit 0
fi

echo "Starting local Supabase stack..."
supabase start

echo "Starting Next.js dev server on port $PORT..."
nohup env PORT="$PORT" pnpm dev >"$LOG_FILE" 2>&1 </dev/null &
DEV_PID=$!
echo "$DEV_PID" >"$PID_FILE"
disown "$DEV_PID" 2>/dev/null || true

sleep 1
if kill -0 "$DEV_PID" 2>/dev/null; then
  echo "Dev server started (PID $DEV_PID) — http://localhost:$PORT"
  echo "Logs: $LOG_FILE"
else
  echo "Dev server failed to start — check $LOG_FILE" >&2
  rm -f "$PID_FILE"
  exit 1
fi

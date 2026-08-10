#!/usr/bin/env bash
# Stops the Next.js dev server and the local Supabase stack. Best-effort —
# safe to run even if one or both are already stopped.
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="$ROOT_DIR/.run"
PID_FILE="$RUN_DIR/dev-server.pid"
PORT="${PORT:-3000}"

cd "$ROOT_DIR"

if [ -f "$PID_FILE" ]; then
  PID="$(cat "$PID_FILE")"
  if kill -0 "$PID" 2>/dev/null; then
    echo "Stopping dev server (PID $PID)..."
    kill "$PID" 2>/dev/null || true
    for _ in 1 2 3 4 5; do
      kill -0 "$PID" 2>/dev/null || break
      sleep 1
    done
    kill -0 "$PID" 2>/dev/null && kill -9 "$PID" 2>/dev/null || true
  fi
  rm -f "$PID_FILE"
fi

# Belt-and-braces: clear anything still bound to the port, in case the pid
# file was stale or `next dev` left a child process behind.
if command -v lsof >/dev/null 2>&1; then
  PORT_PIDS="$(lsof -ti "tcp:$PORT" -sTCP:LISTEN 2>/dev/null || true)"
  if [ -n "$PORT_PIDS" ]; then
    echo "Clearing anything still listening on port $PORT..."
    echo "$PORT_PIDS" | xargs kill 2>/dev/null || true
  fi
fi

echo "Stopping local Supabase stack..."
supabase stop || echo "(supabase stop reported an issue — it may already have been stopped)"

echo "Stopped."

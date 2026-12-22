#!/usr/bin/env bash
# One command for a phone test on the same Wi-Fi: the model server, the website and an HTTPS front for it.
#
#   bash dev/phone.sh            uses the last website build (builds once if there is none)
#   bash dev/phone.sh --build    builds the website again first (after code or model changes)
#
# It prints the address to open. Ctrl+C stops everything it started. Nothing leaves your network.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VENV="${DFD_VENV:-$HOME/.venvs/dfd-server}"
SITE_PORT="${DFD_SITE_PORT:-3300}"
HTTPS_PORT="${DFD_HTTPS_PORT:-3443}"
pids=()
stop() { for pid in "${pids[@]:-}"; do [ -n "$pid" ] && kill "$pid" 2>/dev/null || true; done; }
trap stop EXIT INT TERM
say() { printf '== %s\n' "$*"; }
up() { curl -fsS -o /dev/null --max-time 2 "$1" 2>/dev/null; }

if up "http://127.0.0.1:8000/health"; then
  say "Model server already running on port 8000."
else
  [ -x "$VENV/bin/uvicorn" ] || { echo "No server environment at $VENV. Run: bash server/setup.sh" >&2; exit 1; }
  say "Starting the model server (the models take about a minute to load)."
  (cd "$ROOT/server" && exec "$VENV/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000) >/tmp/dfd-model-server.log 2>&1 &
  pids+=($!)
fi

if up "http://127.0.0.1:$SITE_PORT/"; then
  say "Website already running on port $SITE_PORT."
else
  if [ "${1:-}" = "--build" ] || [ ! -f "$ROOT/web/.next/BUILD_ID" ]; then
    say "Building the website (one to two minutes)."
    (cd "$ROOT" && npm run build -w @dfd/web)
  fi
  say "Starting the website on port $SITE_PORT."
  (cd "$ROOT/web" && exec npx next start -p "$SITE_PORT") >/tmp/dfd-website.log 2>&1 &
  pids+=($!)
  for _ in $(seq 1 40); do up "http://127.0.0.1:$SITE_PORT/" && break; sleep 1; done
fi

node "$ROOT/dev/phone-https.mjs" "$SITE_PORT" "$HTTPS_PORT"

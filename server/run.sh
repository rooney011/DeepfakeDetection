#!/usr/bin/env bash
# Starts the model server and a Cloudflare quick tunnel, so a phone can reach the server over HTTPS.
# The camera needs HTTPS, and an HTTPS page cannot call a plain http:// server (CLAUDE.md section 6).
#
#   bash server/run.sh        then put the printed https address into the web app
#
# Ctrl+C stops both. While it runs, anyone who has the address can reach the server.
# To let only the web app call it: DFD_ALLOWED_ORIGINS=https://your-app.vercel.app bash server/run.sh
# Other settings: DFD_VENV (default ~/.venvs/dfd-server), DFD_PORT (default 8000).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
VENV="${DFD_VENV:-$HOME/.venvs/dfd-server}"
PORT="${DFD_PORT:-8000}"
BIN="$HOME/.local/bin"
CLOUDFLARED_URL="https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"

say() { printf '== %s\n' "$*"; }
fail() { printf 'Error: %s\n' "$*" >&2; exit 1; }

command -v curl >/dev/null || fail "curl is missing. Install it first."
[ -x "$VENV/bin/uvicorn" ] || fail "No server environment at $VENV. Run: bash server/setup.sh"
if curl -fsS -o /dev/null --max-time 2 "http://127.0.0.1:$PORT/health" 2>/dev/null; then
  fail "Something is already running on port $PORT. Stop it, or pick another port with DFD_PORT."
fi

# cloudflared: use the one on PATH or in ~/.local/bin, else download the official build.
CLOUDFLARED="$(command -v cloudflared || true)"
[ -z "$CLOUDFLARED" ] && [ -x "$BIN/cloudflared" ] && CLOUDFLARED="$BIN/cloudflared"
if [ -z "$CLOUDFLARED" ]; then
  [ "$(uname -s)-$(uname -m)" = "Linux-x86_64" ] ||
    fail "cloudflared is missing. Get it from https://github.com/cloudflare/cloudflared/releases"
  say "Downloading cloudflared into $BIN"
  mkdir -p "$BIN"
  curl -fSL --retry 2 -o "$BIN/cloudflared.part" "$CLOUDFLARED_URL"
  chmod +x "$BIN/cloudflared.part"
  mv "$BIN/cloudflared.part" "$BIN/cloudflared"
  CLOUDFLARED="$BIN/cloudflared"
fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/dfd-run.XXXXXX")"
SERVER_PID=""
TUNNEL_PID=""

stop() {  # stop one process: ask, wait up to 10 seconds, then force
  local pid="$1"
  [ -n "$pid" ] || return 0
  kill "$pid" 2>/dev/null || return 0
  for _ in $(seq 50); do
    kill -0 "$pid" 2>/dev/null || return 0
    sleep 0.2
  done
  kill -9 "$pid" 2>/dev/null || true
}

cleanup() {
  trap - EXIT INT TERM
  echo
  say "Stopping the tunnel and the server"
  stop "$TUNNEL_PID"
  stop "$SERVER_PID"
  wait 2>/dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

say "Starting the model server on port $PORT (the models load in the background)"
# --timeout-graceful-shutdown: a check still running after 5 s is cut off, so the server stops cleanly (and deletes its
# temp folder) before stop() below forces it after 10 s.
(cd "$HERE" && exec "$VENV/bin/uvicorn" app.main:app --host 127.0.0.1 --port "$PORT" --timeout-graceful-shutdown 5) &
SERVER_PID=$!

for _ in $(seq 120); do
  curl -fsS -o /dev/null --max-time 2 "http://127.0.0.1:$PORT/health" 2>/dev/null && break
  kill -0 "$SERVER_PID" 2>/dev/null || fail "The server stopped while starting. See the messages above."
  sleep 0.5
done
curl -fsS -o /dev/null --max-time 2 "http://127.0.0.1:$PORT/health" 2>/dev/null ||
  fail "The server did not answer on port $PORT within 60 seconds."

say "Starting the Cloudflare tunnel"
"$CLOUDFLARED" tunnel --no-autoupdate --url "http://localhost:$PORT" >"$WORK/tunnel.log" 2>&1 &
TUNNEL_PID=$!

ADDRESS=""
for _ in $(seq 120); do
  ADDRESS="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$WORK/tunnel.log" | head -n 1 || true)"
  [ -n "$ADDRESS" ] && break
  kill -0 "$TUNNEL_PID" 2>/dev/null || break
  sleep 0.5
done
if [ -z "$ADDRESS" ]; then
  tail -n 20 "$WORK/tunnel.log" >&2 || true
  fail "The tunnel gave no address. See its messages above."
fi

echo
say "Server address for the web app (it changes every time this script starts):"
echo
echo "    $ADDRESS"
echo
echo "   Check it: $ADDRESS/health"
echo "   Anyone with this address can reach the server. Press Ctrl+C to stop both."
echo

# Keep running until Ctrl+C, or until the server or the tunnel stops by itself.
while kill -0 "$SERVER_PID" 2>/dev/null && kill -0 "$TUNNEL_PID" 2>/dev/null; do
  sleep 1
done
if kill -0 "$SERVER_PID" 2>/dev/null; then
  tail -n 20 "$WORK/tunnel.log" >&2 || true
  fail "The tunnel stopped. See its messages above."
fi
fail "The server stopped. See the messages above."

#!/usr/bin/env bash
# Sets up the model server: Python environment, the two model codebases and their weights.
# Safe to run again. The environment, the code in vendor/ and the weights all stay out of git.
#   bash server/setup.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
# Outside the NTFS drive: PyTorch has thousands of small files and NTFS is slow with them.
VENV="${DFD_VENV:-$HOME/.venvs/dfd-server}"
PY="$VENV/bin/python"

echo "== Python environment: $VENV"
[ -x "$PY" ] || python3 -m venv "$VENV"
"$PY" -m pip install --quiet --upgrade pip
"$PY" -m pip install --quiet torch torchvision --index-url https://download.pytorch.org/whl/cpu
"$PY" -m pip install --quiet -r "$HERE/requirements.txt"

# The commits and revisions we run, kept in app/thresholds.py, so an upstream change cannot alter the server.
pin() {
  local value
  value="$(sed -n "s/^$1 = \"\([0-9a-f]\{40\}\)\".*/\1/p" "$HERE/app/thresholds.py")"
  [ -n "$value" ] || { echo "Error: $1 is missing from app/thresholds.py" >&2; exit 1; }
  printf '%s' "$value"
}

# A repository at exactly one commit: cloned the first time, moved to the pinned commit when it is elsewhere.
checkout_at() {
  local dir="$1" url="$2" commit="$3"
  if [ ! -d "$dir/.git" ]; then
    git init --quiet "$dir"
    git -C "$dir" remote add origin "$url"
  fi
  if [ "$(git -C "$dir" rev-parse HEAD 2>/dev/null || true)" != "$commit" ]; then
    git -C "$dir" fetch --quiet --depth 1 origin "$commit"
    git -C "$dir" checkout --quiet --detach "$commit"
  fi
  echo "$dir at $(git -C "$dir" rev-parse --short HEAD)"
}

VOICE_CODE="$(pin VOICE_CODE_COMMIT)"
FACE_CODE="$(pin FACE_CODE_COMMIT)"
VOICE_WEIGHTS="$(pin VOICE_WEIGHTS_REVISION)"
FACE_WEIGHTS="$(pin FACE_WEIGHTS_REVISION)"

echo "== Model code"
mkdir -p "$HERE/vendor"
checkout_at "$HERE/vendor/voice" https://github.com/thehimanshhu/Group-3-DS-and-AI-Lab-Project "$VOICE_CODE"
checkout_at "$HERE/vendor/gend" https://github.com/yermandy/GenD "$FACE_CODE"

echo "== Model weights (about 2.5 GB, into the Hugging Face cache)"
# Only the voice run we use (F-01): the repository holds several runs of 1.3 GB each.
"$PY" -I -c '
import sys
from huggingface_hub import snapshot_download
voice, face = sys.argv[1:3]
print(snapshot_download("TarikaHedaoo/indic-deepfake-voice-detection", revision=voice, allow_patterns=["F-01/*"]))
print(snapshot_download("yermandy/GenD_CLIP_L_14", revision=face))
' "$VOICE_WEIGHTS" "$FACE_WEIGHTS"
echo "== Face landmarks model (MediaPipe, Apache 2.0)"
[ -f "$HERE/vendor/face_landmarker.task" ] || curl -fsSL -o "$HERE/vendor/face_landmarker.task" \
  https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
"$PY" -m pip install --quiet -r "$HERE/requirements-dev.txt"
echo "== Done"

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

echo "== Model code"
mkdir -p "$HERE/vendor"
[ -d "$HERE/vendor/voice/.git" ] || git clone --depth 1 https://github.com/thehimanshhu/Group-3-DS-and-AI-Lab-Project "$HERE/vendor/voice"
[ -d "$HERE/vendor/gend/.git" ] || git clone --depth 1 https://github.com/yermandy/GenD "$HERE/vendor/gend"

echo "== Model weights (about 2.5 GB, into the Hugging Face cache)"
# Only the voice run we use (F-01): the repository holds several runs of 1.3 GB each.
"$PY" -I -c '
from huggingface_hub import snapshot_download
print(snapshot_download("TarikaHedaoo/indic-deepfake-voice-detection", allow_patterns=["F-01/*"]))
print(snapshot_download("yermandy/GenD_CLIP_L_14"))
'
echo "== Face landmarks model (MediaPipe, Apache 2.0)"
[ -f "$HERE/vendor/face_landmarker.task" ] || curl -fsSL -o "$HERE/vendor/face_landmarker.task" \
  https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
"$PY" -m pip install --quiet -r "$HERE/requirements-dev.txt"
echo "== Done"

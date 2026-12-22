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
"$PY" -I -c '
from huggingface_hub import snapshot_download
for repo in ("TarikaHedaoo/indic-deepfake-voice-detection", "yermandy/GenD_CLIP_L_14"):
    print(repo, "->", snapshot_download(repo))
'
echo "== Done"

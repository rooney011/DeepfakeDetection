#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VENDOR_DIR="$SCRIPT_DIR/vendor"
mkdir -p "$VENDOR_DIR"

if [ ! -d "$VENDOR_DIR/voice" ]; then
  git clone --depth 1 https://github.com/thehimanshhu/Group-3-DS-and-AI-Lab-Project.git "$VENDOR_DIR/voice"
  rm -rf "$VENDOR_DIR/voice/.git"
fi

if [ ! -d "$VENDOR_DIR/gend" ]; then
  git clone --depth 1 https://github.com/yermandy/GenD.git "$VENDOR_DIR/gend"
  rm -rf "$VENDOR_DIR/gend/.git"
fi

echo "Vendor repos ready in $VENDOR_DIR"

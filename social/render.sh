#!/usr/bin/env bash
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd)
renderer="${FORKIT_MEDIA_DIR:-$repo/../ForkIt Media}/organic/tiktok/render.sh"
if [[ ! -f "$renderer" ]]; then
  echo "The TikTok renderer is in ForkIt Media/organic/tiktok. Set FORKIT_MEDIA_DIR to the library location." >&2
  exit 1
fi
exec bash "$renderer" "$@"

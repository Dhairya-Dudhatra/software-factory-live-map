#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# The development worktree can publish through the primary local directory.
if [ ! -f "$ROOT_DIR/.env.local" ] && [ -f /workspace/live-bot-map/.env.local ]; then
  ROOT_DIR=/workspace/live-bot-map
fi
if [ -f "$ROOT_DIR/.env.local" ]; then
  set -a
  source "$ROOT_DIR/.env.local"
  set +a
fi
for key in BOT_MAP_BLOB_TOKEN BOT_MAP_BLOB_PUT_URL BOT_MAP_OWNER_BLOB_PUT_URL; do
  if [ -z "${!key:-}" ]; then
    echo "[publish] ERROR: $key is not configured." >&2
    exit 1
  fi
done
export BOT_MAP_FORCE_PUBLISH=1
exec "$ROOT_DIR/refresh.sh"

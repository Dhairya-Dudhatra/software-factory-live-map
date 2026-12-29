#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
URL="${1:-https://ddudhatr-live-bot-map.vercel.app}"
VERSION="${2:-live}"

echo "[postdeploy] Verifying live deployment at $URL (version=$VERSION)..."
node "$ROOT_DIR/scripts/verify_scene.mjs" --url "$URL" --version "$VERSION"
node "$ROOT_DIR/scripts/verify_board_privacy.mjs" --url "$URL"

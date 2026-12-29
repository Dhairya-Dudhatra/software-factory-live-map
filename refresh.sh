#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ -f "$ROOT_DIR/.env.local" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env.local"
  set +a
fi

export BOT_MAP_TZ="${BOT_MAP_TZ:-America/Los_Angeles}"
export BOT_MAP_TZ_ABBR="${BOT_MAP_TZ_ABBR:-PT}"

python3 "$ROOT_DIR/scripts/generate.py"

# Atomic local fallback copy for static hosting
TMP_PUB="$ROOT_DIR/public/.status.json.tmp"
cp "$ROOT_DIR/state/status.json" "$TMP_PUB"
mv "$TMP_PUB" "$ROOT_DIR/public/status.json"

if [ -z "${BOT_MAP_BLOB_TOKEN:-}" ] || [ -z "${BOT_MAP_BLOB_PUT_URL:-}" ]; then
  echo "[refresh] Local status.json updated (no BOT_MAP_BLOB_TOKEN / BOT_MAP_BLOB_PUT_URL configured)."
  exit 0
fi

OWNER_UPLOAD_STATUS=0
if [ -n "${BOT_MAP_OWNER_BLOB_PUT_URL:-}" ]; then
  python3 "$ROOT_DIR/scripts/publish_owner.py" || OWNER_UPLOAD_STATUS=$?
  if [ -f /workspace/context-graph/factory-board.json ]; then
    python3 "$ROOT_DIR/scripts/publish_owner_board.py" || OWNER_UPLOAD_STATUS=$?
  fi
fi

SHOULD_UPLOAD="$(python3 - "$ROOT_DIR/state/status.json" "$ROOT_DIR/state/.last_publish.json" "${BOT_MAP_FORCE_PUBLISH:-0}" <<'PY'
import hashlib, json, sys, time
from pathlib import Path

status_path = Path(sys.argv[1])
meta_path = Path(sys.argv[2])
force = sys.argv[3] == "1"

data = json.loads(status_path.read_text(encoding="utf-8"))
semantic = {k: v for k, v in data.items() if k not in ("generated_at", "generated_at_ms")}
digest = hashlib.sha256(json.dumps(semantic, sort_keys=True).encode("utf-8")).hexdigest()
now = time.time()

if not force and meta_path.exists():
    try:
        prev = json.loads(meta_path.read_text(encoding="utf-8"))
        if prev.get("digest") == digest and (now - float(prev.get("uploaded_at", 0))) < 600:
            print("SKIP")
            raise SystemExit(0)
    except Exception:
        pass

print(f"UPLOAD:{digest}")
PY
)"

if [ "$SHOULD_UPLOAD" = "SKIP" ]; then
  echo "[refresh] Payload unchanged and last publish < 10 min ago; skipping Blob upload."
  exit "$OWNER_UPLOAD_STATUS"
fi

DIGEST="${SHOULD_UPLOAD#UPLOAD:}"
echo "[refresh] Uploading status.json to Vercel Blob..."
HTTP_CODE="$(curl -sS -o "$ROOT_DIR/state/.blob_response.json" -w "%{http_code}" -X PUT \
  "$BOT_MAP_BLOB_PUT_URL" \
  -H "Authorization: Bearer $BOT_MAP_BLOB_TOKEN" \
  -H "x-api-version: 7" \
  -H "x-content-type: application/json" \
  -H "x-cache-control-max-age: 30" \
  -H "x-add-random-suffix: 0" \
  --data-binary "@$ROOT_DIR/state/status.json")"

if [ "$HTTP_CODE" -lt 200 ] || [ "$HTTP_CODE" -ge 300 ]; then
  echo "[refresh] ERROR: Blob upload failed with HTTP $HTTP_CODE" >&2
  cat "$ROOT_DIR/state/.blob_response.json" >&2
  exit 1
fi

python3 - "$ROOT_DIR/state/.last_publish.json" "$DIGEST" <<'PY'
import json, sys, time
from pathlib import Path
Path(sys.argv[1]).write_text(json.dumps({"digest": sys.argv[2], "uploaded_at": time.time()}, indent=2) + "\n", encoding="utf-8")
PY

echo "[refresh] Blob upload succeeded (HTTP $HTTP_CODE)."
exit "$OWNER_UPLOAD_STATUS"

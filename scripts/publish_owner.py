#!/usr/bin/env python3
"""Upload the owner-only feed to its separate Blob object."""
import hashlib
import json
import os
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
import base64
import hmac

root = Path(__file__).resolve().parent.parent
url = os.environ.get("BOT_MAP_OWNER_BLOB_PUT_URL", "")
if not url:
    raise SystemExit(0)
token = os.environ.get("BOT_MAP_BLOB_TOKEN", "")
public_url = os.environ.get("BOT_MAP_BLOB_PUT_URL", "")
if not token:
    raise SystemExit("[refresh] ERROR: BOT_MAP_BLOB_TOKEN is not configured.")
own, pub = urlsplit(url), urlsplit(public_url)
if own.scheme != "https" or own.netloc != pub.netloc or not own.path.startswith("/owner-") or own.path == pub.path:
    raise SystemExit("[refresh] ERROR: Owner Blob destination must be separate from the public feed.")

payload = (root / "state/status-owner.json").read_bytes()
data = json.loads(payload)
semantic = {k: v for k, v in data.items() if k not in ("generated_at", "generated_at_ms")}
secret = os.environ.get("OWNER_SESSION_SECRET", "")
secret_id = hashlib.sha256(secret.encode()).hexdigest() if secret else ""
digest = hashlib.sha256(json.dumps([url, semantic, secret_id], sort_keys=True).encode()).hexdigest()
meta = root / "state/.last_owner_publish.json"
now = time.time()
if os.environ.get("BOT_MAP_FORCE_PUBLISH", "0") != "1" and meta.exists():
    try:
        prev = json.loads(meta.read_text())
        if prev.get("digest") == digest and now - float(prev.get("uploaded_at", 0)) < 600:
            print("[refresh] Owner feed unchanged; skipping Blob upload.")
            raise SystemExit(0)
    except (ValueError, TypeError, OSError):
        pass

def upload(target, content):
    req = urllib.request.Request(target, data=content, method="PUT", headers={
        "Authorization": "Bearer " + token,
        "x-api-version": "7",
        "x-content-type": "application/json",
        "x-cache-control-max-age": "30",
        "x-add-random-suffix": "0",
        "x-allow-overwrite": "1",
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            code = res.status
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"[refresh] ERROR: Owner Blob upload failed with HTTP {exc.code}")
    except (urllib.error.URLError, TimeoutError, OSError):
        raise SystemExit("[refresh] ERROR: Owner Blob upload failed.")
    if not 200 <= code < 300:
        raise SystemExit(f"[refresh] ERROR: Owner Blob upload failed with HTTP {code}")
    return code

code = upload(url, payload)

if secret:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    def mac(message):
        return hmac.new(secret.encode(), message.encode(), hashlib.sha256).digest()

    key = mac("lbm-owner-feed-encryption-v1")
    iv = os.urandom(12)
    encrypted = AESGCM(key).encrypt(iv, payload, None)
    enc = lambda value: base64.b64encode(value).decode("ascii")
    envelope = {"v": 1, "iv": enc(iv), "tag": enc(encrypted[-16:]), "data": enc(encrypted[:-16])}
    name = mac("lbm-owner-feed-fallback-v1:" + own.path).hex()
    fallback = urlunsplit((own.scheme, own.netloc, "/owner-" + name + ".json", own.query, ""))
    upload(fallback, json.dumps(envelope).encode())
    print("[refresh] Encrypted owner fallback Blob upload succeeded.")

fd, tmp = tempfile.mkstemp(prefix=".publish-", dir=str(meta.parent))
with os.fdopen(fd, "w", encoding="utf-8") as f:
    json.dump({"digest": digest, "uploaded_at": now}, f, indent=2)
    f.write("\n")
os.replace(tmp, meta)
print(f"[refresh] Owner Blob upload succeeded (HTTP {code}).")

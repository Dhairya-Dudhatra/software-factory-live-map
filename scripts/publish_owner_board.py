#!/usr/bin/env python3
"""Encrypt and upload the owner-only Kanban ticket board to Vercel Blob, and
upload the separate link-free public board served by GET /api/board.

Reads /workspace/context-graph/factory-board.json (read-only), resolves private
ticket hyperlinks from local state or BOT_MAP_LINEAR_BASE_URL, encrypts the
payload with AES-256-GCM using OWNER_SESSION_SECRET, and uploads it to the
owner-only Blob path served exclusively via /api/owner?board=1.
"""
import argparse
import base64
import hashlib
import hmac
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parent.parent
PRIMARY_ROOT = Path("/workspace/live-bot-map")
SHORT_URL_ONLY_TICKETS = frozenset({"AIOS-3922"})
TICKET_ID_RE = re.compile(r"^[A-Z]+-[0-9]+$")


def load_env_local():
    for candidate in (ROOT / ".env.local", PRIMARY_ROOT / ".env.local"):
        if not candidate.is_file():
            continue
        for raw in candidate.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
        break


def load_ticket_url_cache():
    for candidate in (
        ROOT / "state/board-ticket-urls.json",
        PRIMARY_ROOT / "state/board-ticket-urls.json",
    ):
        if candidate.is_file():
            try:
                data = json.loads(candidate.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    return data
            except (ValueError, OSError):
                pass
    return {}


def normalize_ticket_url(ticket_id, raw_url, linear_base):
    url = raw_url if isinstance(raw_url, str) and raw_url.startswith("https://linear.app/") else None
    if not url and linear_base and TICKET_ID_RE.fullmatch(ticket_id):
        url = f"{linear_base.rstrip('/')}/{ticket_id}"
    if not url:
        return None
    parts = urlsplit(url)
    segs = [s for s in parts.path.split("/") if s]
    if len(segs) < 3 or segs[1] != "issue":
        return None
    if ticket_id in SHORT_URL_ONLY_TICKETS:
        short_path = "/" + "/".join(segs[:3])
        return urlunsplit((parts.scheme, parts.netloc, short_path, "", ""))
    return urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))


def sanitize_verification(v):
    if not isinstance(v, dict):
        return None
    return {
        "step": v.get("step"),
        "result": v.get("result"),
        "post_merge_ok": v.get("post_merge_ok"),
        "notes": v.get("notes"),
        "ts": v.get("ts"),
    }


def build_payload(raw_board, url_cache, linear_base):
    tickets = []
    for row in raw_board.get("tickets", []):
        if not isinstance(row, dict):
            continue
        stage = str(row.get("stage") or "")
        if row.get("on_board") is False or stage in ("verified", "closed"):
            continue
        ticket_id = str(row.get("ticket") or "").strip()
        if not ticket_id:
            continue
        raw_ticket_url = row.get("ticket_url") or url_cache.get(ticket_id)
        ticket_url = normalize_ticket_url(ticket_id, raw_ticket_url, linear_base)
        agent_ids = [str(x) for x in (row.get("agent_ids") or []) if isinstance(x, str)]
        agent_urls = [
            str(x) for x in (row.get("agent_urls") or [])
            if isinstance(x, str) and x.startswith("https://cursor.com/agents/bc-")
        ]
        if not agent_urls and agent_ids:
            agent_urls = [f"https://cursor.com/agents/{aid}" for aid in agent_ids if aid.startswith("bc-")]
        tickets.append({
            "ticket": ticket_id,
            "title": str(row.get("title") or "").strip(),
            "ticket_url": ticket_url,
            "pr": row.get("pr"),
            "pr_url": row.get("pr_url"),
            "stage": stage,
            "verification": sanitize_verification(row.get("verification")),
            "updated": row.get("updated"),
            "merged_at": row.get("merged_at"),
            "on_board": True,
            "owner_role": row.get("owner_role") or "engineering_lead",
            "agent_ids": agent_ids,
            "agent_urls": agent_urls,
            "agent_status": row.get("agent_status"),
        })
    return {
        "schema_version": 1,
        "generated_at": raw_board.get("generated_at"),
        "stages": raw_board.get("stages") or [],
        "tickets": tickets,
    }


PUBLIC_TITLE_OVERRIDES = {"AIOS-3922": "Security fix"}
PUBLIC_ROLES = frozenset({"builder", "checker", "pr_reviewer", "chief_of_staff", "engineering_lead", "dhairya"})
PUBLIC_STAGES = frozenset({"queued", "building", "in_review", "checking", "cos_check", "fixing", "awaiting_merge",
                           "merged", "deployed", "needs_follow_up"})
PUBLIC_STEPS = frozenset({"deployed", "metric_check", "follow_up"})
PUBLIC_RESULTS = frozenset({"live", "not_live", "pass", "fail", "pending"})
ISO_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T[0-9:.]+(?:Z|[+-]\d{2}:?\d{2})?$")


def _public_text(value):
    text = str(value or "").strip()
    # Defense in depth: drop anything that looks like a link, PR ref, agent id or org slug.
    text = re.sub(r"\b(?:https?://|www\.)\S+", "", text, flags=re.I)
    text = re.sub(r"\b[a-z0-9.-]+\.(?:com|app|dev|io|net|org)\b\S*", "", text, flags=re.I)
    text = re.sub(r"#\d{3,}\b", "", text)
    text = re.sub(r"\bbc-[a-z0-9-]+", "", text, flags=re.I)
    text = re.sub(r"\b(?:" + "stack" + "gen|appcd" + "-dev|infra" + "ops|devopsnow" + "-deployments)" + r"\S*", "", text, flags=re.I)
    return re.sub(r"\s{2,}", " ", text).strip()


def build_public_payload(raw_board):
    """Link-free public board: only ticket, title, owner_role, stage, updated, verification{step,result}."""
    tickets = []
    for row in raw_board.get("tickets", []):
        if not isinstance(row, dict):
            continue
        stage = str(row.get("stage") or "")
        if row.get("on_board") is False or stage in ("verified", "closed"):
            continue
        ticket_id = str(row.get("ticket") or "").strip()
        if not TICKET_ID_RE.fullmatch(ticket_id):
            continue
        title = PUBLIC_TITLE_OVERRIDES.get(ticket_id) or _public_text(row.get("title"))
        role = row.get("owner_role") if row.get("owner_role") in PUBLIC_ROLES else "engineering_lead"
        updated = row.get("updated") if isinstance(row.get("updated"), str) and ISO_RE.fullmatch(row.get("updated")) else None
        v = row.get("verification")
        verification = None
        if isinstance(v, dict):
            step = v.get("step") if v.get("step") in PUBLIC_STEPS else None
            result = v.get("result") if v.get("result") in PUBLIC_RESULTS else None
            if step or result:
                verification = {"step": step, "result": result}
        tickets.append({
            "ticket": ticket_id,
            "title": title,
            "owner_role": role,
            "stage": stage if stage in PUBLIC_STAGES else "queued",
            "updated": updated,
            "verification": verification,
        })
    generated = raw_board.get("generated_at")
    if not (isinstance(generated, str) and ISO_RE.fullmatch(generated)):
        generated = None
    return {"schema_version": 1, "generated_at": generated, "tickets": tickets}


def public_board_name(secret, owner_path):
    return hmac.new(secret.encode(), ("lbm-public-board-v1:" + owner_path).encode(), hashlib.sha256).hexdigest()


def upload(target, token, content):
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
        raise SystemExit(f"[board] ERROR: Owner board Blob upload failed with HTTP {exc.code}")
    except (urllib.error.URLError, TimeoutError, OSError):
        raise SystemExit("[board] ERROR: Owner board Blob upload failed.")
    if not 200 <= code < 300:
        raise SystemExit(f"[board] ERROR: Owner board Blob upload failed with HTTP {code}")
    return code


def main():
    parser = argparse.ArgumentParser(description="Upload owner-only ticket board to Vercel Blob.")
    parser.add_argument("--refresh", action="store_true", help="Run /workspace/context-graph/board.py first.")
    parser.add_argument("--force", action="store_true", help="Force upload even if unchanged.")
    args = parser.parse_args()

    load_env_local()

    if args.refresh or os.environ.get("BOT_MAP_REFRESH_BOARD") == "1":
        board_script = Path("/workspace/context-graph/board.py")
        if board_script.is_file():
            subprocess.run([sys.executable, str(board_script)], check=True)

    board_path = Path(os.environ.get("BOT_MAP_FACTORY_BOARD_JSON", "/workspace/context-graph/factory-board.json"))
    if not board_path.is_file():
        raise SystemExit(f"[board] ERROR: Board source file not found: {board_path}")

    owner_url = os.environ.get("BOT_MAP_OWNER_BLOB_PUT_URL", "")
    public_url = os.environ.get("BOT_MAP_BLOB_PUT_URL", "")
    token = os.environ.get("BOT_MAP_BLOB_TOKEN", "")
    secret = os.environ.get("OWNER_SESSION_SECRET", "")
    linear_base = os.environ.get("BOT_MAP_LINEAR_BASE_URL", "")

    if not owner_url or not token or not secret:
        raise SystemExit("[board] ERROR: BOT_MAP_OWNER_BLOB_PUT_URL, BOT_MAP_BLOB_TOKEN, and OWNER_SESSION_SECRET are required.")

    own, pub = urlsplit(owner_url), urlsplit(public_url)
    if own.scheme != "https" or (public_url and (own.netloc != pub.netloc or own.path == pub.path)) or not own.path.startswith("/owner-"):
        raise SystemExit("[board] ERROR: Owner Blob destination must be separate from the public feed.")

    raw_board = json.loads(board_path.read_text(encoding="utf-8"))
    url_cache = load_ticket_url_cache()
    board_obj = build_payload(raw_board, url_cache, linear_base)
    plaintext = json.dumps(board_obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8")

    semantic = {k: v for k, v in board_obj.items() if k != "generated_at"}
    secret_id = hashlib.sha256(secret.encode()).hexdigest()
    digest = hashlib.sha256(json.dumps([owner_url, semantic, secret_id], sort_keys=True).encode()).hexdigest()

    state_dir = PRIMARY_ROOT / "state" if (PRIMARY_ROOT / "state").is_dir() else ROOT / "state"
    state_dir.mkdir(parents=True, exist_ok=True)
    meta = state_dir / ".last_owner_board_publish.json"
    now = time.time()
    force = args.force or os.environ.get("BOT_MAP_FORCE_PUBLISH", "0") == "1"
    if not force and meta.exists():
        try:
            prev = json.loads(meta.read_text(encoding="utf-8"))
            if prev.get("digest") == digest and now - float(prev.get("uploaded_at", 0)) < 600:
                print(f"[board] Owner board unchanged ({len(board_obj['tickets'])} tickets); skipping Blob upload.")
                publish_public_board(raw_board, own, token, secret, state_dir, force)
                return
        except (ValueError, TypeError, OSError):
            pass

    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    def mac(message):
        return hmac.new(secret.encode(), message.encode(), hashlib.sha256).digest()

    key = mac("lbm-owner-feed-encryption-v1")
    iv = os.urandom(12)
    encrypted = AESGCM(key).encrypt(iv, plaintext, None)
    enc = lambda value: base64.b64encode(value).decode("ascii")
    envelope = {"v": 1, "iv": enc(iv), "tag": enc(encrypted[-16:]), "data": enc(encrypted[:-16])}
    name = mac("lbm-owner-board-v1:" + own.path).hex()
    target = urlunsplit((own.scheme, own.netloc, "/owner-board-" + name + ".json", own.query, ""))

    code = upload(target, token, json.dumps(envelope).encode("utf-8"))

    fd, tmp = tempfile.mkstemp(prefix=".board-publish-", dir=str(state_dir))
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump({"digest": digest, "uploaded_at": now, "ticket_count": len(board_obj["tickets"])}, f, indent=2)
        f.write("\n")
    os.replace(tmp, meta)
    print(f"[board] Encrypted owner board upload succeeded (HTTP {code}, {len(board_obj['tickets'])} on-board tickets).")
    publish_public_board(raw_board, own, token, secret, state_dir, force)



def publish_public_board(raw_board, own, token, secret, state_dir, force):
    """Upload the link-free public board JSON (plain, served only through GET /api/board)."""
    public_obj = build_public_payload(raw_board)
    body = json.dumps(public_obj, separators=(",", ":"), ensure_ascii=False)
    for bad in ("http", "linear.app", "cursor.com", "github.com", "bc-", "pr_url", "agent_url", "ticket_url"):
        if bad in body.lower():
            raise SystemExit(f"[board] ERROR: public board payload contains forbidden text {bad!r}; not uploading.")
    if re.search(r"#\d{3,}", body):
        raise SystemExit("[board] ERROR: public board payload contains a PR reference; not uploading.")
    digest = hashlib.sha256(body.encode("utf-8")).hexdigest()
    meta = state_dir / ".last_public_board_publish.json"
    now = time.time()
    if not force and meta.exists():
        try:
            prev = json.loads(meta.read_text(encoding="utf-8"))
            if prev.get("digest") == digest and now - float(prev.get("uploaded_at", 0)) < 600:
                print(f"[board] Public board unchanged ({len(public_obj['tickets'])} tickets); skipping Blob upload.")
                return
        except (ValueError, TypeError, OSError):
            pass
    target = urlunsplit((own.scheme, own.netloc, "/public-board-" + public_board_name(secret, own.path) + ".json", own.query, ""))
    code = upload(target, token, body.encode("utf-8"))
    fd, tmp = tempfile.mkstemp(prefix=".public-board-publish-", dir=str(state_dir))
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump({"digest": digest, "uploaded_at": now, "ticket_count": len(public_obj["tickets"])}, f, indent=2)
        f.write("\n")
    os.replace(tmp, meta)
    print(f"[board] Public link-free board upload succeeded (HTTP {code}, {len(public_obj['tickets'])} on-board tickets).")


if __name__ == "__main__":
    main()

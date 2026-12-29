#!/usr/bin/env python3
"""Read-only feed generator for Software Factory Floor Live Bot Map.

Reads ONLY allowlisted core bot metadata, routines, and activity; derives sanitized work facts
using O_NOATIME (falling back to O_RDONLY), merges ONLY active/PR-open/errored cloud agents
(filtering out finished cloud agents), validates with feed_schema.validate_feed_schema,
and atomically writes state/status.json.
"""

from __future__ import annotations

from functools import lru_cache

import errno
from contextlib import contextmanager
import json
import os
import re
import sqlite3
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from feed_schema import strip_public_links, validate_feed_schema
from owner_links import build_owner_feed
from operations import clean_text, enrich_feed, load_messages  # noqa: E402

O_NOATIME = getattr(os, "O_NOATIME", 0)


def read_bytes_noatime(path: Path) -> bytes:
    flags = os.O_RDONLY | O_NOATIME
    try:
        fd = os.open(str(path), flags)
    except OSError as exc:
        if exc.errno in (errno.EPERM, errno.EACCES, errno.EINVAL):
            fd = os.open(str(path), os.O_RDONLY)
        else:
            raise
    try:
        chunks: list[bytes] = []
        while True:
            buf = os.read(fd, 65536)
            if not buf:
                break
            chunks.append(buf)
        return b"".join(chunks)
    finally:
        os.close(fd)


def copy_file_noatime(src: Path, dst: Path) -> None:
    data = read_bytes_noatime(src)
    with open(dst, "wb") as f:
        f.write(data)


def read_json_noatime(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default
    return json.loads(read_bytes_noatime(path).decode("utf-8"))


@lru_cache(maxsize=2048)
def format_pt(ms: int | None, tz: ZoneInfo, abbr: str) -> str:
    if not ms:
        return "No recent activity"
    dt = datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).astimezone(tz)
    return f"{dt.strftime('%b %d, %I:%M %p').lstrip('0').replace(' 0', ' ')} {abbr}"


def format_short_time_pt(ms: int | None, tz: ZoneInfo, abbr: str) -> str:
    if not ms:
        return f"-- {abbr}"
    dt = datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).astimezone(tz)
    return f"{dt.strftime('%I:%M %p').lstrip('0')} {abbr}"


def sanitize_title(raw: str, max_len: int = 42) -> str:
    s = clean_text(raw, max_len=100000)
    s = re.sub(r"https?://\S+|ftp://\S+|file://\S+|mailto:\S+", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\bwww\.\S+", "", s, flags=re.IGNORECASE)
    s = re.sub(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", "", s)
    s = re.sub(r"(?:^|[\s(\[])/(?:Users|home|workspace|etc|var|tmp|opt|root)/\S*", " ", s)
    s = re.sub(r"[A-Za-z]:\\\S+", "", s)
    s = re.sub(r"\?[a-zA-Z0-9_]+=\S*", "", s)
    s = re.sub(r"\b(?:ghp_|gho_|ghu_|ghs_|sk-|xoxb-|xoxp-|xapp-|vercel_|AKIA)[A-Za-z0-9_-]*", "", s)
    s = re.sub(r"\bBearer\s+[A-Za-z0-9._-]+", "", s)
    s = re.sub(r"\b[A-Fa-f0-9]{32,}\b", "", s)
    s = re.sub(r"\b(?:password|passwd|private_key|api_key|access_token|secret_key|client_secret)\b", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\s+", " ", s).strip(" -:;,.")
    if not s:
        return "Cloud agent task"
    if len(s) > max_len:
        s = s[: max_len - 1].rstrip(" -:(,.") + "…"
    return s


@contextmanager
def search_db_snapshot(db_path: Path):
    if not db_path.exists():
        yield None
        return
    with tempfile.TemporaryDirectory(prefix="botmap-db-") as td:
        dst_db = Path(td) / db_path.name
        copy_file_noatime(db_path, dst_db)
        for suffix in ("-wal", "-shm"):
            sidecar = Path(str(db_path) + suffix)
            if sidecar.exists():
                try:
                    copy_file_noatime(sidecar, Path(str(dst_db) + suffix))
                except OSError:
                    pass
        con = sqlite3.connect(f"file:{dst_db}?mode=ro", uri=True)
        try:
            yield con
        finally:
            con.close()


def activity_from_connection(con: sqlite3.Connection | None, allowed_prefixes: set[str], now_ms: int) -> dict[str, dict[str, Any]]:
    stats: dict[str, dict[str, Any]] = {}
    if con is None:
        return stats
    cutoff_24h = now_ms - 24 * 3600 * 1000
    cur = con.execute("SELECT agent_id, timestamp_ms FROM messages")
    for agent_id, ts_ms in cur:
        if not isinstance(agent_id, str) or not isinstance(ts_ms, int):
            continue
        prefix = agent_id[:8].lower()
        if prefix not in allowed_prefixes:
            continue
        rec = stats.setdefault(
            prefix,
            {
                "last_active_ms": 0,
                "messages_24h": 0,
                "activity_24h": [0] * 24,
            },
        )
        if ts_ms > rec["last_active_ms"]:
            rec["last_active_ms"] = ts_ms
        if cutoff_24h <= ts_ms <= now_ms + 60_000:
            rec["messages_24h"] += 1
            age_hours = max(0, min(23, int((now_ms - ts_ms) // 3_600_000)))
            bucket_idx = 23 - age_hours
            rec["activity_24h"][bucket_idx] += 1
    return stats


_owner_inputs: tuple | None = None


def build_feed() -> dict[str, Any]:
    global _owner_inputs
    tz_name = os.environ.get("BOT_MAP_TZ", "America/Los_Angeles")
    tz_abbr = os.environ.get("BOT_MAP_TZ_ABBR", "PT")
    tz = ZoneInfo(tz_name)

    agents_dir = Path(os.environ.get("BOT_MAP_AGENTS_DIR", "/home/box/agent-data/agents"))
    search_db = Path(os.environ.get("BOT_MAP_SEARCH_DB", "/home/box/agent-data/search-index.db"))
    cloud_path = Path(os.environ.get("BOT_MAP_CLOUD_AGENTS_JSON", str(ROOT_DIR / "state/cloud_agents_snapshot.json")))
    allowed_path = Path(os.environ.get("BOT_MAP_ALLOWED_BOTS", str(ROOT_DIR / "allowed_bots.json")))
    clusters_path = Path(os.environ.get("BOT_MAP_CLUSTERS", str(ROOT_DIR / "clusters.json")))
    projects_path = Path(os.environ.get("BOT_MAP_PROJECTS", str(ROOT_DIR / "projects.json")))
    published_projects_path = Path(os.environ.get("BOT_MAP_PUBLISHED_PROJECTS", str(ROOT_DIR / "published_projects.json")))

    allowed_list: list[str] = [str(x).lower()[:8] for x in (read_json_noatime(allowed_path, []) or [])]
    allowed_set = set(allowed_list)
    clusters_cfg = read_json_noatime(clusters_path, {"rooms": [], "bot_roles": {}})
    bot_roles = clusters_cfg.get("bot_roles", {})

    now_ms = int(time.time() * 1000)
    now_pt = datetime.fromtimestamp(now_ms / 1000.0, tz=timezone.utc).astimezone(tz)

    with search_db_snapshot(search_db) as con:
        activity_by_prefix = activity_from_connection(con, allowed_set, now_ms)
        work_messages = load_messages(search_db, allowed_set, copy_file_noatime, connection=con, snapshot=True)

    discovered_profiles: dict[str, dict[str, Any]] = {}
    if agents_dir.exists():
        for entry in sorted(agents_dir.iterdir()):
            if not entry.is_dir():
                continue
            prefix = entry.name[:8].lower()
            if prefix not in allowed_set:
                continue
            prof = read_json_noatime(entry / "profile.json", {}) or {}
            routines_dir = entry / "routines"
            routine_files = 0
            if routines_dir.is_dir():
                routine_files = sum(1 for p in routines_dir.iterdir() if p.is_file())
            discovered_profiles[prefix] = {
                "name": str(prof.get("name") or "").strip(),
                "avatar_color": str(prof.get("avatarColor") or "").strip(),
                "routine_files": routine_files,
            }

    bots: list[dict[str, Any]] = []
    for prefix in allowed_list:
        role_meta = bot_roles.get(prefix, {})
        disc = discovered_profiles.get(prefix, {})
        act = activity_by_prefix.get(prefix, {"last_active_ms": 0, "messages_24h": 0, "activity_24h": [0] * 24})
        last_ms = act["last_active_ms"] or None

        if last_ms and (now_ms - last_ms) <= 15 * 60 * 1000:
            status = "active"
            doing_now = role_meta.get("active_label", "Coordinating")
        elif last_ms and (now_ms - last_ms) <= 2 * 3600 * 1000:
            status = "recent"
            doing_now = role_meta.get("recent_label", "Monitoring")
        else:
            status = "idle"
            doing_now = role_meta.get("idle_label", "Standby")

        name = sanitize_title(disc.get("name") or role_meta.get("display_name") or f"Bot {prefix}", 48)
        default_colors = {"ops": "violet", "lead": "sky", "review": "emerald"}
        room = role_meta.get("room", "lead")
        avatar_color = disc.get("avatar_color") or default_colors.get(room, "sky")
        if avatar_color not in {"violet", "sky", "emerald", "red", "amber", "cyan", "rose"}:
            avatar_color = default_colors.get(room, "sky")

        bots.append(
            {
                "id": prefix,
                "name": name,
                "role": sanitize_title(role_meta.get("role", "Core Agent"), 64),
                "room": room,
                "status": status,
                "doing_now": doing_now,
                "summary": sanitize_title(role_meta.get("summary", "Core Software Factory operations agent."), 140),
                "last_active_ms": last_ms,
                "last_active_pt": format_pt(last_ms, tz, tz_abbr),
                "messages_24h": int(act["messages_24h"]),
                "activity_24h": [int(x) for x in act["activity_24h"]],
                "routine_count": int(disc.get("routine_files") or role_meta.get("routine_count", 0)),
                "avatar_color": avatar_color,
            }
        )

    # Load and filter cloud agents: ONLY running, pr_open, or error (hide finished!)
    cloud_raw = read_json_noatime(cloud_path, {"agents": []}) or {"agents": []}
    captured_at_raw = cloud_raw.get("captured_at")
    captured_pt = format_pt(now_ms, tz, tz_abbr)
    if isinstance(captured_at_raw, str):
        try:
            cdt = datetime.fromisoformat(captured_at_raw).astimezone(tz)
            captured_pt = f"{cdt.strftime('%b %d, %I:%M %p').lstrip('0').replace(' 0', ' ')} {tz_abbr}"
        except ValueError:
            pass

    operations_path = Path(os.environ.get(
        "BOT_MAP_OPERATIONS_JSON", str(cloud_path.parent / "operations_fallback.json")
    ))
    operations_fallback = read_json_noatime(operations_path, {}) or {}
    cloud_agents: list[dict[str, Any]] = []
    seen_ca: set[str] = set()
    for item in cloud_raw.get("agents", []):
        if not isinstance(item, dict):
            continue
        cid = str(item.get("id") or "").strip().lower()
        if not re.fullmatch(r"bc-[a-f0-9]{6,12}", cid) or cid in seen_ca:
            continue
        seen_ca.add(cid)

        raw_status = str(item.get("status") or "finished").strip().lower()
        pr_status = item.get("pr_status")
        if pr_status is not None:
            pr_status = str(pr_status).strip().lower()
            if pr_status not in {"open", "merged", "closed"}:
                pr_status = None

        if raw_status in {"running", "creating", "queued", "active"}:
            norm_status = "running"
            doing_now = "Coding"
            norm_pr = "open" if pr_status == "open" else None
        elif raw_status in {"error", "failed", "errored"}:
            norm_status = "error"
            doing_now = "Alerting"
            norm_pr = "open" if pr_status == "open" else None
        elif pr_status == "open":
            norm_status = "pr_open"
            doing_now = "PR Open"
            norm_pr = "open"
        else:
            # Hide finished/merged/closed cloud agents from the live office floor
            continue

        ca_pt = captured_pt
        if isinstance(item.get("updated_at_ms"), int):
            ca_pt = format_pt(item["updated_at_ms"], tz, tz_abbr)

        cloud_agents.append(
            {
                "id": cid,
                "title": sanitize_title(str(item.get("title") or "Cloud agent task"), 42),
                "room": "cloud_active",
                "status": norm_status,
                "pr_status": norm_pr,
                "doing_now": doing_now,
                "owner_bot": "7f85b4f3",
                "last_active_pt": ca_pt,
                "pr_url": None,
                "agent_url": None,
            }
        )

    order_rank = {"running": 0, "pr_open": 1, "error": 2}
    cloud_agents.sort(key=lambda c: (order_rank.get(c["status"], 9), c["id"]))

    daily_schedule = enrich_feed(
        bots=bots,
        cloud_agents=cloud_agents,
        cloud_raw=cloud_raw,
        agents_dir=agents_dir,
        messages=work_messages,
        fallback=operations_fallback,
        now_ms=now_ms,
    )

    pub_proj_ids = set(read_json_noatime(published_projects_path, []) or [])
    raw_projects = (read_json_noatime(projects_path, {"projects": []}) or {}).get("projects", [])
    projects: list[dict[str, Any]] = []
    for p in raw_projects:
        if isinstance(p, dict) and p.get("id") in pub_proj_ids:
            projects.append(
                {
                    "id": sanitize_title(str(p["id"]), 48),
                    "name": sanitize_title(str(p.get("name", p["id"])), 64),
                    "status": sanitize_title(str(p.get("status", "active")), 32),
                    "bot_ids": [str(b)[:8] for b in p.get("bot_ids", []) if str(b)[:8] in allowed_set],
                }
            )

    ticker: list[dict[str, Any]] = []
    for b in sorted(bots, key=lambda x: x["last_active_ms"] or 0, reverse=True):
        ticker.append(
            {
                "id": f"tk-{b['id']}",
                "at_pt": format_short_time_pt(b["last_active_ms"], tz, tz_abbr),
                "entity": b["name"],
                "kind": b["room"],
                "label": f"{b['doing_now']} · {b['messages_24h']} events (24h)",
            }
        )
    for ca in cloud_agents[:8]:
        kind = "cloud_error" if ca["status"] == "error" else "cloud_active"
        ticker.append(
            {
                "id": f"tk-{ca['id']}",
                "at_pt": format_short_time_pt(now_ms, tz, tz_abbr),
                "entity": ca["id"],
                "kind": kind,
                "label": f"{ca['doing_now']}: {ca['title']}",
            }
        )

    active_cloud = sum(1 for c in cloud_agents if c["status"] == "running")
    pr_open_cloud = sum(1 for c in cloud_agents if c["status"] == "pr_open")
    errored_cloud = sum(1 for c in cloud_agents if c["status"] == "error")

    clusters_out = [
        {
            "id": r["id"],
            "name": r["name"],
            "subtitle": r["subtitle"],
            "kind": r["kind"],
            "accent": r["accent"],
        }
        for r in clusters_cfg.get("rooms", [])
    ]

    feed = {
        "schema_version": 2,
        "generated_at": now_pt.isoformat(timespec="seconds"),
        "generated_at_ms": now_ms,
        "tz": tz_name,
        "tz_abbr": tz_abbr,
        "floor_title": "Software Factory Floor",
        "clusters": clusters_out,
        "bots": bots,
        "cloud_agents": cloud_agents,
        "projects": projects,
        "daily_schedule": daily_schedule,
        "ticker": ticker,
        "stats": {
            "core_bots": len(bots),
            "active_core_bots": sum(1 for b in bots if b["status"] in {"active", "recent"}),
            "active_cloud": active_cloud,
            "pr_open_cloud": pr_open_cloud,
            "errored_cloud": errored_cloud,
            "total_cloud": len(cloud_agents),
            "total_entities": len(bots) + len(cloud_agents),
        },
    }

    feed = strip_public_links(feed)
    validate_feed_schema(feed, allowed_bot_prefixes=allowed_set)
    _owner_inputs = (cloud_raw, operations_fallback, work_messages)
    return feed


def atomic_write_json(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    fd, tmp_name = tempfile.mkstemp(prefix=".status-", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(payload)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def generalize_security_ticket(value):
    """Public data may name ticket IDs, but the security ticket's title stays generalized."""
    phrase = re.compile(r"(?:Security:\s*)?OAuth token sent to other MCP servers", re.I)
    if isinstance(value, dict):
        return {k: generalize_security_ticket(v) for k, v in value.items()}
    if isinstance(value, list):
        return [generalize_security_ticket(v) for v in value]
    if isinstance(value, str):
        return phrase.sub("Security fix", value)
    return value


def main() -> int:
    output_path = Path(os.environ.get("BOT_MAP_OUTPUT", str(ROOT_DIR / "state/status.json")))
    owner_path = Path(os.environ.get("BOT_MAP_OWNER_OUTPUT", str(output_path.parent / "status-owner.json")))
    if owner_path.resolve() == output_path.resolve():
        raise ValueError("Public and owner feed outputs must be different files")
    public_dir = (ROOT_DIR / "public").resolve()
    if owner_path.resolve() == public_dir or public_dir in owner_path.resolve().parents:
        raise ValueError("Owner feed must not be written to the public directory")
    feed = build_feed()
    previous = {}
    if owner_path.exists():
        try:
            previous = read_json_noatime(owner_path, {}) or {}
        except (ValueError, OSError):
            previous = {}
    if not isinstance(previous, dict):
        previous = {}
    assert _owner_inputs is not None
    owner_feed = build_owner_feed(feed, *_owner_inputs, previous=previous)
    atomic_write_json(output_path, generalize_security_ticket(feed))
    atomic_write_json(owner_path, owner_feed)
    os.chmod(owner_path, 0o600)
    s = feed["stats"]
    print(
        f"Generated {output_path}: {s['core_bots']} core bots, "
        f"{s['total_cloud']} live cloud agents ({s['active_cloud']} running, "
        f"{s['pr_open_cloud']} PR open, {s['errored_cloud']} errored)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Strict fail-closed schema and privacy validator for Live Bot Map feed."""

from __future__ import annotations

import os
import re
from typing import Any, Iterable, Optional

TOP_KEYS = {
    "schema_version",
    "generated_at",
    "generated_at_ms",
    "tz",
    "tz_abbr",
    "floor_title",
    "clusters",
    "bots",
    "cloud_agents",
    "projects",
    "ticker",
    "stats",
}

CLUSTER_KEYS = {"id", "name", "subtitle", "kind", "accent"}
BOT_KEYS = {
    "id",
    "name",
    "role",
    "room",
    "status",
    "doing_now",
    "summary",
    "last_active_ms",
    "last_active_pt",
    "messages_24h",
    "activity_24h",
    "routine_count",
    "avatar_color",
}
CLOUD_AGENT_KEYS = {
    "id",
    "title",
    "room",
    "status",
    "pr_status",
    "doing_now",
    "owner_bot",
    "last_active_pt",
    "pr_url",
    "agent_url",
}

PR_URL_RE = re.compile(r"^https://github\.com/([A-Za-z0-9_.-]+)/[A-Za-z0-9_.-]+/pull/[0-9]+$")
DEFAULT_PUBLIC_PR_OWNERS = frozenset({"dhairya-dudhatra"})


def get_public_pr_owners(raw: Optional[str] = None) -> set[str]:
    val = os.environ.get("PUBLIC_PR_OWNERS", "") if raw is None else raw
    parsed = {part.strip().lower() for part in val.split(",") if part.strip()}
    return parsed if parsed else set(DEFAULT_PUBLIC_PR_OWNERS)


def is_allowed_pr_url(url: Any, allowed_owners: Optional[Iterable[str]] = None) -> bool:
    if not isinstance(url, str):
        return False
    m = PR_URL_RE.fullmatch(url.strip())
    if not m:
        return False
    owners = (
        {o.strip().lower() for o in allowed_owners if isinstance(o, str) and o.strip()}
        if allowed_owners is not None
        else get_public_pr_owners()
    )
    return m.group(1).lower() in owners
AGENT_URL_RE = re.compile(r"^https://cursor\.com/agents/bc-[a-f0-9-]{6,40}$")
PROJECT_KEYS = {"id", "name", "status", "bot_ids"}
TICKER_KEYS = {"id", "at_pt", "entity", "kind", "label"}
STATS_KEYS = {
    "core_bots",
    "active_core_bots",
    "active_cloud",
    "pr_open_cloud",
    "errored_cloud",
    "total_cloud",
    "total_entities",
}

ALLOWED_ROOMS = {"ops", "lead", "review", "cloud_active"}
ALLOWED_BOT_STATUS = {"active", "recent", "idle"}
ALLOWED_CLOUD_STATUS = {"running", "pr_open", "error"}
ALLOWED_PR_STATUS = {None, "open"}
ALLOWED_DOING_NOW = {
    "Routing",
    "Coordinating",
    "Dispatching",
    "Checking CI",
    "Reviewing",
    "Auditing PRs",
    "Monitoring",
    "Standby",
    "Idle",
    "Coding",
    "PR Open",
    "Alerting",
}
ALLOWED_TICKER_KIND = {"ops", "lead", "review", "cloud_active", "cloud_error"}

FORBIDDEN_PATTERNS = [
    ("URL scheme", re.compile(r"https?://|ftp://|file://|mailto:", re.IGNORECASE)),
    ("Domain URL", re.compile(r"\bwww\.[a-z0-9-]+\.[a-z]{2,}", re.IGNORECASE)),
    ("Email address", re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")),
    ("Unix path", re.compile(r"(?:^|[\s(\[])/(?:Users|home|workspace|etc|var|tmp|opt|root)/")),
    ("Windows path", re.compile(r"[A-Za-z]:\\[A-Za-z0-9_.-]+")),
    ("Query string", re.compile(r"\?[a-zA-Z0-9_]+=")),
    ("Known token prefix", re.compile(r"\b(?:ghp_|gho_|ghu_|ghs_|sk-|xoxb-|xoxp-|xapp-|vercel_|AKIA[0-9A-Z]{16}|Bearer\s+[A-Za-z0-9._-]{10,})")),
    ("Long hex/base64 secret", re.compile(r"\b[A-Fa-f0-9]{32,}\b")),
    ("Secret keyword", re.compile(r"\b(?:password|passwd|private_key|api_key|access_token|secret_key|client_secret)\b", re.IGNORECASE)),
]


def _check_keys(obj: dict[str, Any], expected: set[str], ctx: str) -> None:
    if not isinstance(obj, dict):
        raise ValueError(f"{ctx} must be an object")
    keys = set(obj.keys())
    extra = keys - expected
    missing = expected - keys
    if extra:
        raise ValueError(f"{ctx} has unknown keys: {sorted(extra)}")
    if missing:
        raise ValueError(f"{ctx} missing required keys: {sorted(missing)}")


def _check_clean_str(val: Any, ctx: str, max_len: int = 200, allow_empty: bool = False) -> str:
    if not isinstance(val, str):
        raise ValueError(f"{ctx} must be a string")
    if not allow_empty and not val.strip():
        raise ValueError(f"{ctx} must not be empty")
    if len(val) > max_len:
        raise ValueError(f"{ctx} exceeds max length {max_len} (got {len(val)})")
    for label, pat in FORBIDDEN_PATTERNS:
        if pat.search(val):
            raise ValueError(f"{ctx} contains forbidden {label}: {val!r}")
    return val


def validate_feed_schema(
    feed: dict[str, Any],
    allowed_bot_prefixes: Optional[Iterable[str]] = None,
) -> None:
    _check_keys(feed, TOP_KEYS, "feed")

    if feed["schema_version"] != 2:
        raise ValueError("feed.schema_version must be 2")
    _check_clean_str(feed["generated_at"], "feed.generated_at", 64)
    if not isinstance(feed["generated_at_ms"], int) or feed["generated_at_ms"] <= 0:
        raise ValueError("feed.generated_at_ms must be positive int")
    _check_clean_str(feed["tz"], "feed.tz", 64)
    _check_clean_str(feed["tz_abbr"], "feed.tz_abbr", 16)
    _check_clean_str(feed["floor_title"], "feed.floor_title", 80)

    clusters = feed["clusters"]
    if not isinstance(clusters, list) or not clusters:
        raise ValueError("feed.clusters must be a non-empty list")
    cluster_ids: set[str] = set()
    for i, c in enumerate(clusters):
        _check_keys(c, CLUSTER_KEYS, f"clusters[{i}]")
        cid = _check_clean_str(c["id"], f"clusters[{i}].id", 32)
        if cid not in ALLOWED_ROOMS:
            raise ValueError(f"clusters[{i}].id not in allowed rooms: {cid}")
        cluster_ids.add(cid)
        _check_clean_str(c["name"], f"clusters[{i}].name", 64)
        _check_clean_str(c["subtitle"], f"clusters[{i}].subtitle", 80)
        _check_clean_str(c["kind"], f"clusters[{i}].kind", 32)
        _check_clean_str(c["accent"], f"clusters[{i}].accent", 24)

    bots = feed["bots"]
    if not isinstance(bots, list):
        raise ValueError("feed.bots must be a list")
    allowed_set = set(allowed_bot_prefixes) if allowed_bot_prefixes is not None else None
    seen_bot_ids: set[str] = set()
    for i, b in enumerate(bots):
        _check_keys(b, BOT_KEYS, f"bots[{i}]")
        bid = _check_clean_str(b["id"], f"bots[{i}].id", 16)
        if not re.fullmatch(r"[a-f0-9]{8}", bid):
            raise ValueError(f"bots[{i}].id must be 8-char hex prefix, got {bid!r}")
        if bid in seen_bot_ids:
            raise ValueError(f"Duplicate bot id: {bid}")
        seen_bot_ids.add(bid)
        if allowed_set is not None and bid not in allowed_set:
            raise ValueError(f"Bot {bid} not in allowed_bots allowlist")
        _check_clean_str(b["name"], f"bots[{i}].name", 48)
        _check_clean_str(b["role"], f"bots[{i}].role", 64)
        if b["room"] not in cluster_ids:
            raise ValueError(f"bots[{i}].room invalid: {b['room']}")
        if b["status"] not in ALLOWED_BOT_STATUS:
            raise ValueError(f"bots[{i}].status invalid: {b['status']}")
        if b["doing_now"] not in ALLOWED_DOING_NOW:
            raise ValueError(f"bots[{i}].doing_now not allowlisted: {b['doing_now']}")
        _check_clean_str(b["summary"], f"bots[{i}].summary", 140)
        if b["last_active_ms"] is not None and (not isinstance(b["last_active_ms"], int) or b["last_active_ms"] < 0):
            raise ValueError(f"bots[{i}].last_active_ms must be int or null")
        _check_clean_str(b["last_active_pt"], f"bots[{i}].last_active_pt", 48)
        if not isinstance(b["messages_24h"], int) or b["messages_24h"] < 0:
            raise ValueError(f"bots[{i}].messages_24h must be non-negative int")
        act = b["activity_24h"]
        if not isinstance(act, list) or len(act) != 24 or not all(isinstance(x, int) and x >= 0 for x in act):
            raise ValueError(f"bots[{i}].activity_24h must be 24 non-negative ints")
        if not isinstance(b["routine_count"], int) or b["routine_count"] < 0:
            raise ValueError(f"bots[{i}].routine_count must be non-negative int")
        _check_clean_str(b["avatar_color"], f"bots[{i}].avatar_color", 24)

    cloud_agents = feed["cloud_agents"]
    if not isinstance(cloud_agents, list):
        raise ValueError("feed.cloud_agents must be a list")
    seen_ca_ids: set[str] = set()
    for i, ca in enumerate(cloud_agents):
        _check_keys(ca, CLOUD_AGENT_KEYS, f"cloud_agents[{i}]")
        cid = _check_clean_str(ca["id"], f"cloud_agents[{i}].id", 24)
        if not re.fullmatch(r"bc-[a-f0-9]{6,12}", cid):
            raise ValueError(f"cloud_agents[{i}].id invalid format: {cid!r}")
        if cid in seen_ca_ids:
            raise ValueError(f"Duplicate cloud_agent id: {cid}")
        seen_ca_ids.add(cid)
        _check_clean_str(ca["title"], f"cloud_agents[{i}].title", 42)
        if ca["room"] != "cloud_active":
            raise ValueError(f"cloud_agents[{i}].room must be cloud_active, got {ca['room']}")
        if ca["status"] not in ALLOWED_CLOUD_STATUS:
            raise ValueError(f"cloud_agents[{i}].status invalid (finished agents must be filtered out): {ca['status']}")
        if ca["pr_status"] not in ALLOWED_PR_STATUS:
            raise ValueError(f"cloud_agents[{i}].pr_status invalid: {ca['pr_status']}")
        if ca["doing_now"] not in ALLOWED_DOING_NOW:
            raise ValueError(f"cloud_agents[{i}].doing_now not allowlisted: {ca['doing_now']}")
        _check_clean_str(ca["owner_bot"], f"cloud_agents[{i}].owner_bot", 16)
        _check_clean_str(ca["last_active_pt"], f"cloud_agents[{i}].last_active_pt", 48)
        if ca["pr_url"] is not None:
            if not isinstance(ca["pr_url"], str) or not is_allowed_pr_url(ca["pr_url"]):
                raise ValueError(
                    f"cloud_agents[{i}].pr_url invalid or owner not in PUBLIC_PR_OWNERS allowlist: {ca['pr_url']!r}"
                )
        if ca["agent_url"] is not None:
            if not isinstance(ca["agent_url"], str) or not AGENT_URL_RE.fullmatch(ca["agent_url"]):
                raise ValueError(f"cloud_agents[{i}].agent_url invalid: {ca['agent_url']!r}")

    projects = feed["projects"]
    if not isinstance(projects, list):
        raise ValueError("feed.projects must be a list")
    for i, p in enumerate(projects):
        _check_keys(p, PROJECT_KEYS, f"projects[{i}]")
        _check_clean_str(p["id"], f"projects[{i}].id", 48)
        _check_clean_str(p["name"], f"projects[{i}].name", 64)
        _check_clean_str(p["status"], f"projects[{i}].status", 32)
        if not isinstance(p["bot_ids"], list) or not all(isinstance(x, str) for x in p["bot_ids"]):
            raise ValueError(f"projects[{i}].bot_ids must be list of strings")

    ticker = feed["ticker"]
    if not isinstance(ticker, list):
        raise ValueError("feed.ticker must be a list")
    for i, t in enumerate(ticker):
        _check_keys(t, TICKER_KEYS, f"ticker[{i}]")
        _check_clean_str(t["id"], f"ticker[{i}].id", 32)
        _check_clean_str(t["at_pt"], f"ticker[{i}].at_pt", 48)
        _check_clean_str(t["entity"], f"ticker[{i}].entity", 48)
        if t["kind"] not in ALLOWED_TICKER_KIND:
            raise ValueError(f"ticker[{i}].kind invalid: {t['kind']}")
        _check_clean_str(t["label"], f"ticker[{i}].label", 96)

    stats = feed["stats"]
    _check_keys(stats, STATS_KEYS, "stats")
    for k, v in stats.items():
        if not isinstance(v, int) or v < 0:
            raise ValueError(f"stats.{k} must be non-negative int")
    if stats["core_bots"] != len(bots):
        raise ValueError("stats.core_bots mismatch")
    if stats["total_cloud"] != len(cloud_agents):
        raise ValueError("stats.total_cloud mismatch")
    if stats["total_entities"] != len(bots) + len(cloud_agents):
        raise ValueError("stats.total_entities mismatch")

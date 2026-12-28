"""Build the separate owner-only link feed. Never merge this into public output."""
from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlsplit

PR_RE = re.compile(r"https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/pull/[0-9]+")
AGENT_RE = re.compile(r"https://cursor\.com/agents/bc-[a-f0-9-]{6,40}")
FULL_RE = re.compile(r"bc-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}")


def valid(value: Any, pattern: re.Pattern[str]) -> str | None:
    if isinstance(value, str) and pattern.fullmatch(value.strip()):
        return value.strip()
    return None


def safe_https(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    value = value.strip()
    if not value or any(c.isspace() or ord(c) < 32 for c in value) or "\\" in value:
        return None
    try:
        u = urlsplit(value)
        if u.scheme == "https" and u.hostname and not u.username and not u.password:
            return value
    except ValueError:
        pass
    return None


def build_owner_feed(feed: dict[str, Any], cloud_raw: dict[str, Any], fallback: dict[str, Any],
                     messages: dict[str, list[dict[str, Any]]], previous: dict[str, Any] | None = None) -> dict[str, Any]:
    items: dict[str, dict[str, Any]] = {}
    for item in cloud_raw.get("agents", []):
        if isinstance(item, dict):
            items.setdefault(str(item.get("id") or "").strip().lower(), item)
    saved_links = fallback.get("links") or {}
    previous_links = {
        c["id"]: c for c in (previous or {}).get("cloud_agents", [])
        if isinstance(c, dict) and isinstance(c.get("id"), str)
    }
    rows = sorted(
        (r for group in messages.values() for r in group),
        key=lambda r: r.get("ts", 0), reverse=True,
    )
    full_candidates: dict[str, set[str]] = {}
    pr_urls: dict[str, set[str]] = {}
    for r in rows:
        body = r.get("body") or ""
        for full in FULL_RE.findall(body.lower()):
            full_candidates.setdefault(full[:11], set()).add(full)
        for url in PR_RE.findall(body):
            pr_urls.setdefault(url.rsplit("/", 1)[1], set()).add(url)

    clouds = []
    for ca in feed["cloud_agents"]:
        cid = ca["id"]
        item = items.get(cid, {})
        saved = saved_links.get(cid) or {}
        prev = previous_links.get(cid) or {}
        candidates = full_candidates.get(cid[:11], set())
        discovered = next(iter(candidates)) if len(candidates) == 1 else None
        prev_agent = valid(prev.get("agent_url"), AGENT_RE)
        recovered = next((
            str(c).strip().lower()
            for c in (
                item.get("full_id"),
                (item.get("agent_url") or "").removeprefix("https://cursor.com/agents/") if isinstance(item.get("agent_url"), str) else None,
                discovered,
                saved.get("full_id"),
                prev_agent.removeprefix("https://cursor.com/agents/") if prev_agent else None,
            )
            if c and FULL_RE.fullmatch(str(c).strip().lower()) and str(c).strip().lower().startswith(cid)
        ), None)
        agent_url = f"https://cursor.com/agents/{recovered or cid}"

        pr_url = None
        if "pr_url" in item and item.get("pr_url") is not None:
            pr_url = valid(item.get("pr_url"), PR_RE)
        elif item.get("pr_status") in ("merged", "closed"):
            pr_url = None
        else:
            pr_url = valid(saved.get("pr_url"), PR_RE)
            if not pr_url:
                # Recover only from structured status lines tied to this exact agent.
                for r in rows:
                    for line in (r.get("body") or "").splitlines():
                        m = re.match(
                            r"^\s*(bc-[a-f0-9-]+)\s+.*\b(?:pr-opened|ready-for-merge|pr-open)\s*\(#([0-9]+)\)\s*$",
                            line, flags=re.I,
                        )
                        if m and (m.group(1).lower() == cid or m.group(1).lower().startswith(cid + "-")):
                            matches = pr_urls.get(m.group(2), set())
                            if len(matches) == 1:
                                pr_url = next(iter(matches))
                            break
                    if pr_url:
                        break
            if not pr_url:
                pr_url = valid(prev.get("pr_url"), PR_RE)
        clouds.append({"id": cid, "agent_url": agent_url, "pr_url": pr_url})

    bots = []
    extra = cloud_raw.get("owner_links") or fallback.get("owner_links") or {}
    if not isinstance(extra, dict):
        extra = {}
    for bot in feed["bots"]:
        link = extra.get(bot["id"]) or saved_links.get(bot["id"]) or {}
        if isinstance(link, dict):
            a = valid(link.get("agent_url"), AGENT_RE)
            p = valid(link.get("pr_url"), PR_RE)
            if a or p:
                bots.append({"id": bot["id"], "agent_url": a, "pr_url": p})
    return {
        "schema_version": 1,
        "generated_at": feed["generated_at"],
        "generated_at_ms": feed["generated_at_ms"],
        "cloud_agents": clouds,
        "bots": bots,
    }

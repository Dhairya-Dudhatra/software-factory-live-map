"""Sanitized workload, routine and Pacific-time schedule data for the public feed."""
from __future__ import annotations

from functools import lru_cache
import html
import json
import re
import sqlite3
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

PT = ZoneInfo("America/Los_Angeles")
COS, LEAD, REVIEWER = "2639a317", "7f85b4f3", "b108bc00"
FULL_AGENT_RE = re.compile(r"\bbc-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\b", re.I)
PRIVATE_TERMS = (
    "stack" + "gen",
    "appcd" + "-dev",
    "infra" + "ops",
    "devopsnow" + "-deployments",
)
PRIVATE_RE = re.compile("|".join(re.escape(t) for t in PRIVATE_TERMS), re.I)
DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
MONTH_NAMES = {n: i + 1 for i, n in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}


def clean_text(raw: Any, max_len: int = 200, fallback: str = "") -> str:
    return _clean_text(str(raw or ""), max_len, fallback)


@lru_cache(maxsize=2048)
def _clean_text(value: str, max_len: int, fallback: str) -> str:
    s = html.unescape(value)
    s = re.sub(r"(?:https?://|ftp://|file://|mailto:)\S+", " ", s, flags=re.I)
    s = re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", " ", s)
    s = re.sub(r"\bwww\.\S+", " ", s, flags=re.I)
    s = re.sub(r"(?<![\w:/])//[A-Za-z0-9][A-Za-z0-9.-]*\.[A-Za-z]{2,}(?:/\S*)?", " ", s, flags=re.I)
    s = re.sub(r"\b(?:[A-Za-z0-9-]+\.)+(?:com|org|net|dev|io|app|ai|co|internal|local)\b(?:/\S*)?", " ", s, flags=re.I)
    s = re.sub(r"(?:^|(?<=[\s(\[\"']))(?:~)?/(?:Users|home|workspace|etc|var|tmp|opt|root|cursor|mnt)/\S*", " ", s)
    s = re.sub(r"[A-Za-z]:\\\S+", " ", s)
    s = re.sub(r"\?[A-Za-z0-9_]+=\S*", " ", s)
    s = re.sub(r"\bBearer\s+\S+", " ", s, flags=re.I)
    s = re.sub(r"\b(?:gh[pousr]_|github_pat_|sk-|xox[baprs]-|xapp-|vercel_|AKIA)\S*", " ", s)
    s = re.sub(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", " ", s)
    s = re.sub(r"\b(?:password|passwd|private_key|api_key|access_token|secret_key|client_secret|token|secret)\b\s*[:=]\s*\S+", " ", s, flags=re.I)
    s = re.sub(r"\b(?:password|passwd|private_key|api_key|access_token|secret_key|client_secret)\b", " ", s, flags=re.I)
    s = re.sub(r"\b[A-Fa-f0-9]{32,}\b", " ", s)
    s = re.sub(r"\b[A-Za-z0-9_+/=-]{48,}\b", " ", s)
    s = re.sub(r"\bbc-[a-f0-9][a-f0-9-]*", " ", s, flags=re.I)
    s = re.sub(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", " ", s, flags=re.I)
    # Remove complete repository slugs or compound identifiers containing private names.
    s = re.sub(r"[\w./-]*(?:" + PRIVATE_RE.pattern + r")[\w./-]*", " ", s, flags=re.I)
    s = re.sub(r"[\x00-\x1f\x7f]", " ", s)
    s = s.replace("\x60", "").replace("**", "")
    s = re.sub(r"\(\s*\)|\[\s*\]", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" -:;,")
    if not s:
        return fallback
    if len(s) > max_len:
        s = s[: max_len - 1].rstrip(" -:(,.") + "…"
    return s


# Only fixed, reviewed public text may describe a routine.
PUBLIC_ROUTINES = {
    "Weekday Engineering Chase": "Checks engineering progress and unblocks stalled agents, CI failures, conflicts, and review comments.",
    "Weekday Demo Standup": "Sends the day's demo packets to Chief of Staff for acceptance-criteria verification.",
    "Demo standup & acceptance verification": "Receives Engineering Lead's demo packets and verifies each change against its acceptance criteria.",
    "Review new pull requests": "Performs a full design and correctness review whenever a pull request is opened or receives new commits.",
    "Daily huddle": "Sends a two-line morning update on anything broken and the one decision that needs attention.",
    "Friday weekly review": "Reviews the week and lists decisions waiting for approval.",
    "Factory evening digest": "Sends one consolidated digest of accepted pull requests, escalations, and factory health.",
}
PUBLIC_ROUTINE_LOOKUP = {name.casefold(): name for name in PUBLIC_ROUTINES}

PRIVATE_TITLE_RE = re.compile(
    r"\b(?:private|confidential|internal[- ]only|do not share|nda|contracts?|renewals?|"
    r"escalations?|customers?|clients?|salar(?:y|ies)|payroll|credentials?|passwords?|"
    r"secrets?|tokens?|api[-_ ]?keys?|personal|medical|legal|invoices?)\b"
    r"|@|#(?!\d+\b)[A-Za-z_][\w.-]*"
    r"|\b[A-Za-z][A-Za-z0-9_-]*\.[A-Za-z][A-Za-z0-9_-]*\b"
    r"|\b(?:https?|ftp|file|mailto):|\bwww\."
    r"|(?:^|\s)(?:~?/|[A-Za-z]:\\)\S+"
    r"|\b(?:gh[pousr]_|github_pat_|sk-|xox[baprs]-|xapp-|vercel_|AKIA)\S*"
    r"|\b[A-Za-z0-9_+/=-]{32,}\b"
    r"|\+?\d[\d ()-]{8,}\d",
    re.I,
)


def is_private_title(raw: Any) -> bool:
    s = html.unescape(str(raw or ""))
    s = re.sub(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]", "", s)
    return bool(PRIVATE_RE.search(s) or PRIVATE_TITLE_RE.search(s))


def public_work_title(raw: Any, fallback: str = "Cloud agent task") -> str:
    if is_private_title(raw):
        return fallback
    s = str(raw or "")
    s = re.sub(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]", "", s)
    # Publish only the first line/sentence of a title, never attached instructions.
    s = re.split(r"[\r\n]+|(?<=[.!?])\s+", s.strip(), maxsplit=1)[0]
    s = clean_text(s, 100000, fallback)
    if len(s) > 72:
        cut = s[:71]
        if s[71] != " " and " " in cut:
            cut = cut.rsplit(" ", 1)[0]
        s = cut.rstrip(" -:;,(.") + "…"
    return s or fallback


def clock(minutes: int, compact: bool = False) -> str:
    h, m = divmod(minutes % 1440, 60)
    suffix = "AM" if h < 12 else "PM"
    hh = h % 12 or 12
    if compact and m == 0:
        return f"{hh} {suffix}"
    return f"{hh}:{m:02d} {suffix}"


def _field(expr: str, lo: int, hi: int, names: dict[str, int] | None = None) -> set[int]:
    out: set[int] = set()

    def num(v: str) -> int:
        v = v.lower()
        if names and v in names:
            return names[v]
        if not v.isdigit():
            raise ValueError("invalid cron field")
        return int(v)

    for part in expr.split(","):
        base, _, step_s = part.partition("/")
        step = int(step_s) if step_s else 1
        if step <= 0:
            raise ValueError("invalid cron step")
        if base in ("*", "?"):
            a, b = lo, hi
        elif "-" in base:
            x, y = base.split("-", 1)
            a, b = num(x), num(y)
        else:
            a = num(base)
            b = hi if step_s else a
        if a < lo or b > hi or a > b:
            raise ValueError("cron field out of range")
        out.update(range(a, b + 1, step))
    return out


class Cron:
    def __init__(self, expr: str, tz_name: str = "America/Los_Angeles"):
        expr = expr.strip()
        m = re.match(r"^(?:CRON_TZ|TZ)=(\S+)\s+(.*)$", expr)
        if m:
            tz_name, expr = m.group(1), m.group(2)
        self.tz = ZoneInfo(tz_name)
        aliases = {
            "@hourly": "0 * * * *",
            "@daily": "0 0 * * *",
            "@midnight": "0 0 * * *",
            "@weekly": "0 0 * * 0",
            "@monthly": "0 0 1 * *",
        }
        expr = aliases.get(expr, expr)
        parts = expr.split()
        if len(parts) != 5:
            raise ValueError("expected five cron fields")
        self.parts = parts
        dow_names = {n.lower(): i for i, n in enumerate(DAY_NAMES)}
        self.minutes = _field(parts[0], 0, 59)
        self.hours = _field(parts[1], 0, 23)
        self.dom = _field(parts[2], 1, 31)
        self.months = _field(parts[3], 1, 12, MONTH_NAMES)
        self.dow = {d % 7 for d in _field(parts[4], 0, 7, dow_names)}

    def day_matches(self, d: Any) -> bool:
        if d.month not in self.months:
            return False
        dow = (d.weekday() + 1) % 7
        dom_ok = d.day in self.dom
        dow_ok = dow in self.dow
        dom_any = self.parts[2] in ("*", "?")
        dow_any = self.parts[4] in ("*", "?")
        if not dom_any and not dow_any:
            return dom_ok or dow_ok
        return dom_ok and dow_ok

    def on_day(self, d: Any) -> list[datetime]:
        if not self.day_matches(d):
            return []
        result = []
        for h in sorted(self.hours):
            for m in sorted(self.minutes):
                dt = datetime(d.year, d.month, d.day, h, m, tzinfo=self.tz)
                # Skip nonexistent local times during the spring DST transition.
                back = dt.astimezone(timezone.utc).astimezone(self.tz)
                if back.hour == h and back.minute == m and back.date() == d:
                    result.append(dt.astimezone(PT))
        return result

    def next(self, now: datetime) -> datetime | None:
        now_utc = now.astimezone(timezone.utc)
        start = now.astimezone(self.tz).date()
        for offset in range(0, 370):
            d = start - timedelta(days=1) + timedelta(days=offset)
            for dt in self.on_day(d):
                if dt.astimezone(timezone.utc) > now_utc:
                    return dt
        return None


def _days_label(c: Cron) -> str:
    p = c.parts
    if p[2] not in ("*", "?"):
        label = f"Monthly on day {p[2]}"
    elif p[4] in ("*", "?") or len(c.dow) == 7:
        label = "Daily"
    elif c.dow == {1, 2, 3, 4, 5}:
        label = "Weekdays"
    elif c.dow == {0, 6}:
        label = "Weekends"
    else:
        full = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"]
        if len(c.dow) == 1:
            label = full[next(iter(c.dow))]
        else:
            label = ", ".join(DAY_NAMES[d] for d in sorted(c.dow, key=lambda x: (x - 1) % 7))
    if p[3] not in ("*", "?"):
        label += " (selected months)"
    return label


def describe_cron(c: Cron, now: datetime) -> str:
    days = _days_label(c)
    times = sorted(h * 60 + m for h in c.hours for m in c.minutes)
    # Convert clock times into Pacific time using a representative date.
    ref = now.astimezone(c.tz).date()
    converted = []
    for t in times:
        dt = datetime(ref.year, ref.month, ref.day, t // 60, t % 60, tzinfo=c.tz).astimezone(PT)
        converted.append(dt.hour * 60 + dt.minute)
    if c.tz.key != PT.key:
        converted = sorted(set(converted))
    times = converted
    if len(times) == 1:
        return f"{days} {clock(times[0])} PT"
    if len(times) <= 4:
        return f"{days} " + ", ".join(clock(t) for t in times) + " PT"
    diffs = {b - a for a, b in zip(times, times[1:])}
    if len(diffs) == 1:
        step = next(iter(diffs))
        cadence = "Every hour" if step == 60 else (f"Every {step // 60} hours" if step % 60 == 0 else f"Every {step} min")
    else:
        cadence = f"{len(times)} times daily"
    if len(times) == 1440 or (c.parts[1] == "*" and len(c.hours) == 24):
        window = "all day PT"
    else:
        window = f"{clock(times[0])}–{clock(times[-1])} PT"
    if days == "Daily":
        return f"{cadence} ({window})"
    return f"{days} · {cadence.lower()} ({window})"


def next_label(dt: datetime | None, now: datetime) -> str | None:
    if dt is None:
        return None
    dt = dt.astimezone(PT)
    today = now.astimezone(PT).date()
    if dt.date() == today:
        day = "Today"
    elif dt.date() == today + timedelta(days=1):
        day = "Tomorrow"
    else:
        day = f"{dt.strftime('%a, %b')} {dt.day}"
    return f"{day}, {clock(dt.hour * 60 + dt.minute)} {dt.tzname()}"


def _read_json(path: Path, default: Any = None) -> Any:
    try:
        if path.is_symlink() or not path.is_file():
            return default
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError, UnicodeError):
        return default


def _records(data: Any) -> list[dict[str, Any]]:
    if isinstance(data, list):
        return [x for x in data if isinstance(x, dict)]
    if isinstance(data, dict):
        for key in ("routines", "automations"):
            if isinstance(data.get(key), list):
                return [x for x in data[key] if isinstance(x, dict)]
        if any(k in data for k in ("name", "schedule", "cron", "trigger")):
            return [data]
    return []


def disk_routines(entry: Path) -> tuple[bool, list[dict[str, Any]]]:
    found = False
    records: list[dict[str, Any]] = []
    for name in ("routines", "automations"):
        d = entry / name
        if d.is_dir() and not d.is_symlink():
            files = sorted(p for p in d.rglob("*.json") if p.is_file())
            parsed = [r for p in files for r in _records(_read_json(p))]
            if parsed:
                found = True
                records.extend(parsed)
    for name in ("routines.json", "automations.json"):
        p = entry / name
        data = _read_json(p)
        if data is not None:
            found = True
            records.extend(_records(data))
    return found, records


def _event_label(trigger: Any) -> str:
    if isinstance(trigger, list):
        labels = list(dict.fromkeys(_event_label(t) for t in trigger))
        return " + ".join(labels)[:100] or "On event"
    if isinstance(trigger, str):
        return clean_text(trigger, 100, "On event")
    if not isinstance(trigger, dict):
        return "On event"
    kind = str(trigger.get("type") or trigger.get("source") or "").lower()
    if kind == "group":
        return _event_label(trigger.get("listeners") or [])
    events = trigger.get("events") or []
    if kind in ("github", "origin"):
        source = "GitHub" if kind == "github" else "Origin"
        if isinstance(events, list) and events and all(str(e).startswith("ci-") for e in events):
            return f"On {source} CI event"
        return f"On {source} PR event" if not events or any(str(e).startswith(("pr-", "review-")) for e in events) else f"On {source} event"
    return {
        "slack": "On Slack message",
        "linear": "On Linear issue event",
        "email": "On incoming email",
        "webhook": "On webhook event",
        "sentry": "On Sentry event",
        "pagerduty": "On PagerDuty event",
        "microsoftteams": "On Microsoft Teams message",
    }.get(kind, "On event")


def _normalize_routine(raw: dict[str, Any], now: datetime) -> dict[str, Any] | None:
    name = ""
    state = str(raw.get("status") or raw.get("state") or "").lower()
    if state in ("deleted", "removed") or raw.get("deleted"):
        return None
    enabled = raw.get("enabled", True) is not False and not raw.get("paused", False)
    if state in ("paused", "disabled", "inactive", "off"):
        enabled = False

    trigger = raw.get("trigger") or raw.get("triggers")
    schedule = raw.get("schedule") or raw.get("cron") or raw.get("cronExpression")
    extra_event = None
    if isinstance(schedule, dict):
        schedule = schedule.get("cron") or schedule.get("expression")
    if not schedule and isinstance(trigger, dict):
        if trigger.get("type") == "cron":
            schedule = trigger.get("schedule")
        elif trigger.get("type") == "group":
            listeners = trigger.get("listeners") or []
            crons = [x for x in listeners if isinstance(x, dict) and x.get("type") == "cron"]
            others = [x for x in listeners if not (isinstance(x, dict) and x.get("type") == "cron")]
            if crons:
                schedule = crons[0].get("schedule")
                extra_event = _event_label(others) if others else None

    summary = ""

    trigger_type = "event"
    label = _event_label(trigger)
    next_run = None
    minute = None
    runs_today = False
    time_label = "Event"

    tz_name = str(raw.get("timezone") or raw.get("timeZone") or raw.get("tz") or "America/Los_Angeles")
    if isinstance(schedule, str) and schedule.strip():
        trigger_type = "handoff" if raw.get("trigger_type") == "handoff" else "cron"
        schedule = schedule.strip()
        every = re.fullmatch(r"@every\s+(\d+)\s*([mhd])", schedule)
        if every:
            n, unit = int(every.group(1)), every.group(2)
            word = {"m": "min", "h": "hour", "d": "day"}[unit]
            label = f"Every {n} {word}{'s' if n != 1 and unit != 'm' else ''} (PT)"
            time_label = "Recurring"
            runs_today = enabled
        else:
            try:
                c = Cron(schedule, tz_name)
            except (ValueError, KeyError):
                return {
                    "name": name, "schedule_label": "Schedule unavailable", "next_run_pt": None,
                    "summary": summary, "trigger_type": trigger_type, "time_of_day_minutes": None,
                    "time_label": "—", "enabled": enabled, "runs_today": False,
                }
            label = describe_cron(c, now)
            nxt = c.next(now)
            if enabled:
                next_run = next_label(nxt, now)
            today = now.astimezone(PT).date()
            todays = []
            for delta in (-1, 0, 1):
                todays.extend(dt for dt in c.on_day(today + timedelta(days=delta)) if dt.date() == today)
            todays.sort(key=lambda d: d.timestamp())
            runs_today = bool(todays) and enabled
            first = todays[0] if todays else nxt
            if first:
                minute = first.hour * 60 + first.minute
                time_label = clock(minute) + " PT"
        if extra_event:
            label += " + " + extra_event
    elif not trigger:
        trigger_type = "event"
        label = "On request"
        time_label = "On request"

    return {
        "name": name,
        "schedule_label": clean_text(label, 140, "Scheduled"),
        "next_run_pt": next_run,
        "summary": summary,
        "trigger_type": trigger_type,
        "time_of_day_minutes": minute,
        "time_label": time_label,
        "enabled": bool(enabled),
        "runs_today": bool(runs_today),
    }


def normalize_routine(raw: dict[str, Any], now: datetime) -> dict[str, Any] | None:
    result = _normalize_routine(raw, now)
    if result is None:
        return None
    raw_name = raw.get("name") or raw.get("title") or ""
    approved = PUBLIC_ROUTINE_LOOKUP.get(raw_name.strip().casefold()) if isinstance(raw_name, str) else None
    if approved:
        result["name"] = approved
        result["summary"] = PUBLIC_ROUTINES[approved]
    else:
        scheduled = result["trigger_type"] in ("cron", "handoff")
        result["name"] = "Scheduled routine" if scheduled else "Event-driven routine"
        result["summary"] = "Automated recurring workflow." if scheduled else "Automated event-driven workflow."
        # Free-form event trigger strings are not public metadata.
        trigger = raw.get("trigger") or raw.get("triggers")
        if trigger:
            if not scheduled:
                result["schedule_label"] = _safe_event_label(trigger)
            elif " + " in result["schedule_label"]:
                result["schedule_label"] = result["schedule_label"].split(" + ", 1)[0] + " + On event"
    return result


def _safe_event_label(trigger: Any) -> str:
    if isinstance(trigger, list):
        return " + ".join(dict.fromkeys(_safe_event_label(t) for t in trigger))[:100] or "On event"
    if isinstance(trigger, dict):
        if str(trigger.get("type") or trigger.get("source") or "").lower() == "group":
            return _safe_event_label(trigger.get("listeners") or [])
        return _event_label(trigger)
    return "On event"


def sort_key(r: dict[str, Any]) -> tuple:
    minute = r.get("time_of_day_minutes")
    return (
        0 if r.get("enabled", True) else 1,
        0 if minute is not None else (1 if r.get("trigger_type") == "cron" else 2),
        minute if minute is not None else 0,
        r.get("bot_name", ""),
        r.get("name", ""),
    )


def _messages_from_connection(con: sqlite3.Connection, allowed: set[str]) -> dict[str, list[dict[str, Any]]]:
    out: dict[str, list[dict[str, Any]]] = {p: [] for p in allowed}
    cols = {r[1] for r in con.execute("PRAGMA table_info(messages)")}
    if "body" not in cols:
        return out
    for prefix in sorted(allowed):
        rows = con.execute(
            "SELECT role, timestamp_ms, body FROM messages WHERE substr(lower(agent_id),1,8)=? "
            "ORDER BY timestamp_ms DESC LIMIT 160",
            (prefix,),
        ).fetchall()
        out[prefix] = [
            {"role": role, "ts": ts, "body": body}
            for role, ts, body in rows
            if isinstance(body, str) and isinstance(ts, int)
        ]
    return out


def load_messages(
    db_path: Path,
    allowed: set[str],
    copy_fn: Any,
    *,
    connection: sqlite3.Connection | None = None,
    snapshot: bool = False,
) -> dict[str, list[dict[str, Any]]]:
    if snapshot:
        if connection is None:
            return {p: [] for p in allowed}
        return _messages_from_connection(connection, allowed)
    out: dict[str, list[dict[str, Any]]] = {p: [] for p in allowed}
    if not db_path.exists():
        return out
    with tempfile.TemporaryDirectory(prefix="botmap-work-") as td:
        dst = Path(td) / db_path.name
        copy_fn(db_path, dst)
        for suffix in ("-wal", "-shm"):
            side = Path(str(db_path) + suffix)
            if side.exists():
                try:
                    copy_fn(side, Path(str(dst) + suffix))
                except OSError:
                    pass
        con = sqlite3.connect(f"file:{dst}?mode=ro", uri=True)
        try:
            return _messages_from_connection(con, allowed)
        finally:
            con.close()
    return out


def resolve_full_ids(messages: dict[str, list[dict[str, Any]]]) -> dict[str, str]:
    candidates: dict[str, set[str]] = {}
    for rows in messages.values():
        for row in rows:
            for m in FULL_AGENT_RE.findall(row["body"]):
                full = m.lower()
                candidates.setdefault(full[:11], set()).add(full)
    return {k: next(iter(v)) for k, v in candidates.items() if len(v) == 1}


def _unique(items: list[str]) -> list[str]:
    return list(dict.fromkeys(x for x in items if x))


def _join(items: list[str]) -> str:
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def _activity(bot_id: str, row: dict[str, Any]) -> str | None:
    """Extract only structured work facts; never publish raw message text."""
    body = row["body"]
    head = body[:1400]
    if row["role"] != "assistant":
        return None
    prs = _unique(re.findall(r"\bPR\s*#?(\d{1,6})\b", head, flags=re.I))
    tickets = _unique(re.findall(r"\b(?:AIOS|CORE|OPS)-\d{1,6}\b", head))
    pr_text = ("PRs " if len(prs) > 1 else "PR ") + _join(["#" + p for p in prs[:4]]) if prs else ""
    ticket_text = _join(tickets[:3])
    phase_m = re.search(r"\bPhase\s+(\d+[A-Z]?(?:-[A-Z])?)\b", head, flags=re.I)
    phase = f"Phase {phase_m.group(1)}" if phase_m else ""

    first = re.split(r"\n", head.strip(), maxsplit=1)[0][:500]
    low = first.lower()

    if re.match(r"\s*(?:intake_handoff|build_brief|review_request|demo_packet)\b", first, re.I):
        return None

    if re.search(r"\baccepted\b", low) and (prs or re.search(r"\b(?:draft )?prs\b", low)):
        count = re.search(r"\ball\s+(\d+)\b", low)
        subject = pr_text or (f"all {count.group(1)} pull requests" if count else "the pull requests")
        suffix = "; ready for manual merge" if "ready" in low and "merge" in low else ""
        return clean_text(f"Accepted {subject} after acceptance-criteria verification{suffix}", 220)

    if prs and re.search(r"\b(?:PASS|PASSED)\b", first):
        if bot_id == REVIEWER:
            findings = " with no new findings" if re.search(r"\b0 (?:new )?findings\b", first, re.I) else ""
            return clean_text(f"Passed review of {pr_text}" + (f" ({ticket_text})" if ticket_text else "") + findings, 220)
        return clean_text(f"Confirmed review passed for {pr_text}" + (f" ({ticket_text})" if ticket_text else ""), 220)

    if re.search(r"\b(?:finished|completed)\b.{0,80}\breview", low):
        return clean_text(f"Completed review of {pr_text or ticket_text or 'pull requests'}", 220)

    if bot_id == REVIEWER and prs and re.search(r"\b(?:reviewing|review requested|needs fix)\b", low):
        return clean_text(f"Reviewed {pr_text}" + (f" ({ticket_text})" if ticket_text else ""), 220)

    if re.search(r"\bcloud agents?\s+(?:launched|started)\b|\b(?:launched|started)\b.{0,60}\bcloud agents?\b", low):
        subject = f"{phase} ({ticket_text})" if phase and ticket_text else (phase or ticket_text)
        return clean_text("Launched cloud agents" + (f" for {subject}" if subject else ""), 220)

    if re.search(r"\b(?:sent|handed|handing|delegated|routed)\b", low) and (tickets or phase):
        target = ""
        for person in ("Engineering Lead", "PR Reviewer", "Chief of Staff"):
            if re.search(r"(?:to|@)\s*@?" + person, first, re.I):
                target = person
                break
        subject = f"{phase} ({ticket_text})" if phase and ticket_text else (phase or ticket_text)
        if target:
            return clean_text(f"Handed {subject} to {target}", 220)

    if phase and tickets and re.search(r"\b(?:running|investigating|working)\b", low):
        return clean_text(f"Working on {phase} ({ticket_text})", 220)

    if prs and re.search(r"\b(?:opened|created|merged)\b", low):
        verb = "Merged" if "merged" in low else "Opened"
        return clean_text(f"{verb} {pr_text}" + (f" ({ticket_text})" if ticket_text else ""), 220)
    return None


def recent_activities(bot_id: str, rows: list[dict[str, Any]], now_ms: int) -> list[dict[str, str]]:
    result: list[dict[str, str]] = []
    seen: set[str] = set()
    for row in rows:
        if now_ms - row["ts"] > 7 * 24 * 3600 * 1000:
            continue
        text = _activity(bot_id, row)
        duplicate = text in seen if text else True
        if text and not duplicate:
            # Skip near-duplicate handoffs that omit the ticket identifier.
            a = re.sub(r"\s*\([^)]*\)", "", text)
            duplicate = any(a == re.sub(r"\s*\([^)]*\)", "", prev) for prev in seen)
        if text and text.startswith("Working on Phase "):
            continue
        if text and not duplicate:
            seen.add(text)
            dt = datetime.fromtimestamp(row["ts"] / 1000, tz=timezone.utc).astimezone(PT)
            result.append({"text": text, "at_pt": f"{dt.strftime('%b')} {dt.day}, {clock(dt.hour * 60 + dt.minute)} {dt.tzname()}"})
        if len(result) >= 3:
            break
    return result


def infer_owner(item: dict[str, Any], allowed: set[str]) -> str:
    for key in ("owner_bot", "owner", "launched_by", "parent_bot"):
        val = item.get(key)
        if isinstance(val, str):
            p = val.strip().lower()[:8]
            if p in allowed:
                return p
            names = {"chief of staff": COS, "engineering lead": LEAD, "pr reviewer": REVIEWER}
            if val.strip().lower() in names and names[val.strip().lower()] in allowed:
                return names[val.strip().lower()]
    title = str(item.get("title") or "")
    if re.match(r"\s*\[?\s*(?:COS|Chief of Staff)\b", title, re.I) and COS in allowed:
        return COS
    if re.match(r"\s*\[?\s*(?:PR Reviewer|Reviewer)\b", title, re.I) and REVIEWER in allowed:
        return REVIEWER
    return LEAD


def cloud_work(item: dict[str, Any], status: str) -> dict[str, str]:
    title = public_work_title(item.get("title") or "Cloud agent task")
    low = title.lower()
    if status == "pr_open":
        detail = "Implementation is complete and the pull request is open for review."
    elif status == "error":
        detail = "The cloud agent stopped with an error and needs attention."
    elif re.search(r"\b(?:verify|verification|review|audit)\b", low):
        detail = "Verifying the requested changes and checking the acceptance criteria."
    elif re.search(r"\b(?:baseline|investigate|investigation|hunt|study|research)\b", low):
        detail = "Investigating and measuring current behavior to identify improvements."
    else:
        detail = "Implementing the assigned task."
    return {"title": title, "detail": detail}


def _phase_subject(title: str) -> str:
    ticket = re.search(r"\b(?:AIOS|CORE|OPS)-\d+\b", title)
    phase = re.search(r"\bPhase\s+(\d+[A-Z]?)(?:-[A-Z])?\b", title, re.I)
    parts = []
    if phase:
        parts.append("Phase " + phase.group(1))
    if ticket:
        parts.append(ticket.group(0))
    return " · ".join(parts)


def enrich_feed(
    *,
    bots: list[dict[str, Any]],
    cloud_agents: list[dict[str, Any]],
    cloud_raw: dict[str, Any],
    agents_dir: Path,
    messages: dict[str, list[dict[str, Any]]],
    fallback: dict[str, Any],
    now_ms: int,
) -> list[dict[str, Any]]:
    now = datetime.fromtimestamp(now_ms / 1000, tz=timezone.utc).astimezone(PT)
    allowed = {b["id"] for b in bots}
    raw_by_id = {
        str(x.get("id") or "").strip().lower(): x
        for x in cloud_raw.get("agents", [])
        if isinstance(x, dict)
    }
    entries = {}
    if agents_dir.exists():
        for e in sorted(agents_dir.iterdir()):
            if e.is_dir() and e.name[:8].lower() in allowed:
                entries[e.name[:8].lower()] = e

    for ca in cloud_agents:
        item = raw_by_id.get(ca["id"], {})
        work = cloud_work(item, ca["status"])
        if is_private_title(item.get("title")):
            ca["title"] = "Cloud agent task"
        ca["working_on"] = {
            "title": work["title"],
            "detail": work["detail"],
            "recent": [],
            "agents": [],
        }

    daily: list[dict[str, Any]] = []
    fallback_routines = fallback.get("routines") or {}

    for b in bots:
        bid = b["id"]
        rows = messages.get(bid, [])
        found, records = disk_routines(entries[bid]) if bid in entries else (False, [])
        if not found:
            records = [dict(r) for r in fallback_routines.get(bid, []) if isinstance(r, dict)]
            # Apply later explicit confirmations from the bot itself to the saved fallback.
            since = int(fallback.get("captured_at_ms") or 0)
            for row in reversed(rows):
                if row["role"] != "assistant" or row["ts"] <= since:
                    continue
                for rec in records:
                    aliases = [str(rec.get("name") or "")] + [str(a) for a in rec.get("aliases", [])]
                    for sentence in re.split(r"(?<=[.!?])\s+|\n", row["body"]):
                        if not any(a and a.lower() in sentence.lower() for a in aliases):
                            continue
                        if re.search(r"\b(?:want me to|tell|whenever|if you|once turned on)\b", sentence, re.I):
                            continue
                        if re.search(r"\bI(?:'ve| have)?\s+(?:enabled|resumed|turned on)\b", sentence, re.I):
                            rec["enabled"] = True
                        elif re.search(r"\bI(?:'ve| have)?\s+(?:paused|disabled)\b", sentence, re.I):
                            rec["enabled"] = False
                        elif re.search(r"\bI(?:'ve| have)?\s+(?:deleted|removed)\b", sentence, re.I):
                            rec["deleted"] = True

        routines = []
        for rec in records:
            norm = normalize_routine(rec, now)
            if norm:
                routines.append(norm)
        routines.sort(key=sort_key)
        b["routines"] = routines
        if found or bid in fallback_routines:
            b["routine_count"] = sum(1 for r in routines if r["enabled"])

        for r in routines:
            daily.append({"bot_id": bid, "bot_name": b["name"], **r})

        related: list[dict[str, str]] = []
        for ca in cloud_agents:
            item = raw_by_id.get(ca["id"], {})
            owner = infer_owner(item, allowed)
            relation = None
            if owner == bid:
                relation = "Reviewing" if bid == REVIEWER else ("Verifying" if bid == COS else "Overseeing")
            elif bid == REVIEWER and ca["status"] == "pr_open":
                relation = "Available for review"
            elif bid == COS and ca["status"] == "running":
                title = str(item.get("title") or "")
                tickets = set(re.findall(r"\b(?:AIOS|CORE|OPS)-\d+\b", title))
                if tickets and any(
                    now_ms - row["ts"] <= 48 * 3600 * 1000
                    and any(t in row["body"] for t in tickets)
                    for row in rows[:60]
                ):
                    relation = "Tracking"
            if relation:
                related.append({"id": ca["id"], "relation": relation})

        by_id = {c["id"]: c for c in cloud_agents}
        running = [by_id[r["id"]] for r in related if by_id[r["id"]]["status"] == "running"]
        opened = [by_id[r["id"]] for r in related if by_id[r["id"]]["status"] == "pr_open"]
        errors = [by_id[r["id"]] for r in related if by_id[r["id"]]["status"] == "error"]
        recent = recent_activities(bid, rows, now_ms)

        if running:
            subjects = _unique([_phase_subject(c["working_on"]["title"]) for c in running])
            count = len(running)
            noun = "cloud agent" if count == 1 else "cloud agents"
            verb = {COS: "Tracking", LEAD: "Overseeing", REVIEWER: "Reviewing"}.get(bid, "Overseeing")
            if bid == COS and all(infer_owner(raw_by_id.get(c["id"], {}), allowed) == COS for c in running):
                verb = "Verifying with"
            if len(subjects) == 1 and subjects[0]:
                title = subjects[0]
                if all(re.search(r"baseline", c["working_on"]["title"], re.I) for c in running):
                    title += " · Performance baseline"
            elif count == 1:
                title = running[0]["working_on"]["title"]
            else:
                title = f"{verb} {count} {noun}"
            detail = f"{verb} {count} running {noun}."
        elif bid == REVIEWER and opened:
            count = len(opened)
            title = f"{count} open pull request{'s' if count != 1 else ''} in the review queue"
            detail = "Reviews new pull requests and new commits, and handles direct review requests."
        elif recent:
            title = recent[0]["text"]
            detail = b["summary"]
        elif opened:
            title = f"Following up on {len(opened)} open pull request{'s' if len(opened) != 1 else ''}"
            detail = b["summary"]
        elif errors:
            title = "Resolving a cloud agent error"
            detail = b["summary"]
        else:
            title = b["summary"]
            detail = "No active cloud agents are assigned."

        if bid == REVIEWER and not running and recent:
            title = recent[0]["text"]
            detail = b["summary"]

        recent = [r for r in recent if r["text"].rstrip(".") != title.rstrip(".")]

        b["working_on"] = {
            "title": public_work_title(title, "Coordinating factory work"),
            "detail": clean_text(detail, 240, b["summary"]),
            "recent": recent,
            "agents": related,
        }

    daily.sort(key=sort_key)
    return daily

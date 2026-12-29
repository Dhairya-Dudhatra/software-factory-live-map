#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_OUT="$(mktemp /tmp/botmap-predeploy-XXXXXX.json)"
TMP_SNAP="$(mktemp /tmp/botmap-predeploy-snap-XXXXXX.json)"
TMP_OUT2="$(mktemp /tmp/botmap-predeploy-e2e-XXXXXX.json)"
TMP_OWNER_DIR="$(mktemp -d /tmp/botmap-predeploy-owner-XXXXXX)"
trap 'rm -f "$TMP_OUT" "$TMP_SNAP" "$TMP_OUT2"; rm -rf "$TMP_OWNER_DIR"' EXIT

generate_fixture() {
  PUBLIC_PR_OWNERS="" \
  BOT_MAP_AGENTS_DIR="$ROOT_DIR/tests/fixtures/agents" \
  BOT_MAP_SEARCH_DB="$ROOT_DIR/tests/fixtures/search-index.db" \
  BOT_MAP_CLOUD_AGENTS_JSON="$1" \
  BOT_MAP_ALLOWED_BOTS="$ROOT_DIR/allowed_bots.json" \
  BOT_MAP_CLUSTERS="$ROOT_DIR/clusters.json" \
  BOT_MAP_PROJECTS="$ROOT_DIR/projects.json" \
  BOT_MAP_PUBLISHED_PROJECTS="$ROOT_DIR/published_projects.json" \
  BOT_MAP_OUTPUT="$2" \
  BOT_MAP_OWNER_OUTPUT="$TMP_OWNER_DIR/$(basename "$2")" \
  python3 "$ROOT_DIR/scripts/generate.py"
}

echo "[predeploy] Generating feed from tests/fixtures (with PUBLIC_PR_OWNERS reset to default)..."
generate_fixture "$ROOT_DIR/tests/fixtures/cloud_agents_snapshot.json" "$TMP_OUT"

echo "[predeploy] Running end-to-end generate.py external-link removal test..."
python3 - "$ROOT_DIR/tests/fixtures/cloud_agents_snapshot.json" "$TMP_SNAP" <<'PY'
import json, sys
from pathlib import Path
src, dst = Path(sys.argv[1]), Path(sys.argv[2])
snap = json.loads(src.read_text(encoding="utf-8"))
for item in snap.get("agents", []):
    if item.get("id") == "bc-aa11bb22":
        item["pr_url"] = "https://github.com/private-org-example/secret-repo/pull/99"
    elif item.get("id") == "bc-cc33dd44":
        item["pr_url"] = "https://github.com/Dhairya-Dudhatra/software-factory-live-map/pull/1"
        item["agent_url"] = "https://cursor.com/agents/bc-cc33dd44"
dst.write_text(json.dumps(snap, indent=2), encoding="utf-8")
PY

generate_fixture "$TMP_SNAP" "$TMP_OUT2"

echo "[predeploy] Validating schema, allowlist set match, finished filtering, and privacy invariants..."
PUBLIC_PR_OWNERS="" python3 - "$TMP_OUT" "$TMP_OUT2" "$ROOT_DIR/allowed_bots.json" "$ROOT_DIR/scripts" <<'PY'
import json, re, sys
from pathlib import Path

feed_path, e2e_feed_path, allowed_path, scripts_dir = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
sys.path.insert(0, scripts_dir)
from feed_schema import validate_feed_schema

feed = json.loads(Path(feed_path).read_text(encoding="utf-8"))
allowed = set(json.loads(Path(allowed_path).read_text(encoding="utf-8")))
validate_feed_schema(feed, allowed_bot_prefixes=allowed)

got_bots = {b["id"] for b in feed["bots"]}
assert got_bots == allowed, f"Bot allowlist mismatch: got {got_bots}, expected {allowed}"
assert "deadbeef" not in got_bots, "Non-allowlisted fixture bot leaked!"

ca_ids = {c["id"] for c in feed["cloud_agents"]}
assert ca_ids == {"bc-aa11bb22", "bc-cc33dd44", "bc-ee55ff66"}, f"Expected only 3 live cloud agents (finished filtered out), got {ca_ids}"
assert "bc-11223344" not in ca_ids, "Finished cloud agent leaked!"
assert feed["projects"] == [], f"Expected empty projects list, got {feed['projects']}"

from feed_schema import PRIVATE_BRAND_RE, strip_public_links

def assert_no_external_links(path):
    raw = Path(path).read_text(encoding="utf-8")
    data = json.loads(raw)
    for text in (raw, json.dumps(data, ensure_ascii=False)):
        matches = re.findall(r"https?://", text, flags=re.I)
        assert len(matches) == 0, f"External URLs found in {path}: {len(matches)}"
        assert not re.search(r"cursor\.com|github\.com", text, flags=re.I), f"External domain found in {path}"
        assert not PRIVATE_BRAND_RE.search(text), f"Private branding found in {path}"
    for ca in data.get("cloud_agents", []):
        assert ca.get("pr_url") is None, "Public pr_url must be null"
        assert ca.get("agent_url") is None, "Public agent_url must be null"

assert_no_external_links(feed_path)
assert_no_external_links(e2e_feed_path)
raw_json = json.dumps(feed)
for forbidden in ("https://", "http://", "/Users/", "ghp_", "secret-bot"):
    assert forbidden not in raw_json, f"Forbidden token {forbidden!r} found in output!"

# End-to-end generate.py check: all PR and agent URLs are removed, regardless of owner.
e2e_feed = json.loads(Path(e2e_feed_path).read_text(encoding="utf-8"))
validate_feed_schema(e2e_feed, allowed_bot_prefixes=allowed)
by_id = {c["id"]: c for c in e2e_feed["cloud_agents"]}
for cid in ("bc-aa11bb22", "bc-cc33dd44"):
    assert by_id[cid]["pr_url"] is None, f"Expected generate.py to drop pr_url for {cid}"
    assert by_id[cid]["agent_url"] is None, f"Expected generate.py to drop agent_url for {cid}"

def assert_rejected(candidate, label):
    try:
        validate_feed_schema(candidate, allowed_bot_prefixes=allowed)
    except ValueError as exc:
        assert label in str(exc) or (label == "external URL" and "forbidden URL scheme" in str(exc)), f"Unexpected ValueError message: {exc}"
    else:
        raise AssertionError(f"Expected feed_schema.py to reject {label}, but it passed!")

# Regression test: every PR and agent URL must be rejected by feed_schema.py.
assert feed["cloud_agents"], "Fixture must have at least one live cloud agent"
for key, url in (
    ("pr_url", "https://github.com/private-org-example/secret-repo/pull/42"),
    ("pr_url", "https://github.com/Dhairya-Dudhatra/software-factory-live-map/pull/1"),
    ("agent_url", "https://cursor.com/agents/bc-aa11bb22"),
):
    candidate = json.loads(json.dumps(feed))
    candidate["cloud_agents"][0][key] = url
    assert_rejected(candidate, key)

# Nested text URLs are stripped everywhere and rejected if left in a public feed.
nested = json.loads(json.dumps(feed))
targets = [
    (nested["bots"][0], "summary"),
    (nested["cloud_agents"][0], "title"),
    (nested["ticker"][0], "label"),
    (nested["clusters"][0], "subtitle"),
]
for entry in nested.get("daily_schedule", [])[:1]:
    targets.append((entry, "summary"))
for obj, key in targets:
    original = obj[key]
    obj[key] = "See https://a.co HTTP://b.co"
    assert_rejected(nested, "external URL")
    obj[key] = original
for obj, key in targets:
    obj[key] = "See https://a.co HTTP://b.co"
nested["cloud_agents"][0]["pr_url"] = "https://github.com/Dhairya-Dudhatra/software-factory-live-map/pull/1"
cleaned = strip_public_links(nested)
validate_feed_schema(cleaned, allowed_bot_prefixes=allowed)
assert not re.search(r"https?://", json.dumps(cleaned), flags=re.I)

private = json.loads(json.dumps(feed))
private["bots"][0]["summary"] = "https://" + "stack" + "gen" + ".example/private"
try:
    strip_public_links(private)
except ValueError as exc:
    assert "private branding" in str(exc)
else:
    raise AssertionError("Expected private branding inside a URL to be rejected")

print("[predeploy] PASS: schema valid, exact allowlist match (3/3), 3 live cloud agents (finished hidden), generate.py silent-drop & schema rejection verified, 0 leaks.")
PY

echo "[predeploy] Running negative routine and title privacy regression test..."
PUBLIC_PR_OWNERS="" python3 - "$ROOT_DIR" <<'PY'
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

root = Path(sys.argv[1])
sys.path.insert(0, str(root / "scripts"))
from feed_schema import validate_feed_schema
from operations import public_work_title

with tempfile.TemporaryDirectory(prefix="botmap-privacy-") as tmp:
    tmp = Path(tmp)
    agents = tmp / "agents"
    shutil.copytree(root / "tests/fixtures/agents", agents)
    routines = agents / "7f85b4f3-fixture" / "routines"
    routines.mkdir(parents=True, exist_ok=True)
    records = [
        {"name": "Acme Corp renewal digest for jane.doe",
         "prompt": "Summarize #acme-escalations and Globex contract numbers",
         "schedule": "0 9 * * 1-5", "enabled": True},
        {"name": "Acme Corp renewal digest for jane.doe",
         "summary": "Summarize #acme-escalations and Globex contract numbers",
         "trigger": "#acme-escalations", "enabled": False},
        {"name": "Weekday Engineering Chase",
         "summary": "Summarize #acme-escalations and Globex contract numbers",
         "prompt": "Acme Corp renewal digest for jane.doe",
         "schedule": "0,30 9-17 * * 1-5", "enabled": True},
    ]
    (routines / "synthetic.json").write_text(json.dumps(records), encoding="utf-8")
    snap = json.loads((root / "tests/fixtures/cloud_agents_snapshot.json").read_text(encoding="utf-8"))
    long_private = ("Acme Corp renewal digest for jane.doe: summarize #acme-escalations and "
                    "Globex contract numbers before sending the confidential customer report")
    long_public = ("Improve the office rendering pipeline and optimize loading performance "
                   "across all desktop and mobile browser views with additional caching")
    for item in snap["agents"]:
        if item["id"] == "bc-aa11bb22":
            item["title"] = long_private
        elif item["id"] == "bc-ee55ff66":
            item["title"] = long_public
    snapshot = tmp / "cloud.json"
    snapshot.write_text(json.dumps(snap), encoding="utf-8")
    output = tmp / "status.json"
    env = dict(os.environ)
    env.update({
        "PUBLIC_PR_OWNERS": "",
        "BOT_MAP_AGENTS_DIR": str(agents),
        "BOT_MAP_SEARCH_DB": str(root / "tests/fixtures/search-index.db"),
        "BOT_MAP_CLOUD_AGENTS_JSON": str(snapshot),
        "BOT_MAP_ALLOWED_BOTS": str(root / "allowed_bots.json"),
        "BOT_MAP_CLUSTERS": str(root / "clusters.json"),
        "BOT_MAP_PROJECTS": str(root / "projects.json"),
        "BOT_MAP_PUBLISHED_PROJECTS": str(root / "published_projects.json"),
        "BOT_MAP_OPERATIONS_JSON": str(tmp / "missing-operations.json"),
        "BOT_MAP_OUTPUT": str(output),
    })
    subprocess.run([sys.executable, str(root / "scripts/generate.py")], env=env, check=True)
    raw = output.read_text(encoding="utf-8")
    feed = json.loads(raw)
    validate_feed_schema(feed, allowed_bot_prefixes=set(json.loads((root / "allowed_bots.json").read_text())))
    for term in ("Acme", "Globex", "jane.doe", "#acme-escalations", "confidential customer report"):
        assert term.casefold() not in raw.casefold(), f"Private term {term!r} leaked into status.json"

    lead = next(b for b in feed["bots"] if b["id"] == "7f85b4f3")
    by_name = {r["name"]: r for r in lead["routines"]}
    assert set(by_name) == {"Scheduled routine", "Event-driven routine", "Weekday Engineering Chase"}, by_name
    scheduled = by_name["Scheduled routine"]
    assert scheduled["summary"] == "Automated recurring workflow."
    assert scheduled["enabled"] is True and scheduled["time_of_day_minutes"] == 540
    event = by_name["Event-driven routine"]
    assert event["summary"] == "Automated event-driven workflow." and event["enabled"] is False

    clouds = {c["id"]: c for c in feed["cloud_agents"]}
    assert clouds["bc-aa11bb22"]["working_on"]["title"] == "Cloud agent task"
    assert clouds["bc-aa11bb22"]["title"] == "Cloud agent task"
    capped = clouds["bc-ee55ff66"]["working_on"]["title"]
    assert len(capped) <= 72 and capped.endswith("…"), capped
    assert clouds["bc-cc33dd44"]["working_on"]["title"] == "Open PR for logging cleanup"
    for entity in feed["bots"] + feed["cloud_agents"]:
        assert len(entity["working_on"]["title"]) <= 72, entity["working_on"]["title"]
    assert public_work_title("Review PR #3369 (AIOS-3897)") == "Review PR #3369 (AIOS-3897)"

print("[predeploy] PASS: routine allowlist and title privacy regression test, 0 leaks.")
PY

echo "[predeploy] Checking all generated feeds and any existing public feeds for external links..."
python3 - "$ROOT_DIR" "$TMP_OUT" "$TMP_OUT2" <<'PY'
import json, re, sys
from pathlib import Path

root = Path(sys.argv[1])
sys.path.insert(0, str(root / "scripts"))
from feed_schema import PRIVATE_BRAND_RE, validate_feed_schema

paths = [Path(p) for p in sys.argv[2:]]
for name in ("state/status.json", "public/status.json"):
    if (root / name).exists():
        paths.append(root / name)
allowed = set(json.loads((root / "allowed_bots.json").read_text()))
for path in paths:
    raw = path.read_text(encoding="utf-8")
    data = json.loads(raw)
    validate_feed_schema(data, allowed_bot_prefixes=allowed)
    decoded = json.dumps(data, ensure_ascii=False)
    count = max(len(re.findall(r"https?://", raw, re.I)), len(re.findall(r"https?://", decoded, re.I)))
    assert count == 0, f"{path}: found {count} external URLs"
    assert not PRIVATE_BRAND_RE.search(decoded), f"{path}: private branding leaked"
print(f"[predeploy] PASS: {len(paths)} feeds checked, 0 leaks, 0 external links.")
PY


echo "[predeploy] Checking public files and status.json for board/ticket/Linear/agent leaks..."
python3 - "$ROOT_DIR" <<'PY'
import re, sys
from pathlib import Path

root = Path(sys.argv[1])
sys.path.insert(0, str(root / "scripts"))
from feed_schema import PRIVATE_BRAND_RE

FORBIDDEN = [
    ("ticket ID", re.compile(r"\bAIOS-\d+\b")),
    ("Linear URL", re.compile(r"https?://linear\.app/", re.I)),
    ("Linear issue path", re.compile(r"linear\.app/[A-Za-z0-9_-]+/issue/", re.I)),
    ("Cursor agent link", re.compile(r"cursor\.com/agents/bc-", re.I)),
    ("private branding", PRIVATE_BRAND_RE),
]
# Public data feeds (status.json) may name ticket IDs now that the ticket board is
# public, but never URLs, agent ids or restricted org/workspace names.
PUBLIC_DATA_FORBIDDEN = [
    ("URL", re.compile(r"https?://|\bwww\.", re.I)),
    ("Linear", re.compile(r"linear\.app", re.I)),
    ("Cursor", re.compile(r"cursor\.com", re.I)),
    ("GitHub", re.compile(r"github\.com", re.I)),
    ("agent id", re.compile(r"\bbc-[a-z0-9]", re.I)),
    ("link field", re.compile(r'"(?:pr_url|agent_url|ticket_url)"\s*:\s*"', re.I)),
    ("private branding", PRIVATE_BRAND_RE),
]
SECURITY_TICKET = "AIOS" + "-3922"

scan_targets = []
for base in (root / "public", root / "api"):
    if base.is_dir():
        for p in base.rglob("*"):
            if p.is_file() and p.suffix.lower() in (".html", ".js", ".mjs", ".css", ".json", ".svg", ".txt"):
                if p == root / "public" / "status.json":
                    continue  # generated public data feed, checked below
                scan_targets.append(p)

for path in scan_targets:
    text = path.read_text(encoding="utf-8", errors="ignore")
    for label, pattern in FORBIDDEN:
        m = pattern.search(text)
        assert not m, f"{path}: leaked {label} ({m.group(0)!r})"

data_targets = []
for extra in (root / "state/status.json", root / "public/status.json"):
    if extra.is_file() and extra not in data_targets:
        data_targets.append(extra)
for path in data_targets:
    text = path.read_text(encoding="utf-8", errors="ignore")
    for label, pattern in PUBLIC_DATA_FORBIDDEN:
        m = pattern.search(text)
        assert not m, f"{path}: leaked {label} ({m.group(0)!r})"
    if SECURITY_TICKET in text and re.search(r"OAuth token sent", text, re.I):
        raise AssertionError(f"{path}: security ticket title is not generalized")

print(f"[predeploy] PASS: {len(scan_targets)} committed public/API files checked, 0 ticket/Linear/agent/brand leaks; {len(data_targets)} public data feeds checked, 0 URL/agent/brand leaks.")
PY

echo "[predeploy] Running automated 3D scene verification gate..."
node "$ROOT_DIR/scripts/verify_scene.mjs" --local --version "${VERIFY_VERSION:-local}"

echo "[predeploy] Running dark/light mode contrast and visibility gate..."
node "$ROOT_DIR/scripts/verify_dark_mode.mjs" --local --out "${DARK_VERIFY_OUT:-/tmp/verify-dark}"

#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_OUT="$(mktemp /tmp/botmap-predeploy-XXXXXX.json)"
TMP_SNAP="$(mktemp /tmp/botmap-predeploy-snap-XXXXXX.json)"
TMP_OUT2="$(mktemp /tmp/botmap-predeploy-e2e-XXXXXX.json)"
trap 'rm -f "$TMP_OUT" "$TMP_SNAP" "$TMP_OUT2"' EXIT

echo "[predeploy] Generating feed from tests/fixtures (with PUBLIC_PR_OWNERS reset to default)..."
PUBLIC_PR_OWNERS="" \
BOT_MAP_AGENTS_DIR="$ROOT_DIR/tests/fixtures/agents" \
BOT_MAP_SEARCH_DB="$ROOT_DIR/tests/fixtures/search-index.db" \
BOT_MAP_CLOUD_AGENTS_JSON="$ROOT_DIR/tests/fixtures/cloud_agents_snapshot.json" \
BOT_MAP_ALLOWED_BOTS="$ROOT_DIR/allowed_bots.json" \
BOT_MAP_CLUSTERS="$ROOT_DIR/clusters.json" \
BOT_MAP_PROJECTS="$ROOT_DIR/projects.json" \
BOT_MAP_PUBLISHED_PROJECTS="$ROOT_DIR/published_projects.json" \
BOT_MAP_OUTPUT="$TMP_OUT" \
python3 "$ROOT_DIR/scripts/generate.py"

echo "[predeploy] Running end-to-end generate.py pr_url allowlist silent-drop test..."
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
dst.write_text(json.dumps(snap, indent=2), encoding="utf-8")
PY

PUBLIC_PR_OWNERS="" \
BOT_MAP_AGENTS_DIR="$ROOT_DIR/tests/fixtures/agents" \
BOT_MAP_SEARCH_DB="$ROOT_DIR/tests/fixtures/search-index.db" \
BOT_MAP_CLOUD_AGENTS_JSON="$TMP_SNAP" \
BOT_MAP_ALLOWED_BOTS="$ROOT_DIR/allowed_bots.json" \
BOT_MAP_CLUSTERS="$ROOT_DIR/clusters.json" \
BOT_MAP_PROJECTS="$ROOT_DIR/projects.json" \
BOT_MAP_PUBLISHED_PROJECTS="$ROOT_DIR/published_projects.json" \
BOT_MAP_OUTPUT="$TMP_OUT2" \
python3 "$ROOT_DIR/scripts/generate.py"

echo "[predeploy] Validating schema, allowlist set match, finished filtering, and privacy invariants..."
PUBLIC_PR_OWNERS="" python3 - "$TMP_OUT" "$TMP_OUT2" "$ROOT_DIR/allowed_bots.json" "$ROOT_DIR/scripts" <<'PY'
import json, sys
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

scrubbed_feed = json.loads(Path(feed_path).read_text(encoding="utf-8"))
for ca in scrubbed_feed.get("cloud_agents", []):
    if ca.get("pr_url"):
        assert ca["pr_url"].startswith("https://github.com/"), f"Unexpected pr_url: {ca['pr_url']}"
        ca["pr_url"] = None
    if ca.get("agent_url"):
        assert ca["agent_url"].startswith("https://cursor.com/agents/bc-"), f"Unexpected agent_url: {ca['agent_url']}"
        ca["agent_url"] = None
raw_json = json.dumps(scrubbed_feed)
for forbidden in ("https://", "http://", "/Users/", "ghp_", "secret-bot"):
    assert forbidden not in raw_json, f"Forbidden token {forbidden!r} found in output!"

# End-to-end generate.py check: disallowed org pr_url silently dropped, allowlisted Dhairya-Dudhatra/* preserved
e2e_feed = json.loads(Path(e2e_feed_path).read_text(encoding="utf-8"))
validate_feed_schema(e2e_feed, allowed_bot_prefixes=allowed)
by_id = {c["id"]: c for c in e2e_feed["cloud_agents"]}
assert by_id["bc-aa11bb22"]["pr_url"] is None, f"Expected generate.py to drop disallowed org pr_url, got {by_id['bc-aa11bb22']['pr_url']!r}"
assert by_id["bc-cc33dd44"]["pr_url"] == "https://github.com/Dhairya-Dudhatra/software-factory-live-map/pull/1", (
    f"Expected generate.py to preserve allowlisted pr_url, got {by_id['bc-cc33dd44']['pr_url']!r}"
)

# Regression test: disallowed GitHub PR owner must be rejected by feed_schema.py
disallowed_feed = json.loads(Path(feed_path).read_text(encoding="utf-8"))
assert disallowed_feed["cloud_agents"], "Fixture must have at least one live cloud agent"
disallowed_feed["cloud_agents"][0]["pr_url"] = "https://github.com/private-org-example/secret-repo/pull/42"
try:
    validate_feed_schema(disallowed_feed, allowed_bot_prefixes=allowed)
    raise AssertionError("Expected feed_schema.py to reject disallowed pr_url owner, but it passed!")
except ValueError as exc:
    assert "pr_url" in str(exc), f"Unexpected ValueError message: {exc}"

# Positive check: allowlisted public owner PR URL must be accepted
allowed_feed = json.loads(Path(feed_path).read_text(encoding="utf-8"))
allowed_feed["cloud_agents"][0]["pr_url"] = "https://github.com/Dhairya-Dudhatra/software-factory-live-map/pull/1"
validate_feed_schema(allowed_feed, allowed_bot_prefixes=allowed)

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

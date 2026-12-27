#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_OUT="$(mktemp /tmp/botmap-predeploy-XXXXXX.json)"
trap 'rm -f "$TMP_OUT"' EXIT

echo "[predeploy] Generating feed from tests/fixtures..."
BOT_MAP_AGENTS_DIR="$ROOT_DIR/tests/fixtures/agents" \
BOT_MAP_SEARCH_DB="$ROOT_DIR/tests/fixtures/search-index.db" \
BOT_MAP_CLOUD_AGENTS_JSON="$ROOT_DIR/tests/fixtures/cloud_agents_snapshot.json" \
BOT_MAP_ALLOWED_BOTS="$ROOT_DIR/allowed_bots.json" \
BOT_MAP_CLUSTERS="$ROOT_DIR/clusters.json" \
BOT_MAP_PROJECTS="$ROOT_DIR/projects.json" \
BOT_MAP_PUBLISHED_PROJECTS="$ROOT_DIR/published_projects.json" \
BOT_MAP_OUTPUT="$TMP_OUT" \
python3 "$ROOT_DIR/scripts/generate.py"

echo "[predeploy] Validating schema, allowlist set match, finished filtering, and privacy invariants..."
python3 - "$TMP_OUT" "$ROOT_DIR/allowed_bots.json" "$ROOT_DIR/scripts" <<'PY'
import json, sys
from pathlib import Path

feed_path, allowed_path, scripts_dir = sys.argv[1], sys.argv[2], sys.argv[3]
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

print("[predeploy] PASS: schema valid, exact allowlist match (3/3), 3 live cloud agents (finished hidden), disallowed pr_url rejected, 0 leaks.")
PY

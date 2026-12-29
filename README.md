# Software Factory Live Map

A live, interactive 3D WebGL map of an autonomous AI software factory, rendered as the **Classic Scranton Cutaway** office.

David Wallace (Chief of Staff), Michael Scott (Engineering Lead), and Creed Bratton (PR Reviewer) work alongside Dwight Schrute characters representing active Cloud Agents. Animated handoff arcs connect the stations, and characters show ambient and hover speech bubbles. Finished cloud agents stay off the floor. If a finished agent is woken by a follow-up, it returns on the next refresh.

## Live demo

- [Scranton Floor](https://ddudhatr-live-bot-map.vercel.app) — the 3D floor. Drag to move, right-drag to rotate, scroll to zoom, click a bot to inspect it.
- [Roster](https://ddudhatr-live-bot-map.vercel.app/list.html) — the same feed as a card list.
- [Software Factory Flow](https://ddudhatr-live-bot-map.vercel.app/constellation.html) — an interactive diagram of the complete software factory flow.

The page polls a public read-only feed. Anyone with the link can open it; it is marked `noindex`.

## Software Factory Flow and handoffs

The [Software Factory Flow](https://ddudhatr-live-bot-map.vercel.app/constellation.html) view shows every participant and connection, from intake through post-merge checks. Select a participant or connection to see its rules and live status. On the 3D floor, click a handoff arc or a button in the bottom handoff strip to open the same inspector. YAML handoff templates stay hidden until selected and can be copied with one click. Both views share `public/factory-flow-data.js`.

## Architecture and privacy

The browser never talks to bot transcripts. It only loads `public/config.js`, which points at the public Blob object `https://obs1hq0fcjizqfpk.public.blob.vercel-storage.com/status.json`. That URL is already served by the live site and is safe to keep in the repo.

`scripts/generate.py` builds that feed and fails closed:

1. It reads only the core bots listed in `allowed_bots.json` (8-character prefixes, not full bot IDs).
2. From the local activity index it derives timestamps and short, structured work summaries. Raw message bodies are never copied into the feed.
3. Cloud-agent titles are shortened and sanitized: URLs, emails, filesystem paths, and token-like strings are stripped.
4. Finished, merged, and closed cloud agents are dropped. Only running, PR-open, and errored agents are published.
5. `scripts/feed_schema.py` validates an exact key allowlist, allowed status labels, and forbidden patterns (URLs, emails, paths, token prefixes, long secrets). If validation fails, nothing is written.
6. The validated feed is written atomically to `state/status.json`.

`refresh.sh` then copies that file into `public/status.json` for local preview and, when `BOT_MAP_BLOB_TOKEN` and `BOT_MAP_BLOB_PUT_URL` are set, PUTs it to Vercel Blob. The Blob write replaces the public object in place, so the site updates without a redeploy. Unchanged payloads are skipped if the last publish was under 10 minutes ago.

Sync is hybrid:

- **Event-driven.** Chief of Staff, Engineering Lead, and PR Reviewer can signal when they launch or finish a cloud agent, so the map can refresh within seconds of real work.
- **Scheduled.** A 30-minute refresh is the safety net for cloud agents started outside those bots, and it keeps the feed fresh while the floor is idle.

Published data is limited to names, roles, sanitized task titles, structured work summaries, sanitized routine schedules, Pacific Time timestamps, and generic activity labels. Prompts, message content, private URLs, and secrets are not published.

## Repository layout

| Path | Purpose |
| --- | --- |
| `public/index.html` | Shared shell for the 3D office (#floor), #flow, #roster, and #board |
| `public/list.html` | Redirect to the Roster tab in the shared shell |
| `public/constellation.html`, `public/flow.html` | Redirects to the Flow tab in the shared shell |
| `public/factory-flow-data.js` | Shared flow nodes, edges, and YAML handoff templates |
| `public/studio3d.js` | Three.js office, characters, and handoff arcs |
| `public/app.js` | Floor and Flow HUD, inspector, and schedule |
| `public/feed.js` | Shared feed fetching, visibility-aware polling, and Pacific-time formatting |
| `public/roster.js` | Roster search, filters, and cards |
| `public/config.js` | Public Blob feed URL, display timezone, poll interval |
| `public/styles.css` | Unified bright Scranton UI |
| `public/vercel.json` | `noindex` and short cache headers |
| `scripts/generate.py` | Fail-closed feed generator |
| `scripts/feed_schema.py` | Schema and privacy validator |
| `scripts/predeploy_check.sh` | Fixture-based privacy and schema checks |
| `scripts/seed_published_projects.py` | Updates the published-projects allowlist |
| `refresh.sh` | Generate, write locally, and publish to Vercel Blob |
| `allowed_bots.json` | Core-bot allowlist |
| `clusters.json` | Station names, roles, and generic activity labels |
| `projects.json`, `published_projects.json` | Optional projects; empty by design |
| `tests/fixtures/` | Synthetic agents, titles, and activity index for checks |
| `.env.example` | Placeholder Blob credentials |

Not in git: `.env`, `.env.*` (except `.env.example`), `state/`, `public/status.json`, `preview.png`, `preview-*.png`, and `.vercel/`.

## Local preview

```bash
./refresh.sh
python3 -m http.server 4173 --directory public
```

Open `http://127.0.0.1:4173`. Without Blob credentials, `refresh.sh` only updates the local `public/status.json`.

To publish, copy the example and fill in real values locally:

```bash
cp .env.example .env.local
# edit .env.local — do not commit it
./refresh.sh
```

The generator's default agent and activity-index paths are local to the machine that runs the refresh. Override them with `BOT_MAP_AGENTS_DIR`, `BOT_MAP_SEARCH_DB`, and `BOT_MAP_CLOUD_AGENTS_JSON` when those files live elsewhere. The fixture check does this already.

## Testing

```bash
./scripts/predeploy_check.sh
```

This regenerates a feed from `tests/fixtures/`, checks the schema, confirms the allowlist matches exactly, confirms finished cloud agents are hidden, and asserts that URLs, home paths, token prefixes, and the non-allowlisted fixture bot do not appear in the output.

## License

[MIT](LICENSE) © 2026 Dhairya Dudhatra

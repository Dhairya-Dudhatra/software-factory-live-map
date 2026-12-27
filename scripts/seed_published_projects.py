#!/usr/bin/env python3
"""Helper to update published_projects.json allowlist safely."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
PUB_PATH = ROOT_DIR / "published_projects.json"


def main(argv: list[str]) -> int:
    ids = sorted({a.strip() for a in argv[1:] if a.strip()})
    PUB_PATH.write_text(json.dumps(ids, indent=2) + "\n", encoding="utf-8")
    print(f"Updated {PUB_PATH} with {len(ids)} published project(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))

#!/usr/bin/env python3
"""
Re-run local Contribute verification agents via the App API.

The Express app already verifies on submit. Use this when Clustering was
down, or to batch-retry pending / needs_human / needs_sources rows.

  python scripts/verify_submissions.py
  python scripts/verify_submissions.py --watch
"""

from __future__ import annotations

import argparse
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = os.environ.get("APP_URL", "http://localhost:8175").rstrip("/")
SECRET = os.environ.get("CONTRIBUTE_SECRET", "")


def post(path: str) -> str:
    req = urllib.request.Request(
        f"{APP}{path}",
        data=b"{}",
        method="POST",
        headers={
            "Content-Type": "application/json",
            **({"X-Contribute-Secret": SECRET} if SECRET else {}),
        },
    )
    with urllib.request.urlopen(req, timeout=120) as res:
        return res.read().decode("utf-8", errors="replace")


def once() -> int:
    try:
        body = post("/api/contribute/review/reverify")
        print(body)
        return 0
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code}: {e.read().decode('utf-8', errors='replace')}", file=sys.stderr)
        if e.code == 403:
            print("Set CONTRIBUTE_SECRET or run this on the same machine as the App.", file=sys.stderr)
        return 1
    except Exception as e:
        print(f"App not reachable at {APP} ({e})", file=sys.stderr)
        print("Start the stack first: python scripts/start_all.py", file=sys.stderr)
        return 1


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--watch", action="store_true", help="Retry every 60s")
    args = parser.parse_args()
    if not args.watch:
        return once()
    print(f"[watch] re-verify against {APP} every 60s")
    while True:
        once()
        time.sleep(60)


if __name__ == "__main__":
    raise SystemExit(main())

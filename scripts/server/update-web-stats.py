#!/usr/bin/env python3
"""Aggregate anonymous search counts and app click rankings from Nginx access logs.

- Scans /var/log/nginx/access.log* (plain + .gz).
- Counts POST /api/metrics/search -> totalSearches
- Counts POST /api/metrics/click?app=<id> and GET /(en/)?apps/<id>/ -> appClicks[id]
- Merges per-day counts into /var/www/mamekeynote/web-stats-state.json (survives logrotate).
- Writes aggregate-only JSON (zero IPs/PII) atomically to /var/www/mamekeynote/downloads/web-stats.json.
"""

from __future__ import annotations

import collections
import datetime
import glob
import gzip
import json
import os
import re
import tempfile
from pathlib import Path

LOG_GLOB = os.environ.get("MKN_NGINX_LOG_GLOB", "/var/log/nginx/access.log*")
STATE_PATH = Path(
    os.environ.get("MKN_WEB_STATS_STATE_PATH", "/var/www/mamekeynote/web-stats-state.json")
)
OUT_PATH = Path(
    os.environ.get("MKN_WEB_STATS_OUT_PATH", "/var/www/mamekeynote/downloads/web-stats.json")
)

LOG_LINE_RE = re.compile(
    r'^\S+ \S+ \S+ \[(?P<day>\d{2}/[A-Za-z]{3}/\d{4}):[^\]]+\] '
    r'"(?P<method>GET|POST) (?P<uri>[^\s"]+) HTTP/[^"]+" (?P<status>\d{3}) '
)
CLICK_PARAM_RE = re.compile(r'^/api/metrics/click\?app=([a-z0-9][a-z0-9-]{0,63})$')
APP_PAGE_RE = re.compile(r'^(?:/en)?/apps/([a-z0-9][a-z0-9-]{0,63})/?$')


def parse_day_iso(raw_day: str) -> str:
    return datetime.datetime.strptime(raw_day, "%d/%b/%Y").strftime("%Y-%m-%d")


def scan_logs(log_glob: str) -> dict[str, dict[str, int]]:
    daily: dict[str, collections.Counter[str]] = collections.defaultdict(
        collections.Counter
    )
    for path in sorted(glob.glob(log_glob)):
        opener = gzip.open if path.endswith(".gz") else open
        try:
            with opener(path, "rt", encoding="utf-8", errors="ignore") as handle:
                for line in handle:
                    if "/api/metrics/" not in line and "/apps/" not in line:
                        continue
                    match = LOG_LINE_RE.match(line)
                    if not match:
                        continue
                    status = int(match.group("status"))
                    if status < 200 or status >= 400:
                        continue
                    day_iso = parse_day_iso(match.group("day"))
                    method = match.group("method")
                    uri = match.group("uri")

                    if method == "POST" and uri == "/api/metrics/search":
                        daily[day_iso]["__search__"] += 1
                    elif method == "POST":
                        cm = CLICK_PARAM_RE.match(uri)
                        if cm:
                            daily[day_iso][cm.group(1)] += 1
                    elif method == "GET":
                        am = APP_PAGE_RE.match(uri)
                        if am:
                            daily[day_iso][am.group(1)] += 1
        except OSError:
            continue

    return {day: dict(counts) for day, counts in daily.items() if counts}


def load_state(state_path: Path) -> dict[str, dict[str, int]]:
    if not state_path.exists():
        return {}
    try:
        data = json.loads(state_path.read_text(encoding="utf-8"))
        daily = data.get("daily", {})
        if isinstance(daily, dict):
            return {
                str(day): {str(k): int(v) for k, v in vals.items()}
                for day, vals in daily.items()
                if isinstance(vals, dict)
            }
    except (OSError, ValueError, TypeError):
        pass
    return {}


def atomic_write_json(target: Path, payload: dict[str, object], mode: int = 0o644) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{target.name}.", dir=str(target.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
            json.dump(payload, tmp_file, ensure_ascii=False, indent=2)
            tmp_file.write("\n")
        os.chmod(tmp_name, mode)
        os.replace(tmp_name, target)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def main() -> None:
    state_daily = load_state(STATE_PATH)
    scanned_daily = scan_logs(LOG_GLOB)

    for day, counts in scanned_daily.items():
        bucket = state_daily.setdefault(day, {})
        for key, val in counts.items():
            bucket[key] = max(bucket.get(key, 0), val)

    total_searches = 0
    app_clicks: collections.Counter[str] = collections.Counter()
    for counts in state_daily.values():
        for key, val in counts.items():
            if val <= 0:
                continue
            if key == "__search__":
                total_searches += val
            else:
                app_clicks[key] += val

    now_iso = datetime.datetime.now(datetime.timezone.utc).astimezone().isoformat(
        timespec="seconds"
    )
    atomic_write_json(
        STATE_PATH,
        {"updatedAt": now_iso, "daily": dict(sorted(state_daily.items()))},
        mode=0o640,
    )
    atomic_write_json(
        OUT_PATH,
        {
            "updatedAt": now_iso,
            "totalSearches": total_searches,
            "appClicks": dict(app_clicks.most_common()),
        },
        mode=0o644,
    )


if __name__ == "__main__":
    main()

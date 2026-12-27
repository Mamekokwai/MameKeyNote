#!/usr/bin/env python3
"""Aggregate MameKeyNote download counts from Nginx access logs.

- Scans /var/log/nginx/access.log* (plain + .gz).
- Counts GET 200 (>=100KB) and deduplicated GET 206 (1 per IP+hour+file) for .exe / .zip files.
- Merges per-day counts into a persistent state file so counts survive Nginx logrotate.
- Writes aggregate-only JSON (zero IPs or PII) atomically to /var/www/mamekeynote/downloads/stats.json.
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
    os.environ.get("MKN_STATS_STATE_PATH", "/var/www/mamekeynote/stats-state.json")
)
OUT_PATH = Path(
    os.environ.get("MKN_STATS_OUT_PATH", "/var/www/mamekeynote/downloads/stats.json")
)

LOG_PATTERN = re.compile(
    r'^(?P<ip>\S+) \S+ \S+ \[(?P<day>\d{2}/[A-Za-z]{3}/\d{4}):(?P<hour>\d{2}):\d{2}:\d{2} [^\]]+\] '
    r'"(?P<method>GET|HEAD) /downloads/(?P<fname>MameKeyNote_[^\s"?]+) HTTP/[^"]+" '
    r'(?P<status>\d{3}) (?P<bytes>\d+)'
)
FILE_PATTERN = re.compile(
    r'^MameKeyNote_(?P<ver>\d+\.\d+\.\d+)_.*\.(?P<ext>exe|zip)$'
)


def parse_day_iso(raw_day: str) -> str:
    return datetime.datetime.strptime(raw_day, "%d/%b/%Y").strftime("%Y-%m-%d")


def version_sort_key(ver: str) -> tuple[int, ...]:
    try:
        return tuple(int(part) for part in ver.split("."))
    except ValueError:
        return (0,)


def scan_logs(log_glob: str) -> dict[str, dict[str, int]]:
    daily_200: dict[str, collections.Counter[str]] = collections.defaultdict(
        collections.Counter
    )
    seen_200_hours: set[tuple[str, str, str, str]] = set()
    seen_206_hours: set[tuple[str, str, str, str]] = set()

    for path in sorted(glob.glob(log_glob)):
        opener = gzip.open if path.endswith(".gz") else open
        try:
            with opener(path, "rt", encoding="utf-8", errors="ignore") as handle:
                for line in handle:
                    if "/downloads/MameKeyNote_" not in line:
                        continue
                    match = LOG_PATTERN.match(line)
                    if not match:
                        continue
                    if match.group("method") != "GET":
                        continue
                    fname = match.group("fname")
                    if not FILE_PATTERN.match(fname):
                        continue
                    status = match.group("status")
                    size = int(match.group("bytes"))
                    day_iso = parse_day_iso(match.group("day"))
                    hour = match.group("hour")
                    ip = match.group("ip")
                    key = (ip, day_iso, hour, fname)

                    if status == "200" and size >= 100_000:
                        daily_200[day_iso][fname] += 1
                        seen_200_hours.add(key)
                    elif status == "206" and size >= 1024:
                        seen_206_hours.add(key)
        except OSError:
            continue

    merged: dict[str, dict[str, int]] = {}
    all_days = set(daily_200.keys()) | {day for _, day, _, _ in seen_206_hours}
    for day in sorted(all_days):
        counts = collections.Counter(daily_200.get(day, {}))
        for ip, d, hour, fname in seen_206_hours:
            if d == day and (ip, d, hour, fname) not in seen_200_hours:
                counts[fname] += 1
        if counts:
            merged[day] = dict(counts)
    return merged


def load_state(state_path: Path) -> dict[str, dict[str, int]]:
    if not state_path.exists():
        return {}
    try:
        data = json.loads(state_path.read_text(encoding="utf-8"))
        daily = data.get("daily", {})
        if isinstance(daily, dict):
            return {
                str(day): {str(k): int(v) for k, v in files.items()}
                for day, files in daily.items()
                if isinstance(files, dict)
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

    for day, files in scanned_daily.items():
        day_bucket = state_daily.setdefault(day, {})
        for fname, count in files.items():
            day_bucket[fname] = max(day_bucket.get(fname, 0), count)

    totals_by_version: dict[str, dict[str, int]] = {}
    total_installer = 0
    total_portable = 0

    for files in state_daily.values():
        for fname, count in files.items():
            match = FILE_PATTERN.match(fname)
            if not match or count <= 0:
                continue
            ver = match.group("ver")
            ext = match.group("ext")
            bucket = totals_by_version.setdefault(
                ver, {"total": 0, "installer": 0, "portable": 0}
            )
            bucket["total"] += count
            if ext == "zip":
                bucket["portable"] += count
                total_portable += count
            else:
                bucket["installer"] += count
                total_installer += count

    sorted_versions = {
        ver: totals_by_version[ver]
        for ver in sorted(totals_by_version.keys(), key=version_sort_key, reverse=True)
    }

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
            "total": total_installer + total_portable,
            "installer": total_installer,
            "portable": total_portable,
            "byVersion": sorted_versions,
        },
        mode=0o644,
    )


if __name__ == "__main__":
    main()
